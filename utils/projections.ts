import { Player, ProjectionValue, ProjectionWeights } from "./types";

const PITCHER_POSITIONS = new Set(["SP", "RP"]);

function isPitcherPosition(position: string): boolean {
  return PITCHER_POSITIONS.has(position);
}

export function blendPlayerValues(
  playerId: string,
  playersBySystem: { [system: string]: { [playerId: string]: ProjectionValue } },
  weights: ProjectionWeights,
  isPitcher: boolean
): ProjectionValue | null {
  let totalWeight = 0;
  let weightedPrice = 0;
  let weightedIPrice = 0;
  let weightedAdp = 0;

  for (const [system, systemWeights] of Object.entries(weights)) {
    const weight = isPitcher ? systemWeights.pitchers : systemWeights.hitters;
    if (weight <= 0) continue;
    const systemData = playersBySystem[system];
    if (!systemData || !systemData[playerId]) continue;

    const values = systemData[playerId];
    totalWeight += weight;
    weightedPrice += values.price * weight;
    weightedIPrice += values.iPrice * weight;
    weightedAdp += values.adp * weight;
  }

  if (totalWeight === 0) return null;

  return {
    price: weightedPrice / totalWeight,
    iPrice: weightedIPrice / totalWeight,
    adp: weightedAdp / totalWeight,
  };
}

export function reblendAllPlayers(
  playerData: { [position: string]: Player[] },
  playersBySystem: { [system: string]: { [playerId: string]: ProjectionValue } },
  weights: ProjectionWeights
): { [position: string]: Player[] } {
  const result: { [position: string]: Player[] } = {};

  for (const [position, players] of Object.entries(playerData)) {
    const isPitcher = isPitcherPosition(position);

    result[position] = players.map((player) => {
      // Custom players (negative adp) don't get blended
      if (player.adp < 0) return player;

      const blended = blendPlayerValues(player.id, playersBySystem, weights, isPitcher);
      if (!blended) return player;

      return {
        ...player,
        price: blended.price,
        iPrice: blended.iPrice,
        adp: blended.adp,
      };
    });
  }

  return result;
}
