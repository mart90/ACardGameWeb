import { getCardDef } from '@acg/engine';
import { CARD_TEXT, type CardText } from './cards';

export { CARD_TEXT, type CardText } from './cards';
export { describeEvent, type LogContext } from './log';
export { optionLabel, PROMPTS, promptText } from './prompts';
export { cardsReference, describeCard, findCards } from './reference';
export { RULES_TEXT } from './rules';
export {
  GLOSSARY,
  glossaryFor,
  SUBTYPE_NAMES,
  SUPPORT_KIND_NAMES,
  tokenizeRules,
  TYPE_NAMES,
  typeLine,
  type GlossaryEntry,
} from './glossary';

/** Display text for a card id. Unknown ids fall back to the id, so nothing renders blank. */
export function cardText(id: string): CardText {
  return CARD_TEXT[id] ?? { name: id, text: '' };
}

/** Everything the UI needs to render a card's face. */
export function cardFace(id: string) {
  const def = getCardDef(id);
  return { def, ...cardText(id) };
}
