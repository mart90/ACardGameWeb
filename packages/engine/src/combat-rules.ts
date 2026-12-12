import { getAbility } from './abilities/registry';
import { getCardDef } from './cards/library';
import type { Keyword, Subtype } from './cards/types';
import type { LaneOutcome } from './events';
import type { Illegal } from './legal';
import { activeSources, defOf, instance } from './queries';
import type { GameState } from './state';
import type { InstanceId, PlayerId } from './types';

// Pure combat queries. Stats are always computed from base values, attachments, temporary
// effects and the static effects of active cards. Nothing is ever written back onto cards.

function attachedTo(s: GameState, creature: InstanceId): InstanceId[] {
  return s.combat?.attachments[creature] ?? [];
}

/**
 * Does `source` leave `creature` alone? A unit that ignores enemy supports (Falcon) isn't affected
 * by support cards whose owner isn't the unit's owner: no stat changes, attachments, damage
 * prevention or choosing it.
 */
export function unaffectedBy(s: GameState, creature: InstanceId, source: InstanceId): boolean {
  return (
    hasKeyword(s, creature, 'ignoresEnemySupports') &&
    defOf(s, source).type === 'support' &&
    instance(s, source).owner !== instance(s, creature).owner
  );
}

function statModTotal(s: GameState, creature: InstanceId, stat: 'power' | 'defense'): number {
  let total = 0;
  for (const source of activeSources(s)) {
    if (unaffectedBy(s, creature, source)) continue;
    const mod = getAbility(instance(s, source).defId)?.statMod?.(s, source, creature);
    total += mod?.[stat] ?? 0;
  }
  return total;
}

/**
 * A creature's power as combat would use it right now: every modifier is added up (so a Wall
 * can take power below 0 and a later buff only partly makes up for it), then the total is never
 * less than 0.
 */
export function powerOf(s: GameState, iid: InstanceId): number {
  let power = defOf(s, iid).power ?? 0;
  for (const a of attachedTo(s, iid)) power += defOf(s, a).attach?.power ?? 0;
  power += s.combat?.cardState[iid]?.power ?? 0;
  return Math.max(0, power + statModTotal(s, iid, 'power'));
}

export function defenseOf(s: GameState, iid: InstanceId): number {
  let defense = defOf(s, iid).defense ?? 0;
  for (const a of attachedTo(s, iid)) defense += defOf(s, a).attach?.defense ?? 0;
  defense += s.combat?.cardState[iid]?.defense ?? 0;
  return defense + statModTotal(s, iid, 'defense');
}

export function subtypesOf(s: GameState, iid: InstanceId): Subtype[] {
  const result = new Set<Subtype>(defOf(s, iid).subtypes);
  for (const a of attachedTo(s, iid)) {
    for (const t of defOf(s, a).attach?.grantsSubtypes ?? []) result.add(t);
  }
  return [...result];
}

/** Printed keywords and those granted by attached supports. */
function ownKeyword(s: GameState, iid: InstanceId, keyword: Keyword): boolean {
  return (
    defOf(s, iid).keywords.includes(keyword) ||
    attachedTo(s, iid).some((a) => defOf(s, a).attach?.grantsKeywords?.includes(keyword))
  );
}

export function hasKeyword(s: GameState, iid: InstanceId, keyword: Keyword): boolean {
  return keyword === 'devotion' ? hasDevotion(s, iid) : ownKeyword(s, iid, keyword);
}

/** The units on the other side of a creature's lane: an attacker's blockers, or what it blocks. */
export function fightingUnits(s: GameState, iid: InstanceId): InstanceId[] {
  const combat = s.combat;
  if (!combat) return [];
  if (combat.attackers.includes(iid)) return [...(combat.blockers[iid] ?? [])];
  const attacker = combat.attackers.find((a) => combat.blockers[a]?.includes(iid));
  return attacker === undefined ? [] : [attacker];
}

/**
 * The supports of `creature`'s owner that affect it right now: attached to it, or in play with a
 * static effect that applies to it (a stat change, or devotion). One-shot effects (Barrage) don't
 * count once they've happened.
 */
