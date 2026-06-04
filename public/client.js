const SESSION_KEY = "round-duel-arcade-session";
const DEFAULT_GUESS = { h: 210, s: 18, b: 62 };
const NEUTRAL_GREY = "#7f8796";

const stage = document.getElementById("stage");
const revealPanel = document.getElementById("reveal-panel");
const summaryPanel = document.getElementById("summary-panel");
const gameSelect = document.getElementById("game-select");
const nameInput = document.getElementById("name-input");
const roomInput = document.getElementById("room-input");
const joinBtn = document.getElementById("join-btn");
const joinHelper = document.getElementById("join-helper");
const roomLabel = document.getElementById("room-label");
const gameLabel = document.getElementById("game-label");
const roleLabel = document.getElementById("role-label");
const phaseTitle = document.getElementById("phase-title");
const phaseText = document.getElementById("phase-text");
const p1Name = document.getElementById("p1-name");
const p2Name = document.getElementById("p2-name");
const p1Status = document.getElementById("p1-status");
const p2Status = document.getElementById("p2-status");
const p1Total = document.getElementById("p1-total");
const p2Total = document.getElementById("p2-total");
const promptSource = document.getElementById("prompt-source");
const promptTitle = document.getElementById("prompt-title");
const promptRound = document.getElementById("prompt-round");
const hueInput = document.getElementById("hue");
const satInput = document.getElementById("sat");
const briInput = document.getElementById("bri");
const hueValue = document.getElementById("hue-value");
const satValue = document.getElementById("sat-value");
const briValue = document.getElementById("bri-value");
const preview = document.getElementById("preview");
const previewText = document.getElementById("preview-text");
const lockBtn = document.getElementById("lock-btn");
const skipBtn = document.getElementById("skip-btn");
const nextBtn = document.getElementById("next-btn");
const restartBtn = document.getElementById("restart-btn");
const logoToneControls = document.getElementById("logo-tone-controls");

const svgCache = new Map();
let socket = null;
let connected = false;
let reconnectTimer = null;
let shouldReconnect = false;
let state = disconnectedState();

function disconnectedState() {
  return {
    code: normalizeCode(roomInput.value),
    role: "spectator",
    phase: "idle",
    games: [{ key: "logo-tone", name: "Logo Tone" }],
    game: { key: "logo-tone", name: "Logo Tone", description: "" },
    playersJoined: { p1: false, p2: false },
    playersOnline: { p1: false, p2: false },
    names: { p1: null, p2: null },
    locked: { p1: false, p2: false },
    totals: { p1: 0, p2: 0 },
    roundWins: { p1: 0, p2: 0 },
    index: 0,
    totalRounds: 0,
    round: null,
    reveal: null,
    guesses: { p1: DEFAULT_GUESS, p2: DEFAULT_GUESS },
    history: []
  };
}

function normalizeCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "DUEL";
}

