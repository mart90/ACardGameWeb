/**
 * Display text for every card, keyed by engine card id. Names are the legacy placeholders until
 * the retheme. Rules text describes what the engine does (including the phase 3 rulings in
 * docs/04), so keep the two in step when changing a card.
 */
export interface CardText {
  name: string;
  /** Rules text. Empty for cards fully described by their stats and type line. */
  text: string;
  flavor?: string;
}

export const CARD_TEXT: Record<string, CardText> = {
  // Basic supply and gained-only
  silver: { name: 'Silver', text: '' },
  gold: { name: 'Gold', text: '' },
  'the-messiah': {
    name: 'The Messiah',
    text: 'Just after combat resolves, if The Message is attached to this, you win the game.',
  },

  // Currency
  cobalt: {
    name: 'Cobalt',
    text: "Worth your opponent's shop level minus yours, plus 1.",
  },
  'black-market': {
    name: 'Black market',
    text: "Worth as much as the highest-value currency you've played this turn. When you buy this, exile the currency you paid with.",
  },
  diamond: { name: 'Diamond', text: 'When you play this, lose 1 life.' },

  // Leaders
  'marcus-aurelius': {
    name: 'Marcus Aurelius',
    text: 'You get an extra free shop refresh at the start of each turn.',
  },
  cleopatra: { name: 'Cleopatra', text: 'At the start of your turn, gain 1 life.' },
  'julius-caesar': {
    name: 'Julius Caesar',
    text: 'Just before combat resolves, you may give a unit +1/+1.',
  },
  alexander: { name: 'Alexander', text: 'Whenever you play a support card, draw a card.' },
  'attila-the-hun': {
    name: 'Attila the Hun',
    text: 'Whenever you deal damage to your opponent, deal 1 more.',
  },
  'thomas-aquinas': { name: 'Thomas Aquinas', text: 'When you buy a card, gain 2 life.' },
  charlemagne: {
    name: 'Charlemagne',
    text: "When attacking, the second unit you play can't be blocked, unless it has Taunt.",
  },
  gandhi: { name: 'Gandhi', text: 'Whenever you are attacked, gain 2 life and draw a card.' },
  'adam-smith': {
    name: 'Adam Smith',
    text: 'Whenever you buy a currency card, put it into your hand.',
  },
  moses: { name: 'Moses', text: 'Draw an extra card at the end of your turn.' },
  socrates: {
    name: 'Socrates',
    text: 'Whenever a card effect makes you draw two or more cards, draw one more.',
  },
  'genghis-khan': { name: 'Genghis Khan', text: 'Your cavalry have +1/+1.' },
  napoleon: { name: 'Napoleon', text: 'Your units have +2 power.' },
  'albert-einstein': {
    name: 'Albert Einstein',
    text: 'Whenever you play an action card with cost 4 or less, you may pay 1 life to resolve it an additional time.',
  },
  victoria: { name: 'Victoria', text: 'Whenever you buy a card, put it into your hand.' },
  'joan-of-arc': { name: 'Joan of Arc', text: 'Your defending units have +5 power.' },
  elizabeth: { name: 'Elizabeth', text: 'Whenever you play an action card, draw a card.' },
  'henry-george': { name: 'Henry George', text: 'Cards in your shop cost 2 less.' },
  'the-ancient': {
    name: 'The Ancient',
    text: 'Pay 5 currency: put a worship counter on this. When it has 10, you win the game.',
  },

  // Units
  thief: {
    name: 'Thief',
    text: 'Just after combat resolves, if this dealt damage to your opponent, they discard a card at random.',
  },
  swordsman: { name: 'Swordsman', text: '' },
  squire: {
    name: 'Squire',
    text: 'When you play this, you may give another unit +1/+1.',
  },
  scout: { name: 'Scout', text: "When you play this, look at your opponent's hand." },
  horseman: { name: 'Horseman', text: '' },
  assassin: { name: 'Assassin', text: "Can't block. If this is blocked, exile it." },
  'arrow-runner': {
    name: 'Arrow runner',
    text: 'When you play this, you may give a ranged unit in play +3 power.',
  },
  archer: {
    name: 'Archer',
    text: 'When attacking, at the end of combat, this deals damage to your opponent equal to its power.',
  },
  pikeman: { name: 'Pikeman', text: 'When this fights cavalry, it has +2/+2.' },
  hero: {
    name: 'Hero',
    text: 'When you play this, it gets +1/+1 for each other unit you have in play.',
  },
  captain: { name: 'Captain', text: 'Your infantry have +1/+1.' },
  scorpion: {
    name: 'Scorpion',
    text: 'When you play this, you may choose another unit in play with 2 or less health. Its owner discards it.',
  },
  'horse-archer': { name: 'Horse archer', text: 'Can only be blocked by ranged units.' },
  knight: { name: 'Knight', text: '' },
  falcon: {
    name: 'Falcon',
    text: "Your opponent's support cards don't affect this.",
  },
  crossbowman: {
    name: 'Crossbowman',
    text: 'When you play this as an attacker, deal 2 damage to your opponent.',
  },
  catapult: { name: 'Catapult', text: 'Overwhelming.' },
  paladin: {
    name: 'Paladin',
    text: 'When you play this, you may give another unit in play -2 health.',
  },
  'great-eagle': {
    name: 'Great eagle',
    text: 'When you play this, you may choose a support in play. Its owner discards it.',
  },
  champion: { name: 'Champion', text: 'Taunt.' },
  trebuchet: { name: 'Trebuchet', text: "Can't block. Overwhelming." },
  storyteller: {
    name: 'Storyteller',
    text: 'When you play this, you may put a legendary unit from your discard pile into your hand. This has +2/+2 for each legendary unit you have in play.',
  },
  'tree-of-life': {
    name: 'Tree of life',
    text: "Can block flying units. When this blocks a unit, gain life equal to the blocked unit's power.",
  },
  pegasus: {
    name: 'Pegasus',
    text: 'Overwhelming. This has +1/+1 for each other cavalry unit you have in play.',
  },
  dragon: {
    name: 'Dragon',
    text: 'When you play this, draw a card. When you discard this, you lose 3 life.',
  },

  // Supports
  rage: { name: 'Rage', text: 'Attach to a unit. It has +3 power.' },
  lifelink: {
    name: 'Lifelink',
    text: 'Attach to a friendly non-siege unit. Just before combat resolves, gain life equal to its power.',
  },
  blacksmith: { name: 'Blacksmith', text: 'Your units have +1 power.' },
  rout: {
    name: 'Rout',
    text: "Choose a unit. Return it to its owner's hand. They can't play it again this combat.",
  },
  inspiration: { name: 'Inspiration', text: 'Attach to a unit. It has +3/+2.' },
  wall: { name: 'Wall', text: 'Attacking units have -2 power.' },
  cancel: { name: 'Cancel', text: 'Choose a support in play. Its owner discards it.' },
  vigilance: {
    name: 'Vigilance',
    text: 'Attach to one of your units. It has +2/+2. After combat, return it to your hand.',
  },
  copy: {
    name: 'Imitate',
    text: 'Choose a unit in play. This enters play as a copy of that unit.',
  },
  volley: { name: 'Volley', text: "Your opponent's units have -1 health." },
  snipe: { name: 'Snipe', text: 'Choose a unit in play. Its owner discards it.' },
  leadership: { name: 'Leadership', text: 'Gain 1 life for each unit you have in play.' },
  charm: {
    name: 'Charm',
    text: 'Attach to an enemy unit. At the end of combat, if it damaged you, it becomes yours: put it into your discard pile. Then exile this.',
  },
  wings: { name: 'Wings', text: 'Attach to a unit. It has +3 power and Flying.' },
  swarm: {
    name: 'Swarm',
    text: 'Whenever you play a card with cost 4 or less, draw a card.',
  },
  barrage: {
    name: 'Barrage',
    text: 'Choose up to two units in play that cost 4 or less. Their owners discard them.',
  },
  castle: { name: 'Castle', text: "Attacking non-siege units don't deal damage to you." },
  flanking: {
    name: 'Flanking',
    text: 'At the end of combat, deal 1 damage to your opponent for each unit you have in play.',
  },
  'the-message': {
    name: 'The Message',
    text: 'Attach to a friendly unit. It has +3 power. At the end of combat, if this is still attached, exile that unit and gain The Messiah.',
  },
  valor: { name: 'Valor', text: 'Your units have +3/+3.' },
  'siege-engineers': {
    name: 'Siege engineers',
    text: 'Attach to a siege unit. It has +8 power.',
  },
  wisdom: {
    name: 'Wisdom',
    text: 'Choose two: Draw two cards; Gain 3 life; Legendary units have -2/-2; Your units have +2/+1.',
  },

  // Actions
  trade: {
    name: 'Trade',
    text: 'Discard a card. If you did and it was a currency, draw two cards. If it was any other type, gain a Silver.',
  },
  market: {
    name: 'Market',
    text: 'Look at the top two cards of a shop pile. Draw a card.',
  },
  well: { name: 'Well', text: 'Gain 2 life.' },
  recall: {
    name: 'Recall',
    text: 'Put a non-currency card from your discard pile into your hand.',
  },
  sacrifice: { name: 'Sacrifice', text: 'You lose 4 life. Then, deal 2 damage to your opponent.' },
  merchant: { name: 'Merchant', text: 'This turn, cards in your shop cost 1 less.' },
  spy: {
    name: 'Spy',
    text: "Look at your opponent's hand. You may choose a non-currency card from it. They discard it. You lose 1 life.",
  },
  reason: { name: 'Reason', text: 'Choose one: Draw two cards, or gain a Silver.' },
  inn: {
    name: 'Inn',
    text: 'Discard any number of units. Gain life equal to their total base health.',
  },
  raid: {
    name: 'Raid',
    text: 'Deal 2 damage to your opponent. You may discard a cavalry card from your hand. If you do, draw two cards.',
  },
  reform: {
    name: 'Reform',
    text: 'Exile any number of cards from your hand. Gain 1 life and 1 currency to spend for each card exiled this way.',
  },
  upgrade: {
    name: 'Upgrade',
    text: 'Exile a non-currency card from your hand. Gain a card from your shop.',
  },
  replenish: { name: 'Replenish', text: 'Discard your hand. Draw three cards.' },
  university: { name: 'University', text: 'Draw two cards. Gain 1 life.' },
  plunder: {
    name: 'Plunder',
    text: "Look at your opponent's hand and choose a currency card from it. If you discard units with total base power 6 or more, they exile it. Otherwise, they discard it.",
  },
  library: {
    name: 'Library',
    text: 'Choose one: return two cards from your discard pile to your hand, or draw two cards.',
  },
  alchemy: {
    name: 'Alchemy',
    text: 'Exile a card from your hand. Gain life equal to its cost plus 2.',
  },
  storm: {
    name: 'Storm',
    text: 'Discard any number of flying units from your hand. Deal damage to your opponent equal to their total base power.',
  },
  'fires-of-industry': {
    name: 'Fires of industry',
    text: 'Draw until you have seven cards in hand. Discard any currency cards drawn this way.',
  },
  'free-trade': {
    name: 'Free trade',
    text: 'For the rest of this turn, you can buy cards from shop discard piles.',
  },
};
