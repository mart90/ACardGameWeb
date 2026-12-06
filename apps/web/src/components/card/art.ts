import gold from '../../assets/art/gold.webp';
import henryGeorgePortrait from '../../assets/art/henry-george-portrait.webp';
import henryGeorgeSpeech from '../../assets/art/henry-george-speech.webp';
import silver from '../../assets/art/silver.webp';

/**
 * Card art, by engine card id. Cards without an entry show their type's icon instead.
 * The art fills the card's art window, so each picture includes its own background. The current
 * direction is medieval manuscript illumination: stylised, flat colour, nothing photographic.
 * Every image records where it came from and under what terms.
 */
export interface CardArt {
  src: string;
  /**
   * The point to keep in view when the window crops the picture (CSS object-position): the art
   * window is taller on cards without rules text than on cards with it.
   */
  focus: string;
  /** Shown in the inspector. */
  credit: string;
  /** The source page. */
  url: string;
}

export const CARD_ART: Partial<Record<string, CardArt>> = {
  gold: {
    src: gold,
    focus: '50% 70%',
    credit:
      'Counting house, Cocharelli Treatise on the Vices (detail), Genoa, 14th century. British Library, Add MS 27695, f. 8. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Counting_house_scenes_-_Treatise_on_the_Vices_(late_14th_C),_f.8_-_BL_Add_MS_27695.jpg',
  },
  silver: {
    src: silver,
    focus: '60% 45%',
    credit:
      'Tax payment to a lord (detail), France, late 15th century. Bibliothèque nationale de France, Fr. 9608, f. 11v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Tax_payment_to_a_lord_-_BNF_Fr9608_f11v.jpg',
  },
  // Two candidates while choosing: the speech (in use) and the portrait. Both are tinted to two
  // tones (ink on parchment) from black-and-white originals.
  'henry-george': {
    src: henryGeorgeSpeech,
    focus: '62% 30%',
    credit: 'Walter Russell, Henry George speaking (1897), tinted to two tones. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Henry_George_1897_by_Walter_Russell.jpg',
  },
};

/** The other Henry George candidate (not in use): an engraved portrait, 1899. */
export const HENRY_GEORGE_PORTRAIT: CardArt = {
  src: henryGeorgePortrait,
  focus: '50% 30%',
  credit: 'Henry George, engraved portrait (1899), tinted to two tones. Public domain',
  url: 'https://commons.wikimedia.org/wiki/File:Henry_George_-_NNY_1899.jpg',
};
