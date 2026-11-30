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
  sauron: {
    name: 'Sauron',
    text: 'Trample. If Ring of power is attached to this at the end of combat, you win the game.',
  },

  // Currency
  cobalt: {
    name: 'Cobalt',
    text: "Worth your opponent's shop level minus yours, plus 1. Worth nothing if your shop level is higher.",
  },
  'black-market': {
    name: 'Black market',
    text: "Worth as much as the highest-value currency you've played this turn. When you buy this, exile the currency you paid with.",
  },
  diamond: { name: 'Diamond', text: 'When you play this, lose 2 life.' },

  // Leaders
  'marcus-aurelius': {
    name: 'Marcus Aurelius',
    text: 'You get an extra free shop refresh each turn.',
  },
  cleopatra: { name: 'Cleopatra', text: 'At the start of your turn, gain 1 life.' },
  'julius-caesar': {
    name: 'Julius Caesar',
    text: 'Just before each combat resolves, you may give a creature +1/+1.',
  },
  alexander: { name: 'Alexander', text: 'Whenever you play a support card, draw a card.' },
  'osama-bin-laden': {
    name: 'Osama Bin Laden',
    text: 'Whenever you deal damage to your opponent, deal 1 more.',
  },
  'thomas-aquinas': { name: 'Thomas Aquinas', text: 'Whenever you buy a card, gain 2 life.' },
  charlemagne: {
    name: 'Charlemagne',
    text: "When attacking, the second creature you play can't be blocked, unless it has Taunt.",
  },
  gandhi: { name: 'Gandhi', text: 'Whenever you are attacked, gain 2 life and draw a card.' },
  'adam-smith': {
    name: 'Adam Smith',
    text: 'Whenever you buy a currency card, put it into your hand.',
  },
  moses: { name: 'Moses', text: 'Draw an extra card at the end of your turn.' },
  socrates: {
    name: 'Socrates',
    text: 'Whenever a card effect makes you draw cards, draw one more.',
  },
  'genghis-khan': { name: 'Genghis Khan', text: 'Your cavalry have +2/+1.' },
  napoleon: { name: 'Napoleon', text: 'Your creatures have +2 power.' },
  'albert-einstein': {
    name: 'Albert Einstein',
    text: 'Whenever you play an action card that costs 4 or less, you may resolve it again.',
  },
  victoria: { name: 'Victoria', text: 'Whenever you buy a card, put it into your hand.' },
  'joan-of-arc': { name: 'Joan of Arc', text: 'Your defending creatures have +5 power.' },
  elizabeth: { name: 'Elizabeth', text: 'Whenever you play an action card, draw a card.' },
  beethoven: { name: 'Beethoven', text: 'Cards in your shop cost 2 less.' },
  eva: {
    name: 'Eva',
    text: 'Pay 5 currency: put a worship counter on this. When it has 10, you win the game.',
  },

  // Creatures
  thief: {
    name: 'Thief',
    text: 'At the end of combat, if this dealt damage to your opponent, they discard a card at random.',
  },
  swordsman: { name: 'Swordsman', text: '' },
  squire: { name: 'Squire', text: 'When you play this, you may give another creature +1/+1.' },
  scout: { name: 'Scout', text: "When you play this, look at your opponent's hand." },
  horseman: { name: 'Horseman', text: '' },
  assassin: { name: 'Assassin', text: "Can't block. If this is blocked, exile it." },
  'arrow-runner': {
    name: 'Arrow runner',
    text: 'When you play this, you may give a ranged creature +3 power.',
  },
  archer: {
    name: 'Archer',
    text: 'When attacking, at the end of combat, this deals damage equal to its power to your opponent, whether or not it was blocked.',
  },
  pikeman: { name: 'Pikeman', text: 'Has +3 defense when fighting cavalry.' },
  hero: {
    name: 'Hero',
    text: 'When you play this, it gets +1/+1 for each other creature you have in play.',
  },
  captain: { name: 'Captain', text: 'Your infantry have +2/+2.' },
  scorpion: {
    name: 'Scorpion',
    text: 'When you play this, you may choose another creature with 2 or less defense. Its owner discards it.',
  },
  'horse-archer': { name: 'Horse archer', text: 'Can only be blocked by ranged creatures.' },
  knight: { name: 'Knight', text: '' },
  falcon: {
    name: 'Falcon',
    text: "When you play this, look at your opponent's hand. Then you may return this to your hand.",
  },
  crossbowman: {
    name: 'Crossbowman',
    text: 'When you play this as an attacker, deal 2 damage to your opponent.',
  },
  catapult: { name: 'Catapult', text: 'Trample.' },
  paladin: {
    name: 'Paladin',
    text: 'When you play this, you may give another creature -2 defense.',
  },
  'great-eagle': {
    name: 'Great eagle',
    text: 'When you play this, you may choose a support in play. Its owner discards it.',
  },
  champion: { name: 'Champion', text: 'Taunt.' },
  trebuchet: { name: 'Trebuchet', text: "Can't block. Trample." },
  storyteller: {
    name: 'Storyteller',
    text: 'When you play this, you may put a legendary creature from your discard pile into your hand.',
  },
  'tree-of-life': {
    name: 'Tree of life',
    text: 'Can block flying creatures. When this blocks, gain 3 life.',
  },
  pegasus: { name: 'Pegasus', text: 'Has +1/+1 for each other cavalry you have in play.' },
  dragon: { name: 'Dragon', text: 'When you play this, draw a card.' },

  // Supports
  rage: { name: 'Rage', text: 'Attach to a creature. It has +3 power.' },
  lifelink: {
    name: 'Lifelink',
    text: 'Attach to one of your non-siege creatures. At the end of combat, gain life equal to its power.',
  },
  blacksmith: { name: 'Blacksmith', text: 'Your creatures have +1 power.' },
  rout: {
    name: 'Rout',
    text: "Return a creature to its owner's hand. It can't be played again this combat.",
  },
  inspiration: { name: 'Inspiration', text: 'Attach to a creature. It has +3/+2.' },
  wall: { name: 'Wall', text: 'Attacking creatures have -2 power.' },
  cancel: { name: 'Cancel', text: 'Choose a support in play. Its owner discards it.' },
  vigilance: {
    name: 'Vigilance',
    text: 'Attach to one of your creatures. It has +2/+2. At the end of combat, return it to your hand.',
  },
  copy: {
    name: 'Copy',
    text: 'Attacker only. Choose one of your attacking creatures. A copy of it attacks until the end of combat.',
  },
  volley: { name: 'Volley', text: "Your opponent's creatures have -1 defense." },
  snipe: { name: 'Snipe', text: 'Choose a creature in play. Its owner discards it.' },
  leadership: { name: 'Leadership', text: 'Draw a card for each creature you have in play.' },
  wololo: {
    name: 'Wololo',
    text: 'Attach to an enemy creature. At the end of combat, if it damaged you, it becomes yours: put it into your discard pile. Then exile this.',
  },
  wings: { name: 'Wings', text: 'Attach to a creature. It has +3 power and Flying.' },
  overwhelm: {
    name: 'Overwhelm',
    text: 'During this combat, whenever you play a card that costs 4 or less, draw a card.',
  },
  barrage: {
    name: 'Barrage',
    text: 'Choose up to two creatures that cost 4 or less. Their owners discard them.',
  },
  castle: { name: 'Castle', text: 'Prevent all damage from attacking non-siege creatures.' },
  flanking: {
    name: 'Flanking',
    text: 'At the end of combat, deal 1 damage to your opponent for each creature you have in play.',
  },
  'ring-of-power': {
    name: 'Ring of power',
    text: "Attach to one of your creatures. It has +3 power. At the end of combat, exile that creature and gain Sauron. If it's on Sauron, you win the game instead.",
  },
  valor: { name: 'Valor', text: 'Your creatures have +3/+3.' },
  engineering: { name: 'Engineering', text: 'Attach to a siege creature. It has +10 power.' },
  wisdom: {
    name: 'Wisdom',
    text: 'Choose two: draw two cards; gain 3 life; legendary creatures have -4/-4; your creatures have +2/+1.',
  },

  // Actions
  trade: {
    name: 'Trade',
    text: 'Discard a card. If it was a currency card, draw two cards. Otherwise, gain a Silver.',
  },
  market: {
    name: 'Market',
    text: 'Look at the top four cards of a shop pile at or below your shop level. Put any of them on the bottom, then refresh your shop from that pile.',
  },
  well: { name: 'Well', text: 'Gain 2 life.' },
  recall: { name: 'Recall', text: 'Put a card from your discard pile into your hand.' },
  sacrifice: { name: 'Sacrifice', text: 'Deal 2 damage to your opponent. You lose 4 life.' },
  merchant: { name: 'Merchant', text: 'This turn, cards in your shop cost 1 less.' },
  spy: {
    name: 'Spy',
    text: "Look at your opponent's hand. You may choose a non-currency card from it. They discard it.",
  },
  reason: { name: 'Reason', text: 'Choose one: gain a Silver, or draw two cards.' },
  breakthrough: {
    name: 'Breakthrough',
    text: 'Choose a cost. This turn, your shop is that level. Exile this.',
  },
  raid: {
    name: 'Raid',
    text: 'Deal 2 damage to your opponent. You may discard a cavalry card from your hand. If you do, draw two cards.',
  },
  reform: { name: 'Reform', text: 'Exile a card from your hand. Draw three cards.' },
  upgrade: {
    name: 'Upgrade',
    text: 'Exile a non-currency card from your hand. Then take a card from your shop into your discard pile.',
  },
  chapel: { name: 'Chapel', text: 'Exile two or more cards from your hand. Gain a Gold.' },
  university: { name: 'University', text: 'Gain 2 life. Draw two cards.' },
  redeploy: {
    name: 'Redeploy',
    text: 'Put up to two non-legendary creatures from your discard pile into your hand.',
  },
  library: {
    name: 'Library',
    text: 'Look at the top card of your deck. You may discard it. Then draw three cards.',
  },
  alchemy: {
    name: 'Alchemy',
    text: 'Exile a card from your hand. Then gain 1 life for each card in your hand.',
  },
  artillery: { name: 'Artillery', text: 'Deal 5 damage to your opponent.' },
  'fires-of-industry': {
    name: 'Fires of industry',
    text: 'Draw until you have seven cards in hand. Discard any currency cards drawn this way.',
  },
  'free-trade': {
    name: 'Free trade',
    text: 'This turn, you can buy cards from shop discard piles at or below your shop level.',
  },
};