function makeResumeToken() {
  return crypto.randomUUID?.() || `resume-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

function readSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      room: normalizeCode(parsed.room),
      game: parsed.game || "logo-tone",
      name: String(parsed.name || "").trim().slice(0, 32),
      resumeToken: parsed.resumeToken || makeResumeToken()
    };
  } catch {
    return null;
  }
}

function saveSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hsbToHex(h, s, v) {
  const sat = s / 100;
  const val = v / 100;
  const c = val * sat;
  const hh = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 1) [r, g, b] = [c, x, 0];
  else if (hh < 2) [r, g, b] = [x, c, 0];
  else if (hh < 3) [r, g, b] = [0, c, x];
  else if (hh < 4) [r, g, b] = [0, x, c];
  else if (hh < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = val - c;
  const toHex = (channel) => Math.round((channel + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function currentGuess() {
  return {
    h: Number(hueInput.value),
    s: Number(satInput.value),
    b: Number(briInput.value)
  };
}

async function fetchSvg(path) {
  if (!svgCache.has(path)) {
    svgCache.set(path, fetch(path).then((res) => res.text()));
  }
  return svgCache.get(path);
}

function extractSvgViewBox(svg) {
  const match = svg.match(/viewBox="([^"]+)"/i);
  if (match) return match[1];
  const width = svg.match(/\bwidth="([\d.]+)"/i)?.[1];
  const height = svg.match(/\bheight="([\d.]+)"/i)?.[1];
  return width && height ? `0 0 ${width} ${height}` : "0 0 24 24";
}

async function renderLogo(round, color, target) {
  if (!round) {
    target.innerHTML = "";
    return;
  }

  const rawSvg = await fetchSvg(round.assetPath);
  const recolored = rawSvg.replace(new RegExp(escapeRegExp(round.paintHex), "ig"), color);
  if (!round.assetBg) {
    target.innerHTML = recolored;
    return;
  }

  const viewBox = extractSvgViewBox(recolored);
  const inner = recolored
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "");
  const [minX, minY, width, height] = viewBox.split(/\s+/).map(Number);
  const padX = width * 0.08;
  const padY = height * 0.16;
  const outerViewBox = `${minX - padX} ${minY - padY} ${width + padX * 2} ${height + padY * 2}`;
  const radius = Math.max(6, Math.min(width, height) * 0.08);

  target.innerHTML = `
    <svg viewBox="${outerViewBox}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="${minX - padX}" y="${minY - padY}" width="${width + padX * 2}" height="${height + padY * 2}" rx="${radius}" ry="${radius}" fill="${round.assetBg}"></rect>
      ${inner}
    </svg>
  `;
}

function renderGameOptions(games) {
  gameSelect.innerHTML = games.map((game) => `<option value="${escapeHtml(game.key)}">${escapeHtml(game.name)}</option>`).join("");
  if ([...gameSelect.options].some((option) => option.value === state.game.key)) {
    gameSelect.value = state.game.key;
  }
}

function canLock() {
  return state.role !== "spectator"
    && state.phase === "guess"
    && state.playersJoined.p1
    && state.playersJoined.p2
    && state.playersOnline.p1
    && state.playersOnline.p2
    && !state.locked[state.role];
}

function applyQuery(room, game) {
  const url = new URL(location.href);
  url.searchParams.set("room", room);
  url.searchParams.set("game", game);
  history.replaceState(null, "", url);
}

function queueReconnect(delay = 800) {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    if (shouldReconnect && !connected) connect({ autoReconnect: true, preserveState: true });
  }, delay);
}

function connect(options = {}) {
  const session = readSession() || {
    room: normalizeCode(roomInput.value),
    game: gameSelect.value || "logo-tone",
    name: nameInput.value.trim(),
    resumeToken: makeResumeToken()
  };

  session.room = normalizeCode(roomInput.value || session.room);
  session.game = gameSelect.value || session.game || "logo-tone";
  session.name = nameInput.value.trim() || session.name;
  saveSession(session);

  roomInput.value = session.room;
  nameInput.value = session.name;
  gameSelect.value = session.game;
  shouldReconnect = true;
  applyQuery(session.room, session.game);

  if (socket) socket.close();
  connected = false;

  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${location.host}/parties/main/${session.room}?game=${encodeURIComponent(session.game)}&resume=${encodeURIComponent(session.resumeToken)}`;
  socket = new WebSocket(wsUrl);
  const currentSocket = socket;
  joinBtn.disabled = true;
  joinBtn.textContent = options.autoReconnect ? "Reconnecting..." : "Connecting...";

  currentSocket.addEventListener("open", () => {
    if (socket !== currentSocket) return;
    connected = true;
    joinBtn.disabled = false;
    joinBtn.textContent = "Reconnect";
    if (session.name) {
      currentSocket.send(JSON.stringify({ type: "setName", name: session.name }));
    }
  });

  currentSocket.addEventListener("message", async (event) => {
    if (socket !== currentSocket) return;
    const message = JSON.parse(event.data);
    if (message.type === "state") {
      state = message.payload;
      await renderState();
    }
  });

  currentSocket.addEventListener("close", () => {
    if (socket !== currentSocket) return;
    connected = false;
    joinBtn.disabled = false;
    joinBtn.textContent = "Join Room";
    if (shouldReconnect) {
      phaseTitle.textContent = "Reconnecting";
      phaseText.textContent = "Trying to bring the room back into sync...";
      queueReconnect();
      return;
    }
    state = disconnectedState();
    renderState().catch(console.error);
  });
}