export function friendlySupportsAffecting(s: GameState, creature: InstanceId): InstanceId[] {
  const owner = instance(s, creature).owner;
  // Attached supports first: most have no ability (Rage), so they aren't active sources.
  const attached = attachedTo(s, creature).filter((a) => instance(s, a).owner === owner);
  const inPlay = activeSources(s).filter((src) => {
    if (defOf(s, src).type !== 'support' || instance(s, src).owner !== owner) return false;
    if (attached.includes(src)) return false;
    const ability = getAbility(instance(s, src).defId);
    return (
      ability?.statMod?.(s, src, creature) != null ||
      ability?.grantsDevotion?.(s, src, creature) === true
    );
  });
  return [...attached, ...inPlay];
}

/**
 * Devotion: printed, from an attached support (Devotion, The Message), from an effect this combat
 * (Monk, Beethoven) or from a card in play (Monastery). A unit fighting a Monk never has it.
 */
function hasDevotion(s: GameState, iid: InstanceId): boolean {
  if (fightingUnits(s, iid).some((u) => ownKeyword(s, u, 'deniesDevotion'))) return false;
  if (ownKeyword(s, iid, 'devotion') || s.combat?.cardState[iid]?.devotion) return true;
  return activeSources(s).some(
    (src) =>
      !unaffectedBy(s, iid, src) &&
      getAbility(instance(s, src).defId)?.grantsDevotion?.(s, src, iid) === true,
  );
}

/**
 * A would-be blocker: a card in hand, or Imitate as the unit it would copy (`as`). Nothing is
 * attached to a card in hand, so its definition says everything.
 */
interface Blocker {
  iid: InstanceId;
  as?: string;
}

function blockerDef(s: GameState, b: Blocker) {
  return b.as === undefined ? defOf(s, b.iid) : getCardDef(b.as);
}

export function isOnBattlefield(s: GameState, iid: InstanceId): boolean {
  return s.players.some((ps) => ps.battlefield.includes(iid));
}

function nameOf(s: GameState, iid: InstanceId): string {
  return instance(s, iid).defId;
}

/** Can `blocker` block `attacker`, ignoring the taunt rule? */
function checkBlockIgnoringTaunt(s: GameState, b: Blocker, attacker: InstanceId): Illegal {
  if (!s.combat?.attackers.includes(attacker)) return 'That is not an attacking creature';
  const def = blockerDef(s, b);
  if (def.keywords.includes('cannotBlock')) return `${def.id} can't block`;
  if (s.combat.cardState[attacker]?.unblockable) return "That creature can't be blocked";

  const blockerTypes = def.subtypes;
  const attackerTypes = subtypesOf(s, attacker);
  if (hasKeyword(s, attacker, 'unblockableByInfantry') && blockerTypes.includes('infantry')) {
    return "Infantry can't block that creature";
  }
  if (hasKeyword(s, attacker, 'unblockableByWeak') && (def.defense ?? 0) < 3) {
    return "Units with less than 3 health can't block that creature";
  }
  if (
    attackerTypes.includes('flying') &&
    !blockerTypes.includes('flying') &&
    !blockerTypes.includes('ranged') &&
    !def.keywords.includes('canBlockFlying')
  ) {
    return 'Flying creatures can only be blocked by flying or ranged creatures';
  }
  return null;
}

/**
 * Can `blocker` (a creature in the defender's hand) block `attacker`? Taunt: while an attacking
 * taunt creature isn't blocked (its lane wouldn't resolve as blocked right now), the defender
 * must block it first, if this blocker is able to. `as` checks Imitate as a copy of that unit.
 */
export function checkBlock(
  s: GameState,
  blocker: InstanceId,
  attacker: InstanceId,
  as?: string,
): Illegal {
  const b: Blocker = { iid: blocker, ...(as === undefined ? {} : { as }) };
  const basic = checkBlockIgnoringTaunt(s, b, attacker);
  if (basic) return basic;
  const combat = s.combat!;
  if (hasKeyword(s, attacker, 'taunt')) return null;
  const mustBlock = combat.attackers.find(
    (a) =>
      hasKeyword(s, a, 'taunt') &&
      !laneOutcome(s, a).blocked &&
      checkBlockIgnoringTaunt(s, b, a) === null,
  );
  return mustBlock === undefined ? null : `You must block ${nameOf(s, mustBlock)} first`;
}

