/**
 * Card definitions hold mechanics only. Names, rules text, flavor and art live in @acg/content,
 * keyed by `id`, so the retheme never touches rules code.
 */
export type CardType = 'currency' | 'action' | 'leader' | 'creature' | 'support';

export type Subtype = 'infantry' | 'cavalry' | 'ranged' | 'flying' | 'siege' | 'legendary';

/** instant: resolves and leaves. permanent: stays on the battlefield for the combat. attached: equipment. */
export type SupportKind = 'instant' | 'permanent' | 'attached';

/** Static combat keywords, read by the combat code (phase 2). Never check card ids for rules. */
export type Keyword =
  | 'overwhelming'
  | 'taunt'
  | 'cannotBlock'
  | 'unblockableByInfantry'
  /** Can't be blocked by units with less than 3 base health (Paladin). */
  | 'unblockableByWeak'
  | 'canBlockFlying'
  | 'exileWhenBlocked'
  /** The opponent's support cards don't affect it (Falcon). */
  | 'ignoresEnemySupports'
  /** When combat resolves, its owner gains life equal to its power. Also granted by effects. */
  | 'devotion'
  /** Units fighting it can't have devotion (Monk). */
  | 'deniesDevotion';

/** Data for attached supports (equipment): what they can attach to and the static bonus they give. */
export interface AttachSpec {
  readonly target: 'any' | 'friendly' | 'enemy';
  readonly requiresSubtype?: Subtype;
  readonly excludesSubtype?: Subtype;
  readonly power?: number;
  readonly defense?: number;
  readonly grantsSubtypes?: readonly Subtype[];
  readonly grantsKeywords?: readonly Keyword[];
}

export interface CardDef {
  readonly id: string;
  readonly type: CardType;
  /** null for cards that can't be bought and have no cost (e.g. gained-only cards). */
  readonly cost: number | null;
  /** Copies in the shop pool. 0 = not in the pool (basic supply or gained only). */
  readonly poolCopies: number;
  readonly subtypes: readonly Subtype[];
  readonly keywords: readonly Keyword[];
  readonly power?: number;
  readonly defense?: number;
  /** Base currency value. Dynamic values (e.g. Alms) come from abilities in phase 3. */
  readonly value?: number;
  readonly supportKind?: SupportKind;
  /** Required when supportKind is 'attached'. */
  readonly attach?: AttachSpec;
}
