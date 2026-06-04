import { logoToneGame } from "./logo-tone/index.js";

export const gameRegistry = {
  [logoToneGame.key]: logoToneGame
};

export const gameCatalog = Object.values(gameRegistry).map((game) => ({
  key: game.key,
  name: game.name,
  description: game.description
}));

export function getGame(gameKey) {
  return gameRegistry[gameKey] || logoToneGame;
}