/** Can `support` (owned by `owner`) be attached to `creature`? */
export function checkAttach(
  s: GameState,
  support: InstanceId,
  owner: PlayerId,
  creature: InstanceId,
): Illegal {
  const spec = defOf(s, support).attach;
  if (!spec) return 'That card does not attach to creatures';
  if (
    !s.cards[creature] ||
    !isOnBattlefield(s, creature) ||
    defOf(s, creature).type !== 'creature'
  ) {
    return 'Choose a creature on the battlefield';
  }
  const creatureOwner = instance(s, creature).owner;
  if (spec.target === 'friendly' && creatureOwner !== owner) return 'Choose one of your creatures';
  if (spec.target === 'enemy' && creatureOwner === owner) return "Choose an opponent's creature";
  const types = subtypesOf(s, creature);
  if (spec.requiresSubtype && !types.includes(spec.requiresSubtype)) {
    return `Choose a ${spec.requiresSubtype} creature`;
  }
  if (spec.excludesSubtype && types.includes(spec.excludesSubtype)) {
    return `Can't attach to a ${spec.excludesSubtype} creature`;
  }
  if (creatureOwner !== owner && hasKeyword(s, creature, 'ignoresEnemySupports')) {
    return "Your support cards don't affect that unit";
  }
  return null;
}

/**
 * Extra stats a creature gets in a lane from fighting the units on the other side (Pikeman vs
 * cavalry): the largest bonus against any one of them, not one per opponent.
 */
function laneBonus(
  s: GameState,
  self: InstanceId,
  opponents: InstanceId[],
  stat: 'power' | 'defense',
): number {
  const ability = getAbility(instance(s, self).defId);
  if (!ability?.laneMod) return 0;
  return Math.max(0, ...opponents.map((o) => ability.laneMod!(s, self, o)?.[stat] ?? 0));
}

/** Is the lane damage of this attacking creature prevented (Castle)? */
export function isDamagePrevented(s: GameState, attacker: InstanceId): boolean {
  return activeSources(s).some(
    (src) =>
      !unaffectedBy(s, attacker, src) &&
      getAbility(instance(s, src).defId)?.preventsDamageFrom?.(s, src, attacker) === true,
  );
}

/**
 * How an attacking creature's lane resolves right now. It is blocked if its power is less than
 * the blockers' total defense, or its defense is at most the blockers' total power. Unblocked, it
 * deals its power; blocked while overwhelming, it deals power minus total blocker defense.
 */
export function laneOutcome(s: GameState, attacker: InstanceId): LaneOutcome {
  const blockers = [...(s.combat?.blockers[attacker] ?? [])];
  const power = powerOf(s, attacker) + laneBonus(s, attacker, blockers, 'power');
  const defense = defenseOf(s, attacker) + laneBonus(s, attacker, blockers, 'defense');
  // Each blocker adds its own power; one weakened below 0 doesn't cancel out another's.
  const blockPower = blockers.reduce(
    (sum, b) => sum + powerOf(s, b) + laneBonus(s, b, [attacker], 'power'),
    0,
  );
  const blockDefense = blockers.reduce(
    (sum, b) => sum + defenseOf(s, b) + laneBonus(s, b, [attacker], 'defense'),
    0,
  );
  const blocked = blockers.length > 0 && (power < blockDefense || defense <= blockPower);
  let damage = power;
  if (blocked)
    damage = hasKeyword(s, attacker, 'overwhelming') ? Math.max(0, power - blockDefense) : 0;
  const prevented = damage > 0 && isDamagePrevented(s, attacker);
  if (prevented) damage = 0;
  return {
    attacker,
    blockers,
    power,
    defense,
    blockPower,
    blockDefense,
    blocked,
    prevented,
    damage,
  };
}
