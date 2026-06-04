import { gameCatalog, getGame } from "../games/index.js";

const REJOIN_GRACE_MS = 8000;

function normalizeCode(rawCode) {
  return String(rawCode || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "DUEL";
}

export default class RoundDuelArcadeServer {
  constructor(room) {
    this.room = room;
    this.connections = new Map();
    this.releaseTimers = new Map();
    this.state = this.createState("logo-tone");
  }

  createState(gameKey) {
    const game = getGame(gameKey);
    return {
      gameKey: game.key,
      phase: "lobby",
      players: { p1: null, p2: null },
      playerTokens: { p1: null, p2: null },
      names: { p1: null, p2: null },
      reveal: null,
      match: game.createMatch()
    };
  }

  get game() {
    return getGame(this.state.gameKey);
  }

  get currentRound() {
    return this.game.getRound(this.state.match);
  }

  seatFilled(role) {
    return Boolean(this.state.playerTokens[role]);
  }

  playerOnline(role) {
    const id = this.state.players[role];
    return Boolean(id && this.room.getConnection(id));
  }

  clearReleaseTimer(role) {
    const timer = this.releaseTimers.get(role);
    if (timer) clearTimeout(timer);
    this.releaseTimers.delete(role);
  }

  scheduleSeatRelease(role) {
    this.clearReleaseTimer(role);
    const token = this.state.playerTokens[role];
    if (!token) return;

    this.releaseTimers.set(role, setTimeout(() => {
      if (this.state.players[role]) return;
      if (this.state.playerTokens[role] !== token) return;
      this.state.playerTokens[role] = null;
      this.state.names[role] = null;
      this.normalizePhase();
      this.emitState();
    }, REJOIN_GRACE_MS));
  }

  normalizePhase() {
    const bothSeatsFilled = this.seatFilled("p1") && this.seatFilled("p2");

    if (!this.seatFilled("p1") && !this.seatFilled("p2")) {
      this.state = this.createState(this.state.gameKey);
      return;
    }

    if (!bothSeatsFilled) {
      this.state.phase = "lobby";
      this.state.reveal = null;
      this.state.match.locked = { p1: false, p2: false };
      this.state.match.guesses = {
        p1: this.game.getDefaultGuess(),
        p2: this.game.getDefaultGuess()
      };
      return;
    }

    if (this.state.phase === "lobby") {
      this.state.phase = "guess";
      this.state.reveal = null;
    }

    if (this.state.match.index >= this.state.match.rounds.length) {
      this.state.phase = "summary";
    }
  }

  parseJoinContext(requestUrl) {
    const url = new URL(requestUrl);
    return {
      roomCode: normalizeCode(this.room.id),
      gameKey: getGame(url.searchParams.get("game")).key,
      resumeToken: url.searchParams.get("resume") || null
    };
  }

  assignRole(conn, resumeToken) {
    const existingRole = ["p1", "p2"].find((role) => this.state.playerTokens[role] === resumeToken);
    if (existingRole) {
      this.clearReleaseTimer(existingRole);
      const priorId = this.state.players[existingRole];
      if (priorId && priorId !== conn.id && this.connections.has(priorId)) {
        this.connections.set(priorId, {
          ...this.connections.get(priorId),
          role: "spectator"
        });
      }
      this.state.players[existingRole] = conn.id;
      return existingRole;
    }

    if (!this.seatFilled("p1")) {
      this.clearReleaseTimer("p1");
      this.state.playerTokens.p1 = resumeToken;
      this.state.players.p1 = conn.id;
      return "p1";
    }

    if (!this.seatFilled("p2")) {
      this.clearReleaseTimer("p2");
      this.state.playerTokens.p2 = resumeToken;
      this.state.players.p2 = conn.id;
      return "p2";
    }

    return "spectator";
  }

  publicState(viewerRole) {
    const round = this.currentRound;
    const safeGuesses = this.state.phase === "reveal"
      ? this.state.match.guesses
      : {
          p1: viewerRole === "p1" ? this.state.match.guesses.p1 : null,
          p2: viewerRole === "p2" ? this.state.match.guesses.p2 : null
        };

    return {
      code: this.room.id,
      phase: this.state.phase,
      role: viewerRole,
      games: gameCatalog,
      game: {
        key: this.game.key,
        name: this.game.name,
        description: this.game.description
      },
      playersJoined: {
        p1: this.seatFilled("p1"),
        p2: this.seatFilled("p2")
      },
      playersOnline: {
        p1: this.playerOnline("p1"),
        p2: this.playerOnline("p2")
      },
      names: this.state.names,
      locked: this.state.match.locked,
      totals: this.state.match.totals,
      roundWins: this.state.match.roundWins,
      index: this.state.match.index,
      totalRounds: this.state.match.rounds.length,
      round: this.game.getRoundView(round),
      reveal: this.state.phase === "reveal" ? this.state.reveal : null,
      guesses: safeGuesses,
      history: this.state.match.history
    };
  }

  emitState() {
    for (const [id, meta] of this.connections.entries()) {
      const conn = this.room.getConnection(id);
      if (!conn) {
        this.connections.delete(id);
        continue;
      }
      conn.send(JSON.stringify({
        type: "state",
        payload: this.publicState(meta.role)
      }));
    }
  }

  onConnect(conn, ctx) {
    const join = this.parseJoinContext(ctx.request.url);

    if (!this.seatFilled("p1") && !this.seatFilled("p2") && this.state.gameKey !== join.gameKey) {
      this.state = this.createState(join.gameKey);
    }

    const role = this.assignRole(conn, join.resumeToken || `guest:${conn.id}`);
    this.connections.set(conn.id, {
      role,
      resumeToken: join.resumeToken,
      gameKey: this.state.gameKey
    });
    this.normalizePhase();
    this.emitState();
  }

  onClose(conn) {
    const meta = this.connections.get(conn.id);
    if (meta?.role === "p1" && this.state.players.p1 === conn.id) {
      this.state.players.p1 = null;
      this.scheduleSeatRelease("p1");
    }
    if (meta?.role === "p2" && this.state.players.p2 === conn.id) {
      this.state.players.p2 = null;
      this.scheduleSeatRelease("p2");
    }
    this.connections.delete(conn.id);
    this.normalizePhase();
    this.emitState();
  }

  onMessage(message, sender) {
    let parsed;
    try {
      parsed = JSON.parse(message);
    } catch {
      return;
    }

    const meta = this.connections.get(sender.id);
    const role = meta?.role;
    const isPlayer = role === "p1" || role === "p2";

    if (parsed.type === "setName" && isPlayer) {
      const name = String(parsed.name || "").trim().slice(0, 32);
      if (name) this.state.names[role] = name;
    }

    if (parsed.type === "lock" && isPlayer && this.state.phase === "guess" && !this.state.match.locked[role]) {
      this.state.match.guesses[role] = this.game.sanitizeGuess(parsed.guess);
      this.state.match.locked[role] = true;

      if (this.state.match.locked.p1 && this.state.match.locked.p2) {
        this.state.reveal = this.game.resolveRound(this.state.match);
        this.state.phase = "reveal";
      }
    }

    if (parsed.type === "skip" && isPlayer && this.state.phase === "guess") {
      this.game.skipRound(this.state.match);
      this.game.advance(this.state.match);
      this.state.reveal = null;
      this.state.phase = this.state.match.index >= this.state.match.rounds.length ? "summary" : "guess";
      this.normalizePhase();
    }

    if (parsed.type === "next" && isPlayer && this.state.phase === "reveal") {
      this.game.advance(this.state.match);
      this.state.reveal = null;
      this.state.phase = this.state.match.index >= this.state.match.rounds.length ? "summary" : "guess";
      this.normalizePhase();
    }

    if (parsed.type === "restart" && isPlayer) {
      const next = this.createState(this.state.gameKey);
      next.playerTokens = { ...this.state.playerTokens };
      next.names = { ...this.state.names };
      next.players = {
        p1: this.playerOnline("p1") ? this.state.players.p1 : null,
        p2: this.playerOnline("p2") ? this.state.players.p2 : null
      };
      this.state = next;
      this.normalizePhase();
    }

    this.emitState();
  }
}