async function renderState() {
  renderGameOptions(state.games || disconnectedState().games);
  roomLabel.textContent = state.code;
  gameLabel.textContent = state.game.name;
  roleLabel.textContent = state.role === "spectator" ? "SP" : state.names[state.role] || state.role.toUpperCase();

  p1Name.textContent = state.names.p1 || "P1";
  p2Name.textContent = state.names.p2 || "P2";
  p1Status.textContent = state.playersJoined.p1
    ? (state.playersOnline.p1 ? "online" : "rejoining")
    : "waiting";
  p2Status.textContent = state.playersJoined.p2
    ? (state.playersOnline.p2 ? "online" : "rejoining")
    : "waiting";
  p1Total.textContent = state.totals.p1.toFixed(2);
  p2Total.textContent = state.totals.p2.toFixed(2);

  if (state.phase === "idle") {
    phaseTitle.textContent = "Not connected";
    phaseText.textContent = "Connect to a room to start a two-player duel.";
  } else if (state.phase === "lobby") {
    phaseTitle.textContent = "Waiting for both players";
    phaseText.textContent = "Room is open. First two joiners claim the duel seats.";
  } else if (state.phase === "guess") {
    phaseTitle.textContent = "Guess the color";
    phaseText.textContent = state.playersOnline.p1 && state.playersOnline.p2
      ? "Both players are live. Lock when ready."
      : "One player is reconnecting. The seat is reserved and the round is paused in place.";
  } else if (state.phase === "reveal") {
    phaseTitle.textContent = "Round reveal";
    phaseText.textContent = "Scores are locked. Review the result, then move on.";
  } else {
    phaseTitle.textContent = "Match complete";
    phaseText.textContent = "Restart to reshuffle the room.";
  }

  promptSource.textContent = state.round ? state.round.source : "-";
  promptTitle.textContent = state.round ? state.round.subject : "Generate or join a room";
  promptRound.textContent = `Round ${Math.min(state.index + 1, state.totalRounds || 0)} of ${state.totalRounds || 0}`;

  const myGuess = state.guesses?.[state.role];
  if (state.phase === "guess" && myGuess) {
    hueInput.value = String(myGuess.h);
    satInput.value = String(myGuess.s);
    briInput.value = String(myGuess.b);
  }

  hueValue.textContent = hueInput.value;
  satValue.textContent = satInput.value;
  briValue.textContent = briInput.value;
  previewText.textContent = `H ${hueInput.value} | S ${satInput.value} | B ${briInput.value}`;

  const activeColor = hsbToHex(Number(hueInput.value), Number(satInput.value), Number(briInput.value));
  if (state.round) {
    if (state.phase === "guess" && state.role !== "spectator") {
      await renderLogo(state.round, activeColor, stage);
      await renderLogo(state.round, activeColor, preview);
    } else {
      await renderLogo(state.round, NEUTRAL_GREY, stage);
      await renderLogo(state.round, NEUTRAL_GREY, preview);
    }
  } else {
    stage.innerHTML = "";
    preview.innerHTML = "";
  }

  [hueInput, satInput, briInput, lockBtn].forEach((node) => {
    node.disabled = !canLock();
  });
  skipBtn.disabled = !(state.role !== "spectator" && state.phase === "guess");
  nextBtn.disabled = !(state.role !== "spectator" && state.phase === "reveal");
  restartBtn.disabled = !(state.role !== "spectator" && state.phase === "summary");
  nextBtn.classList.toggle("hidden", state.phase !== "reveal");
  restartBtn.classList.toggle("hidden", state.phase !== "summary");
  logoToneControls.classList.toggle("hidden", state.game.key !== "logo-tone");

  if (state.phase === "reveal" && state.round && state.reveal) {
    revealPanel.classList.remove("hidden");
    const winner = state.reveal.winner === "tie" ? "Tie round" : `${escapeHtml(state.names[state.reveal.winner] || state.reveal.winner.toUpperCase())} wins`;
    revealPanel.innerHTML = `
      <div class="reveal-grid">
        <div class="reveal-card">
          <p>${escapeHtml(state.names.p1 || "P1")}</p>
          <div class="reveal-thumb" id="reveal-p1"></div>
          <strong>${state.guesses.p1.score.toFixed(2)} pts</strong>
        </div>
        <div class="reveal-card">
          <p>Answer</p>
          <div class="reveal-thumb" id="reveal-answer"></div>
          <strong>${winner}</strong>
        </div>
        <div class="reveal-card">
          <p>${escapeHtml(state.names.p2 || "P2")}</p>
          <div class="reveal-thumb" id="reveal-p2"></div>
          <strong>${state.guesses.p2.score.toFixed(2)} pts</strong>
        </div>
      </div>
    `;
    await renderLogo(state.round, hsbToHex(state.guesses.p1.h, state.guesses.p1.s, state.guesses.p1.b), document.getElementById("reveal-p1"));
    await renderLogo(state.round, state.reveal.answerHex, document.getElementById("reveal-answer"));
    await renderLogo(state.round, hsbToHex(state.guesses.p2.h, state.guesses.p2.s, state.guesses.p2.b), document.getElementById("reveal-p2"));
  } else {
    revealPanel.classList.add("hidden");
    revealPanel.innerHTML = "";
  }

  if (state.phase === "summary") {
    summaryPanel.classList.remove("hidden");
    summaryPanel.innerHTML = `
      <div class="summary-list">
        ${state.history.map((entry) => `
          <div class="summary-row">
            <strong>${escapeHtml(entry.round.subject)}</strong>
            <p>${entry.skipped ? "Skipped" : `${escapeHtml(state.names[entry.winner] || (entry.winner === "tie" ? "Tie" : entry.winner.toUpperCase()))} | P1 ${entry.p1.score.toFixed(2)} / P2 ${entry.p2.score.toFixed(2)}`}</p>
          </div>
        `).join("")}
      </div>
    `;
  } else {
    summaryPanel.classList.add("hidden");
    summaryPanel.innerHTML = "";
  }

  joinHelper.textContent = connected
    ? `You are in room ${state.code}. Share the same room code to duel on another tab or device.`
    : "Choose a game, share a room code, and join from two tabs or devices.";
}

