import items from "./items.json";
import { clamp, compareScores, scoreAgainstHex, shuffle } from "../../core/utils.js";

const DEFAULT_GUESS = { h: 210, s: 18, b: 62 };

function roundView(round) {
  return {
    id: round.id,
    subject: round.subject,
    source: round.source,
    accent: round.accent,
    stageGlow: round.stageGlow,
    assetBg: round.assetBg,
    assetPath: round.assetPath,
    paintHex: round.trueHex
  };
}

export const logoToneGame = {
  key: "logo-tone",
  name: "Logo Tone",
  description: "Both players recreate the hidden brand color at the same time.",

  createMatch() {
    return {
      rounds: shuffle(items),
      index: 0,
      guesses: {
        p1: { ...DEFAULT_GUESS },
        p2: { ...DEFAULT_GUESS }
      },
      locked: { p1: false, p2: false },
      totals: { p1: 0, p2: 0 },
      roundWins: { p1: 0, p2: 0 },
      history: []
    };
  },

  getDefaultGuess() {
    return { ...DEFAULT_GUESS };
  },

  getRound(match) {
    return match.rounds[match.index] || null;
  },

  getRoundView(round) {
    return round ? roundView(round) : null;
  },

  sanitizeGuess(rawGuess) {
    return {
      h: clamp(Number(rawGuess?.h) || DEFAULT_GUESS.h, 0, 360),
      s: clamp(Number(rawGuess?.s) || DEFAULT_GUESS.s, 0, 100),
      b: clamp(Number(rawGuess?.b) || DEFAULT_GUESS.b, 0, 100)
    };
  },

  resolveRound(match) {
    const round = this.getRound(match);
    const p1Score = scoreAgainstHex(match.guesses.p1, round.trueHex);
    const p2Score = scoreAgainstHex(match.guesses.p2, round.trueHex);
    const winner = compareScores(p1Score, p2Score);

    match.guesses = {
      p1: { ...match.guesses.p1, score: p1Score },
      p2: { ...match.guesses.p2, score: p2Score }
    };
    match.totals.p1 += p1Score;
    match.totals.p2 += p2Score;
    if (winner === "p1" || winner === "p2") {
      match.roundWins[winner] += 1;
    }

    match.history.push({
      round: roundView(round),
      skipped: false,
      winner,
      answerHex: round.trueHex,
      p1: match.guesses.p1,
      p2: match.guesses.p2
    });

    return {
      winner,
      answerHex: round.trueHex
    };
  },

  skipRound(match) {
    const round = this.getRound(match);
    if (!round) return;
    match.history.push({
      round: roundView(round),
      skipped: true
    });
  },

  advance(match) {
    match.index += 1;
    match.guesses = {
      p1: this.getDefaultGuess(),
      p2: this.getDefaultGuess()
    };
    match.locked = { p1: false, p2: false };
  }
};
