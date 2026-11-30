import { ACTIONS } from './actions';
import { CREATURES } from './creatures';
import { CURRENCY } from './currency';
import { LEADERS } from './leaders';
import { SUPPORTS } from './supports';
import type { Ability, Handler } from './types';

/** Card id → ability. Cards without an entry only have definition data (e.g. Swordsman). */
const ABILITIES: Record<string, Ability> = {
  ...CURRENCY,
  ...LEADERS,
  ...CREATURES,
  ...SUPPORTS,
  ...ACTIONS,
};

export function getAbility(defId: string): Ability | undefined {
  return ABILITIES[defId];
}

/** Resolves a handler key of the form "<cardId>:<name>". */
export function getCardHandler(key: string): Handler {
  const split = key.indexOf(':');
  const handler = ABILITIES[key.slice(0, split)]?.handlers?.[key.slice(split + 1)];
  if (!handler) throw new Error(`Unknown handler: ${key}`);
  return handler;
}

export function abilityIds(): string[] {
  return Object.keys(ABILITIES);
}