joinBtn.addEventListener("click", () => connect());
nameInput.addEventListener("change", () => {
  const session = readSession();
  if (session) saveSession({ ...session, name: nameInput.value.trim() });
  if (socket?.readyState === WebSocket.OPEN && nameInput.value.trim()) {
    socket.send(JSON.stringify({ type: "setName", name: nameInput.value.trim() }));
  }
});

[hueInput, satInput, briInput].forEach((input) => {
  input.addEventListener("input", () => {
    hueValue.textContent = hueInput.value;
    satValue.textContent = satInput.value;
    briValue.textContent = briInput.value;
    previewText.textContent = `H ${hueInput.value} | S ${satInput.value} | B ${briInput.value}`;
    if (state.round && state.phase === "guess" && state.role !== "spectator") {
      renderLogo(state.round, hsbToHex(Number(hueInput.value), Number(satInput.value), Number(briInput.value)), preview).catch(console.error);
      renderLogo(state.round, hsbToHex(Number(hueInput.value), Number(satInput.value), Number(briInput.value)), stage).catch(console.error);
    }
  });
});

lockBtn.addEventListener("click", () => {
  socket?.send(JSON.stringify({ type: "lock", guess: currentGuess() }));
});

skipBtn.addEventListener("click", () => {
  socket?.send(JSON.stringify({ type: "skip" }));
});

nextBtn.addEventListener("click", () => {
  socket?.send(JSON.stringify({ type: "next" }));
});

restartBtn.addEventListener("click", () => {
  socket?.send(JSON.stringify({ type: "restart" }));
});

window.addEventListener("focus", () => {
  if (shouldReconnect && (!socket || socket.readyState === WebSocket.CLOSED)) {
    connect({ autoReconnect: true, preserveState: true });
  }
});

const url = new URL(location.href);
const saved = readSession() || {
  room: normalizeCode(url.searchParams.get("room") || "DUEL"),
  game: url.searchParams.get("game") || "logo-tone",
  name: "",
  resumeToken: makeResumeToken()
};
roomInput.value = saved.room;
nameInput.value = saved.name;
gameSelect.innerHTML = `<option value="logo-tone">Logo Tone</option>`;
gameSelect.value = saved.game;
saveSession(saved);
renderState().catch(console.error);

if (saved.room && saved.name) {
  shouldReconnect = true;
  connect({ autoReconnect: true, preserveState: true });
}
