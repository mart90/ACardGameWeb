/**
 * Text for decisions. Prompt keys come from the engine ("<cardId>.<step>"); a test checks that
 * every prompt the engine can ask has text here.
 */
export const PROMPTS: Record<string, string> = {
  'socrates.look':
    'Socrates: the top card of your deck. A currency card is revealed and put into your hand.',
  'julius-caesar.boost': 'Julius Caesar: you may give a unit in play +1/+1 before combat resolves.',
  'squire.boost': 'Squire: you may give another unit in play +1/+1.',
  'scout.done': "Scout: your opponent's hand.",
  'crow.discard':
    "Crow: you may discard a currency card to give this +X power, where X is the currency's value.",
  'springald.weaken': 'Springald: you may give another unit in play -2 health.',
  'eagle.discard': 'Eagle: you may choose a support to discard.',
  'storyteller.recover':
    'Storyteller: you may put a legendary unit from your discard pile into your hand.',
  'beethoven.devote':
    'Beethoven: you may give a non-siege unit in play devotion before combat resolves.',
  'rout.return': "Rout: choose a unit to return to its owner's hand.",
  'demolish.discard': 'Demolish: choose a support to discard.',
  'copy.copy': 'Imitate: choose a unit to copy.',
  'copy.block': 'Imitate: choose an attacking unit for the copy to block.',
  'snipe.discard': 'Snipe: choose a unit to discard.',
  'barrage.siege':
    'Barrage: you may discard a siege unit from your hand to give -6 health instead of -3.',
  'barrage.weaken': 'Barrage: choose up to two units to give -3 health.',
  'barrage.weakenMore': 'Barrage: choose up to two units to give -6 health.',
  'wisdom.apply': 'Wisdom: choose two.',
  'trade.discard': 'Trade: choose a card to discard.',
  'market.look': 'Market: choose a shop pile to look at.',
  'market.draw': 'Market: the top two cards of that pile. Then you draw a card.',
  'revival.take':
    'Revival: choose a non-currency card from your discard pile to put into your hand.',
  'spy.discard':
    "Spy: here is your opponent's hand. You may choose a non-currency card for them to discard. Then you lose 1 life.",
  'reason.apply': 'Reason: choose one.',
  'reason.discard': 'Reason: choose a card to discard.',
  'inn.discard':
    'Inn: you may choose any number of units in your hand to discard. Gain life equal to their total base health.',
  'raid.discard': 'Raid: you may discard a cavalry card to draw two cards.',
  'reform.exile':
    'Reform: choose any number of cards from your hand to exile. Gain 1 life and 1 currency for each.',
  'upgrade.exile': 'Upgrade: choose a non-currency card from your hand to exile.',
  'upgrade.gain': 'Upgrade: choose a card from your shop to gain.',
  'plunder.take': "Plunder: here is your opponent's hand. Choose a currency card from it.",
  'plunder.resolve':
    'Plunder: you may discard non-siege units from your hand. With total base power 6 or more, your opponent exiles that card; otherwise, they discard it.',
  'library.choose': 'Library: choose one.',
  'library.take': 'Library: choose two cards from your discard pile to return to your hand.',
  'storm.discard':
    'Storm: choose any number of flying units in your hand to discard. Deal damage equal to their total base power.',
  'alchemy.exile':
    'Alchemy: choose a card from your hand to exile. Gain life equal to its cost plus 2.',
};

const GENERIC_OPTIONS: Record<string, string> = {
  yes: 'Yes',
  no: 'No',
  ok: 'OK',
};

/** Option labels that depend on the prompt. */
const PROMPT_OPTIONS: Record<string, Record<string, string>> = {
  'wisdom.apply': {
    draw: 'Draw two cards',
    life: 'Gain 3 life',
    legendary: 'Legendary units have -2/-2',
    buff: 'Your units have +1/+1',
  },
  'reason.apply': { draw: 'Draw two cards, then discard a card', silver: 'Gain a Silver' },
  'library.choose': {
    return: 'Return two cards from your discard pile',
    draw: 'Draw two cards',
  },
};

export function promptText(prompt: string): string {
  return PROMPTS[prompt] ?? prompt;
}

/** Label for a decision option. Tier options ("2"…"7") read as shop levels. */
export function optionLabel(prompt: string, option: string): string {
  const specific = PROMPT_OPTIONS[prompt]?.[option];
  if (specific) return specific;
  if (/^[2-7]$/.test(option)) {
    return prompt.startsWith('market') ? `${option}-cost pile` : `Level ${option}`;
  }
  return GENERIC_OPTIONS[option] ?? option;
}
