/**
 * Text for decisions. Prompt keys come from the engine ("<cardId>.<step>"); a test checks that
 * every prompt the engine can ask has text here.
 */
export const PROMPTS: Record<string, string> = {
  'julius-caesar.boost': 'Julius Caesar: you may give a creature +1/+1 before combat resolves.',
  'squire.boost': 'Squire: you may give another creature +1/+1.',
  'scout.done': "Scout: your opponent's hand.",
  'arrow-runner.boost': 'Arrow runner: you may give a ranged creature +3 power.',
  'scorpion.discard': 'Scorpion: you may choose a creature with 2 or less defense to discard.',
  'falcon.return': "Falcon: here is your opponent's hand. Return Falcon to your hand?",
  'paladin.weaken': 'Paladin: you may give another creature -2 defense.',
  'great-eagle.discard': 'Great eagle: you may choose a support in play to discard.',
  'storyteller.recover':
    'Storyteller: you may put a legendary creature from your discard pile into your hand.',
  'albert-einstein.again': 'Albert Einstein: resolve that action again?',
  'rout.return': "Rout: choose a creature to return to its owner's hand.",
  'cancel.discard': 'Cancel: choose a support to discard.',
  'copy.copy': 'Copy: choose one of your attacking creatures to copy.',
  'snipe.discard': 'Snipe: choose a creature to discard.',
  'barrage.discard': 'Barrage: choose up to two creatures costing 4 or less to discard.',
  'wisdom.apply': 'Wisdom: choose two.',
  'trade.discard': 'Trade: choose a card to discard.',
  'market.look': 'Market: choose a shop pile to look at.',
  'market.bottom': 'Market: choose any cards to put on the bottom of the pile.',
  'recall.take': 'Recall: choose a card from your discard pile to put into your hand.',
  'spy.discard':
    "Spy: here is your opponent's hand. You may choose a non-currency card for them to discard.",
  'reason.apply': 'Reason: choose one.',
  'breakthrough.apply': 'Breakthrough: choose your shop level for this turn.',
  'raid.discard': 'Raid: you may discard a cavalry card to draw two cards.',
  'reform.exile': 'Reform: choose a card from your hand to exile.',
  'upgrade.exile': 'Upgrade: choose a non-currency card from your hand to exile.',
  'upgrade.gain': 'Upgrade: choose a card from your shop to gain.',
  'chapel.exile': 'Chapel: choose two or more cards from your hand to exile.',
  'redeploy.take': 'Redeploy: choose up to two creatures from your discard pile.',
  'library.discard': 'Library: this is the top card of your deck. Discard it?',
  'alchemy.exile': 'Alchemy: choose a card from your hand to exile.',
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
    legendary: 'Legendary creatures have -4/-4',
    buff: 'Your creatures have +2/+1',
  },
  'reason.apply': { silver: 'Gain a Silver', draw: 'Draw two cards' },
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
