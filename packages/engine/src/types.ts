export type PlayerId = 0 | 1;
export type InstanceId = number;
export type Tier = 2 | 3 | 4 | 5 | 6 | 7;

export const TIERS: readonly Tier[] = [2, 3, 4, 5, 6, 7];
export const PLAYERS: readonly PlayerId[] = [0, 1];

export const opponentOf = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

export function isTier(n: number): n is Tier {
  return Number.isInteger(n) && n >= 2 && n <= 7;
}
