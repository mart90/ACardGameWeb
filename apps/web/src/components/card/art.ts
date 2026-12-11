import adamSmith from '../../assets/art/adam-smith.webp';
import alchemy from '../../assets/art/alchemy.webp';
import alexander from '../../assets/art/alexander.webp';
import alms from '../../assets/art/alms.webp';
import archer from '../../assets/art/archer.webp';
import assassin from '../../assets/art/assassin.webp';
import attila from '../../assets/art/attila-the-hun.webp';
import barrage from '../../assets/art/barrage.webp';
import beethoven from '../../assets/art/beethoven.webp';
import blacksmith from '../../assets/art/blacksmith.webp';
import captain from '../../assets/art/captain.webp';
import castle from '../../assets/art/castle.webp';
import champion from '../../assets/art/champion.webp';
import charlemagne from '../../assets/art/charlemagne.webp';
import charm from '../../assets/art/charm.webp';
import cleopatra from '../../assets/art/cleopatra.webp';
import crossbowman from '../../assets/art/crossbowman.webp';
import crow from '../../assets/art/crow.webp';
import demolish from '../../assets/art/demolish.webp';
import devotion from '../../assets/art/devotion.webp';
import diamond from '../../assets/art/diamond.webp';
import dragon from '../../assets/art/dragon.webp';
import eagerRecruit from '../../assets/art/eager-recruit.webp';
import eagle from '../../assets/art/eagle.webp';
import einstein from '../../assets/art/einstein.webp';
import falcon from '../../assets/art/falcon.webp';
import flanking from '../../assets/art/flanking.webp';
import freeTrade from '../../assets/art/free-trade.webp';
import gandhi from '../../assets/art/gandhi.webp';
import gold from '../../assets/art/gold.webp';
import henryGeorgePortrait from '../../assets/art/henry-george-portrait.webp';
import henryGeorgeSpeech from '../../assets/art/henry-george-speech.webp';
import hero from '../../assets/art/hero.webp';
import horseArcher from '../../assets/art/horse-archer.webp';
import horseman from '../../assets/art/horseman.webp';
import imitate from '../../assets/art/imitate.webp';
import industry from '../../assets/art/industry.webp';
import inn from '../../assets/art/inn.webp';
import inspiration from '../../assets/art/inspiration.webp';
import joanOfArc from '../../assets/art/joan-of-arc.webp';
import juliusCaesar from '../../assets/art/julius-caesar.webp';
import knight from '../../assets/art/knight.webp';
import library from '../../assets/art/library.webp';
import machiavelli from '../../assets/art/machiavelli.webp';
import mangonel from '../../assets/art/mangonel.webp';
import market from '../../assets/art/market.webp';
import merchant from '../../assets/art/merchant.webp';
import monastery from '../../assets/art/monastery.webp';
import monk from '../../assets/art/monk.webp';
import napoleon from '../../assets/art/napoleon.webp';
import paladin from '../../assets/art/paladin.webp';
import pegasus from '../../assets/art/pegasus.webp';
import pikeman from '../../assets/art/pikeman.webp';
import plunder from '../../assets/art/plunder.webp';
import rage from '../../assets/art/rage.webp';
import raid from '../../assets/art/raid.webp';
import reason from '../../assets/art/reason.webp';
import reform from '../../assets/art/reform.webp';
import replenish from '../../assets/art/replenish.webp';
import revival from '../../assets/art/revival.webp';
import rout from '../../assets/art/rout.webp';
import sacrifice from '../../assets/art/sacrifice.webp';
import scout from '../../assets/art/scout.webp';
import shakespeare from '../../assets/art/shakespeare.webp';
import siegeEngineers from '../../assets/art/siege-engineers.webp';
import silver from '../../assets/art/silver.webp';
import snipe from '../../assets/art/snipe.webp';
import socrates from '../../assets/art/socrates.webp';
import springald from '../../assets/art/springald.webp';
import spy from '../../assets/art/spy.webp';
import squire from '../../assets/art/squire.webp';
import storm from '../../assets/art/storm.webp';
import storyteller from '../../assets/art/storyteller.webp';
import strategy from '../../assets/art/strategy.webp';
import subutai from '../../assets/art/subutai.webp';
import swarm from '../../assets/art/swarm.webp';
import swordsman from '../../assets/art/swordsman.webp';
import theAncient from '../../assets/art/the-ancient.webp';
import theMessage from '../../assets/art/the-message.webp';
import theMessiah from '../../assets/art/the-messiah.webp';
import thief from '../../assets/art/thief.webp';
import thomasAquinas from '../../assets/art/thomas-aquinas.webp';
import trade from '../../assets/art/trade.webp';
import trebuchet from '../../assets/art/trebuchet.webp';
import treeOfLife from '../../assets/art/tree-of-life.webp';
import university from '../../assets/art/university.webp';
import upgrade from '../../assets/art/upgrade.webp';
import valor from '../../assets/art/valor.webp';
import victoria from '../../assets/art/victoria.webp';
import vigilance from '../../assets/art/vigilance.webp';
import volley from '../../assets/art/volley.webp';
import wall from '../../assets/art/wall.webp';
import well from '../../assets/art/well.webp';
import wings from '../../assets/art/wings.webp';
import wisdom from '../../assets/art/wisdom.webp';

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
  // The coins were recoloured from ochre to silver grey (their outlines are untouched); the
  // unaltered version is in docs/art-alternatives. The source is a 750 px scan, upscaled 2×.
  silver: {
    src: silver,
    focus: '50% 45%',
    credit:
      'Judas receives the thirty pieces of silver, picture Bible (detail), Abbey of Saint-Bertin, Saint-Omer, c. 1190–1200. KB, National Library of the Netherlands, MS 76 F 5, fol. 18v. Coins recoloured. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056114478',
  },
  // Same picture Bible as Silver; the source is a 750 px scan, upscaled 2.5×.
  alms: {
    src: alms,
    focus: '50% 50%',
    credit:
      'St Nicholas secretly gives dowries to three poor girls, picture Bible (detail), Abbey of Saint-Bertin, Saint-Omer, c. 1190–1200. KB, National Library of the Netherlands, MS 76 F 5, fol. 37v. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056114546',
  },
  // Units. Gothic and Romanesque illumination from several manuscripts in a similar flat,
  // bright style, so a card can always come from whichever source has the right scene.
  thief: {
    src: thief,
    focus: '50% 50%',
    credit:
      'Thieves break into the church of St Edmund by night, Life and Miracles of St Edmund (detail), Bury St Edmunds, c. 1130. Morgan Library & Museum, MS M.736. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Alexis_Master_-_Thieves_Breaking_into_the_Burial_Church_of_St._Edmund_-_Google_Art_Project.jpg',
  },
  swordsman: {
    src: swordsman,
    focus: '50% 40%',
    credit:
      'Johann von Ringgenberg fencing with sword and buckler, Codex Manesse (detail), Zurich, c. 1305–1340. Heidelberg University Library, Cod. Pal. germ. 848, fol. 190v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Codex_Manesse_Johann_von_Ringgenberg.jpg',
  },
  squire: {
    src: squire,
    focus: '50% 40%',
    credit:
      "Wolfram von Eschenbach's squire holds his horse, Codex Manesse (detail), Zurich, c. 1305–1315. Heidelberg University Library, Cod. Pal. germ. 848, fol. 149v. Public domain",
    url: 'https://commons.wikimedia.org/wiki/File:Codex_Manesse_149v_Wolfram_von_Eschenbach.jpg',
  },
  scout: {
    src: scout,
    focus: '50% 40%',
    credit:
      'Der wilde Alexander on horseback, Codex Manesse (detail), Zurich, c. 1305–1340. Heidelberg University Library, Cod. Pal. germ. 848, fol. 412r. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Codex_Manesse_Der_wilde_Alexander_f412r.jpg',
  },
  // Jonathan shoots arrows as a sign to David (1 Samuel 20).
  archer: {
    src: archer,
    focus: '30% 35%',
    credit:
      'Jonathan with his bow and arrows, Maciejowski Bible (detail), Paris, c. 1250. Morgan Library & Museum, MS M.638, fol. 32r. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Maciejowski_Bible_-_Morgan_Library_%26_Museum_MS_M.638,_fol._32r.jpg',
  },
  // Saul arms the young David with his own helmet and mail before he faces Goliath (1 Samuel 17).
  'eager-recruit': {
    src: eagerRecruit,
    focus: '60% 40%',
    credit:
      'Saul arms David, Maciejowski Bible (detail), Paris, c. 1250. Morgan Library & Museum, MS M.638, fol. 28r. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Maciejowski_Bible_-_Morgan_Library_%26_Museum_MS_M.638,_fol._28r.jpg',
  },
  horseman: {
    src: horseman,
    focus: '50% 30%',
    credit:
      'Heinrich von Rugge on horseback, Codex Manesse (detail), Zurich, c. 1305–1315. Heidelberg University Library, Cod. Pal. germ. 848, fol. 122r. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Codex_Manesse_Heinrich_von_Rugge.jpg',
  },
  assassin: {
    src: assassin,
    focus: '50% 40%',
    credit:
      'Rechab and Baanah murder King Ishbosheth in his bed, Maciejowski Bible (detail), Paris, c. 1250. Morgan Library & Museum, MS M.638, fol. 38r. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Maciejowski_Bible_-_Morgan_Library_%26_Museum_MS_M.638,_fol._38r.jpg',
  },
  // The crow and the fox (Aesop): the crow holds the cheese the fox will flatter it out of.
  crow: {
    src: crow,
    focus: '30% 60%',
    credit:
      'The crow and the fox, Fleur de vertu (detail), Paris, c. 1530. Bibliothèque nationale de France, Français 1877, fol. 36v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Fleur_de_vertu_-_BNF_Fr1877_f36v_(_corbeau_et_renard).jpg',
  },
  eagle: {
    src: eagle,
    focus: '50% 50%',
    credit:
      'Eagles, one with a fish, Aberdeen Bestiary (detail), England, c. 1200. University of Aberdeen, MS 24. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:%D0%9E%D1%80%D0%BB%D1%8B._%D0%9C%D0%B8%D0%BD%D0%B8%D0%B0%D1%82%D1%8E%D1%80%D0%B0_%D0%B8%D0%B7_%D0%90%D0%B1%D0%B5%D1%80%D0%B4%D0%B8%D0%BD%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B5%D1%81%D1%82%D0%B8%D0%B0%D1%80%D0%B8%D1%8F.png',
  },
  // Actions.
  trade: {
    src: trade,
    focus: '50% 50%',
    credit:
      'A merchant ship at sea, Cantigas de Santa Maria (detail), Castile, c. 1280. Real Biblioteca de El Escorial, MS T-I-1, cantiga 36. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Nao_mercante,_Cantiga_XXXVI,_C%C3%B3dice_Rico,_siglo_XIII.png',
  },
  market: {
    src: market,
    focus: '50% 40%',
    credit:
      'Dietmar von Aist as a peddler, showing his wares to a lady, Codex Manesse (detail), Zurich, c. 1305–1340. Heidelberg University Library, Cod. Pal. germ. 848. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:D_v_aist.jpg',
  },
  merchant: {
    src: merchant,
    focus: '50% 50%',
    credit:
      'Merchants weighing and bargaining, Hrabanus Maurus, De universo (detail), Montecassino, 1023. Abbey of Montecassino, Cod. Casin. 132. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Merchants_using_scales_to_weigh_and_bargain,_from_the_manuscript_De_Universo_or_%22De_rerum_naturis%22,_Monte_Cassino_MS_Casin_132.jpg',
  },
  // A stand-in: a lover hoisted into a tower, read as infiltration. Still looking for a better spy.
  spy: {
    src: spy,
    focus: '50% 50%',
    credit:
      'Kristan von Hamle is hoisted up to a tower window in a basket, Codex Manesse (detail), Zurich, c. 1305–1340. Heidelberg University Library, Cod. Pal. germ. 848, fol. 71v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Codex_Manesse_071v_Kristan_von_Hamle.jpg',
  },
  well: {
    src: well,
    focus: '50% 45%',
    credit:
      'A woman drawing water from a well, Hrabanus Maurus, De universo (detail), Montecassino, 1023. Abbey of Montecassino, Cod. Casin. 132. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Woman_drawing_water_from_a_well,_from_the_manuscript_De_Universo_or_%22De_rerum_naturis%22,_Monte_Cassino_MS_Casin_132.jpg',
  },
  // Supports.
  blacksmith: {
    src: blacksmith,
    focus: '50% 40%',
    credit:
      'A smith at his anvil, page of Hartmann von Starkenberg, Codex Manesse (detail), Zurich, c. 1305–1340. Heidelberg University Library, Cod. Pal. germ. 848, fol. 256v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Codex_Manesse_256v_Hartmann_von_Starkenberg.jpg',
  },
  devotion: {
    src: devotion,
    focus: '50% 35%',
    credit:
      'A knight kneels before his lady, who hands him his helm, page of the Schenk von Limpurg, Codex Manesse (detail), Zurich, c. 1305–1340. Heidelberg University Library, Cod. Pal. germ. 848, fol. 82v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Meister_der_Manessischen_Liederhandschrift_001.jpg',
  },
  // The source is a 750 px scan of a small miniature, upscaled 3×.
  rout: {
    src: rout,
    focus: '50% 40%',
    credit:
      'Macedonians in flight (detail), c. 1290–1300. KB, National Library of the Netherlands, MS 78 D 47, f. 163v. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056117879',
  },
  rage: {
    src: rage,
    focus: '35% 30%',
    credit:
      'Samson slays the Philistines with the jawbone of an ass, Maciejowski Bible (detail), Paris, c. 1250. Morgan Library & Museum, MS M.638, fol. 14v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Maciejowski_Bible_-_Morgan_Library_%26_Museum_MS_M.638,_fol._14v.jpg',
  },
  sacrifice: {
    src: sacrifice,
    focus: '50% 50%',
    credit:
      'Abraham sacrifices Isaac, an angel restrains his sword (detail), 1465. KB, National Library of the Netherlands, MS 76 E 7, fol. 7v. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056113754',
  },
  // The source is a 750 px scan of a small miniature, upscaled 2×.
  revival: {
    src: revival,
    focus: '50% 40%',
    credit:
      'Christ raises Lazarus, Bible historiale of Jean de Vaudetar (detail), Paris, 1372. Museum Meermanno, The Hague, MS 10 B 23, fol. 518r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056125611',
  },
  // The source is a 750 px scan, upscaled 2×; the focus keeps the dove and the apostles.
  inspiration: {
    src: inspiration,
    focus: '50% 30%',
    credit:
      'Pentecost: the Holy Spirit descends upon the apostles (detail), c. 1180. KB, National Library of the Netherlands, MS 76 F 13, fol. 27r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056115270',
  },
  wall: {
    src: wall,
    focus: '50% 50%',
    credit:
      'Nehemiah rebuilds the city walls of Jerusalem under armed guard (detail), c. 1430. KB, National Library of the Netherlands, MS 78 D 38, vol. 2, fol. 11r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056117363',
  },
  // The source is a 750 px scan, upscaled 2×.
  demolish: {
    src: demolish,
    focus: '50% 50%',
    credit:
      'The destruction of Jerusalem by Nebuzaradan (detail), c. 1430. KB, National Library of the Netherlands, MS 78 D 38, vol. 1, fol. 234r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056117290',
  },
  // A university lecture: a master at his lectern, students with their books.
  reason: {
    src: reason,
    focus: '40% 50%',
    credit:
      'Henry of Germany lecturing to students at Bologna, Laurentius de Voltolina, Liber ethicorum (detail), Bologna, second half of the 14th century. Kupferstichkabinett, Berlin, Min. 1233. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Laurentius_de_Voltolina_001.jpg',
  },
  raid: {
    src: raid,
    focus: '50% 50%',
    credit:
      'The men of Ghent pillage Grammont, Jean Froissart, Chroniques (detail), Bruges, third quarter of the 15th century. Bibliothèque nationale de France, MS fr. 2644, fol. 135. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Sack_of_the_town.jpg',
  },
  // Travellers at table: the supper at Emmaus took place at an inn. The source is a 750 px
  // scan, upscaled 2×.
  inn: {
    src: inn,
    focus: '50% 45%',
    credit:
      'Supper at Emmaus (detail), 1530. KB, National Library of the Netherlands, MS 133 E 2, fol. 36r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056121019',
  },
  // Old worship swept away for the new. The source is a 750 px scan, upscaled 2×.
  reform: {
    src: reform,
    focus: '50% 40%',
    credit:
      'St. Augustine teaching the Romans; destruction of the pagan idols, La Cité de Dieu (detail), c. 1475–1480. Museum Meermanno, The Hague, MS 10 A 11, fol. 90r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056123987',
  },
  // Roland on foot, his army behind him. The source is a 750 px scan, upscaled 2×.
  hero: {
    src: hero,
    focus: '50% 50%',
    credit:
      'The battle of Roncevaux: Roland and his men chase the Saracens, Jacob van Maerlant, Spieghel Historiael (detail), Flanders, c. 1325–1335. KB, National Library of the Netherlands, MS KA 20, fol. 215r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056123619',
  },
  // A file of foot soldiers. The source is a 750 px scan, upscaled 2×.
  captain: {
    src: captain,
    focus: '50% 40%',
    credit:
      'Soldiers (detail), Southern Netherlands, c. 1350. KB, National Library of the Netherlands, MS KA 16, fol. 40r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056123140',
  },
  // The source is a 1036 px page, upscaled 2×.
  'horse-archer': {
    src: horseArcher,
    focus: '50% 50%',
    credit:
      'A mounted archer at the gallop, Turkish miniature (detail), 15th century. Topkapı Palace Museum, Istanbul. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Horse_Archer_Miniature_with_Ottoman_Turkish_Poetry.webp',
  },
  // One soldier rather than a pike block, to match the other units.
  pikeman: {
    src: pikeman,
    focus: '50% 20%',
    credit:
      'A Landsknecht with his pike on his shoulder, hand-coloured woodcut printed by Hans Weigel (detail), Nuremberg, c. 1550–1555, after the circle of Virgil Solis. Schloss Friedenstein, Gotha, inv. 49,52. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Der_Landsknecht_mit_geschultertem_Spie%C3%9F,_Inventarnummer_49,52.jpg',
  },
  // From a bas-de-page: a long strip, so plain parchment is added above and below to fit the
  // frame. The source is a 1620 px page, upscaled 3×.
  springald: {
    src: springald,
    focus: '50% 50%',
    credit:
      'A soldier loading a springald, Romance of Alexander (detail of the lower margin), Tournai, 1338–1344, workshop of Jehan de Grise. Bodleian Library, Oxford, MS Bodl. 264, fol. 201r. Public domain',
    url: "https://commons.wikimedia.org/wiki/File:Roman_d'Alexandre_fol.201r.JPG",
  },
  // Jacob passes himself off as his brother. The source is a 750 px scan, upscaled 2×.
  copy: {
    src: imitate,
    focus: '50% 50%',
    credit:
      "Isaac blesses Jacob, disguised in Esau's clothes, Jacob van Maerlant, Rijmbijbel (detail), 1332. Museum Meermanno, The Hague, MS 10 B 21, fol. 15r. Public domain",
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056125314',
  },
  // The crane: in the bestiaries, cranes keep watch through the night. The source is a 750 px
  // scan, upscaled 3×.
  vigilance: {
    src: vigilance,
    focus: '50% 50%',
    credit:
      'A crane under the night sky, bestiary (detail), c. 1450. Museum Meermanno, The Hague, MS 10 B 25, fol. 27v. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056125634',
  },
  // The source is a 1123 px detail, upscaled 2×.
  volley: {
    src: volley,
    focus: '40% 50%',
    credit:
      'Archery practice, Luttrell Psalter (detail), England, c. 1325–1340. British Library, Add MS 42130, fol. 147v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Longbowmen.jpg',
  },
  // Manna: what was gathered spoils overnight, and fresh manna falls every morning.
  replenish: {
    src: replenish,
    focus: '50% 45%',
    credit:
      'The gathering of manna, Hours of Catherine of Cleves (detail), Utrecht, c. 1440. Morgan Library & Museum, MS M.917/945, fol. 137v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Gathering_of_the_Manna_-_Hours_of_Catherine_of_Cleves_-_MS_M._917-945_137v_-_Morgan_Library_New_York,_around_1440.jpg',
  },
  // The source is the top half of a 966 px page, upscaled 2×.
  university: {
    src: university,
    focus: '50% 40%',
    credit:
      'A meeting of doctors at the University of Paris, Étienne Colaud, Chants royaux (detail), Paris, c. 1520–1530. Bibliothèque nationale de France, MS fr. 1537. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Meeting_of_doctors_at_the_university_of_Paris.jpg',
  },
  // The source is a 647 px scan, upscaled 3×.
  upgrade: {
    src: upgrade,
    focus: '55% 50%',
    credit:
      "The dubbing of knights, Martial d'Auvergne, Vigiles de Charles VII (detail), Paris, c. 1484. Bibliothèque nationale de France, MS fr. 5054, fol. 215. Public domain",
    url: 'https://commons.wikimedia.org/wiki/File:Vigiles_de_Charles_VII,_fol._215,_Adoubement_des_chevaliers.jpg',
  },
  // The King of Aragon's arms on surcoat and caparison; nothing in the picture says "king".
  knight: {
    src: knight,
    focus: '50% 40%',
    credit:
      "The King of Aragon armed and mounted, Armorial équestre de la Toison d'or (detail), Flanders, c. 1435–1445. Bibliothèque de l'Arsenal, Paris, MS 4790. Public domain",
    url: "https://commons.wikimedia.org/wiki/File:Roy_D'Aragon.jpg",
  },
  // Padded at the sides with matching parchment.
  falcon: {
    src: falcon,
    focus: '50% 40%',
    credit:
      'A sparrowhawk, Frederick II, De arte venandi cum avibus (detail), southern Italy, 1258–1266. Biblioteca Apostolica Vaticana, MS Pal. lat. 1071, fol. 25r. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:De_arte_venandi_cum_avibus,_025r,_Sperber.jpg',
  },
  // The left figure of a double page, padded at the sides with matching paper.
  crossbowman: {
    src: crossbowman,
    focus: '50% 30%',
    credit:
      'A Basque peasant with his crossbow, Christoph Weiditz, Trachtenbuch (detail), c. 1530–1540. Germanisches Nationalmuseum, Nuremberg, Hs. 22474, fol. 133. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Weiditz_Trachtenbuch_133-134.jpg',
  },
  // The source is a 695 px copy, upscaled 3×; the library's own scan isn't reachable.
  mangonel: {
    src: mangonel,
    focus: '50% 50%',
    credit:
      'A siege engine hauled by its crew, Madrid Skylitzes (detail), Sicily, 12th century. Biblioteca Nacional de España, Madrid, Vitr. 26-2. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Byzantine_Trebuchet_Skylintzes.jpg',
  },
  trebuchet: {
    src: trebuchet,
    focus: '50% 50%',
    credit:
      'A counterweight trebuchet, Hans Talhoffer, fight book illustrated by Michel Rotwyler (detail), 1459. Royal Danish Library, Copenhagen, Ms. Thott 290 2º, fol. 16v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Ms.Thott.290.2%C2%BA_016v.jpg',
  },
  // Cropped inside the miniature's frame.
  charm: {
    src: charm,
    focus: '50% 50%',
    credit:
      "Delilah cuts off Samson's hair (detail), c. 1430. KB, National Library of the Netherlands, MS 78 D 38, vol. 1, fol. 152v. Public domain",
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056117190',
  },
  // Cropped above the miniature's lower frame.
  snipe: {
    src: snipe,
    focus: '70% 50%',
    credit:
      'King Ahab is shot dead by a Syrian arrow, Jacob van Maerlant, Rijmbijbel (detail), 1332. Museum Meermanno, The Hague, MS 10 B 21, fol. 74r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056125270',
  },
  // The upper of two scenes on the page.
  strategy: {
    src: strategy,
    focus: '50% 50%',
    credit:
      'A king at chess with his advisers, Tractatus de ludo scacorum (detail), Bohemia, c. 1400. Biblioteca Nacional de España, Madrid. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Ludo_scacorum,_f.6r.jpeg',
  },
  // A wide strip, upscaled 3×; the card shows the hive end.
  swarm: {
    src: swarm,
    focus: '75% 50%',
    credit:
      'Bees swarm from their hive and attack a man, bestiary (detail), c. 1450. Museum Meermanno, The Hague, MS 10 B 25, fol. 37r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056125682',
  },
  wings: {
    src: wings,
    focus: '50% 35%',
    credit:
      'St. Michael conquering the dragon, Book of Hours (detail), c. 1440. Museum Meermanno, The Hague, MS 10 F 11, fol. 10r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056126881',
  },
  alchemy: {
    src: alchemy,
    focus: '50% 50%',
    credit:
      "An alchemist's workshop, Thomas Norton, The Ordinal of Alchemy (detail), England, c. 1477. British Library, Add MS 10302, fol. 37v. Public domain",
    url: 'https://commons.wikimedia.org/wiki/File:Preparation_of_experiments_-_The_Ordinal_of_Alchemy_(c.1477),_f.37v_-_BL_Add_MS_10302.jpg',
  },
  library: {
    src: library,
    focus: '50% 50%',
    credit:
      'Jean Miélot at his desk (detail), Southern Netherlands, second half of the 15th century. KBR, Royal Library of Belgium, Brussels, MS 9278, fol. 10r. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Jean_Mi%C3%A9lot,_Brussels.jpg',
  },
  // The looting end of a wide strip, cropped inside its frame.
  plunder: {
    src: plunder,
    focus: '60% 50%',
    credit:
      'The English army crosses the Seine and pillages Vitry, workshop of the Virgil Master, Grandes Chroniques de France (detail), Paris, after 1380. British Library, Royal MS 20 C VII, fol. 136v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Passage_de_la_Seine_par_armee_anglaise_et_pillage_Vitry_XIVe_siecle.jpg',
  },
  // Godfrey of Bouillon as one of the Nine Worthies; the white page is warmed to parchment.
  champion: {
    src: champion,
    focus: '50% 30%',
    credit:
      'Godfrey of Bouillon as one of the Nine Worthies, Livro do Armeiro-Mor (detail), João du Cros, Lisbon, 1509. Arquivo Nacional da Torre do Tombo, Lisbon, fol. 5. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:LDAM_(f._005)_Rei_Godofroy.jpg',
  },
  paladin: {
    src: paladin,
    focus: '50% 50%',
    credit:
      'St George on horseback fighting the dragon, book of hours (detail), Southern Netherlands, 1490–1500. KB, National Library of the Netherlands, The Hague, MS 76 F 14, fol. 118r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056115337',
  },
  // Cropped inside the frame; the focus keeps the cannon's muzzle flash in view.
  barrage: {
    src: barrage,
    focus: '22% 50%',
    credit:
      "The siege of Orléans, 1428, Martial d'Auvergne, Vigiles de Charles VII (detail), Paris, c. 1484. Bibliothèque nationale de France, MS fr. 5054. Public domain",
    url: 'https://commons.wikimedia.org/wiki/File:SiegeOfOrleans1429.jpg',
  },
  castle: {
    src: castle,
    focus: '55% 40%',
    credit:
      'The château de Saumur, Limbourg brothers, Très Riches Heures du Duc de Berry, September (detail), c. 1412–1416. Musée Condé, Chantilly, MS 65, fol. 9v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Les_Tr%C3%A8s_Riches_Heures_du_duc_de_Berry_septembre.jpg',
  },
  // King John hemmed in on both sides at Poitiers, cropped inside the frame.
  flanking: {
    src: flanking,
    focus: '50% 50%',
    credit:
      'Norman knights charge at the battle of Hastings, Bayeux Tapestry (detail of scene 51), England, c. 1070. Bayeux Museum. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Bayeux_Tapestry_scene51_Battle_of_Hastings_Norman_knights_and_archers.jpg',
  },
  // A goldsmith among his wares (the source is a 678 px scan, upscaled 2x).
  diamond: {
    src: diamond,
    focus: '50% 50%',
    credit:
      'Pankraz Storchel, goldsmith, Hausbuch der Landauerschen Zwölfbrüderstiftung, vol. 1 (detail), Nuremberg, c. 1530. Stadtbibliothek Nürnberg, Amb. 279.2°, fol. 20v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Landauer_I_020_v.jpg',
  },
  // Builders at work (the Tower of Babel), cropped inside the frame.
  industry: {
    src: industry,
    focus: '50% 5%',
    credit:
      'Builders at work on the Tower of Babel, Rudolf von Ems, Weltchronik (detail), Regensburg, c. 1400–1410. J. Paul Getty Museum, Los Angeles, Ms. 33, fol. 13. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:The_Construction_of_the_Tower_of_Babel_-_Google_Art_Project.jpg',
  },
  // Cropped inside the red frame. Unlike the rest, this photo is CC BY-SA, so the credit names
  // the photographer and the licence.
  'free-trade': {
    src: freeTrade,
    focus: '50% 60%',
    credit:
      'Ships unloading at Hamburg harbour, opening of the shipping law, Hamburger Stadtrecht (detail), Hamburg, 1497. Museum für Hamburgische Geschichte. Photo: Ajepbah, CC BY-SA 3.0',
    url: 'https://commons.wikimedia.org/wiki/File:Stadtrecht_P.Schiffrecht.MHG.ajb.jpg',
  },
  // Birds called down on a fallen army, cropped inside the frame.
  storm: {
    src: storm,
    focus: '50% 40%',
    credit:
      'An angel calls the birds of heaven, Dyson Perrins Apocalypse (detail), England, c. 1255–1260. J. Paul Getty Museum, Los Angeles, Ms. Ludwig III 1. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:An_Angel_Standing_in_the_Sun_and_Birds_Invited_to_the_Repast_-_Google_Art_Project.jpg',
  },
  dragon: {
    src: dragon,
    focus: '50% 30%',
    credit:
      'Dragon, ceiling panel of a festival float (detail), Katsushika Hokusai, 1844. Obuse, Nagano. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Hokusai_Dragon.jpg',
  },
  pegasus: {
    src: pegasus,
    focus: '0% 40%',
    credit:
      "Perseus on Pegasus rescues Andromeda, Christine de Pizan, L'Épître d'Othéa (detail), c. 1450–1475. KB, National Library of the Netherlands, The Hague, MS 74 G 27, fol. 9v. Public domain",
    url: 'http://resolver.kb.nl/resolve?urn=BYVANCKB:mimi_74g27:009v_min',
  },
  storyteller: {
    src: storyteller,
    focus: '50% 0%',
    credit:
      'Geoffrey Chaucer as a Canterbury pilgrim, Ellesmere Chaucer (detail), England, c. 1400–1405. Huntington Library, San Marino, MS EL 26 C 9, fol. 153v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Folio_153v_of_the_Ellesmere_Chaucer_with_an_illustration_of_Chaucer.jpg',
  },
  // Alexander's speaking trees; the kneeling figures are cropped out, and the arch corner at the top right is filled with the mirrored branches of the left side.
  'tree-of-life': {
    src: treeOfLife,
    focus: '50% 50%',
    credit:
      'The Trees of the Sun and the Moon with the phoenix, Talbot Shrewsbury Book (detail), Rouen, 1444–1445. British Library, Royal MS 15 E VI, fol. 18v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Trees_of_Sun_and_Moon_and_Dry_Tree_Rouen_1444.jpg',
  },
  'siege-engineers': {
    src: siegeEngineers,
    focus: '55% 50%',
    credit:
      "A crew works a trebuchet at the siege of Antioch, William of Tyre, Histoire d'Outremer (detail), France, 13th century. Bibliothèque municipale de Lyon, MS 828, fol. 33. Public domain",
    url: 'https://commons.wikimedia.org/wiki/File:Siege_of_Antioch,_France,_Lyon,_Municipal_Library,_Ms_828_f._033.jpg',
  },
  'the-message': {
    src: theMessage,
    focus: '50% 30%',
    credit:
      'An angel brings a scroll to the sleeping prophet Micah, Marquette Bible (detail), northeastern France, c. 1270. J. Paul Getty Museum, Los Angeles, Ms. Ludwig I 8. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Initial_U_-_An_Angel_before_Micah_-_Google_Art_Project.jpg',
  },
  monk: {
    src: monk,
    focus: '50% 50%',
    credit:
      'The monk Eadwine writing, Eadwine Psalter (detail), Canterbury, c. 1150. Trinity College, Cambridge, MS R.17.1, fol. 283v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Unknown-artist-eadwine-the-scribe-at-work-eadwine-psalter-christ-church-canterbury-england-uk-circa-1160-70.jpg',
  },
  monastery: {
    src: monastery,
    focus: '50% 50%',
    credit:
      'Benedictine monks singing before an altar, Master of the Cypresses, initial T from a choir book of San Isidoro del Campo (detail), Seville, 1430s. National Gallery of Art, Washington, Rosenwald Collection, 1964.8.1219. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Master_of_the_Cypresses,_Initial_T_with_a_group_of_Benedictine_monks_singing_before_an_altar_from_which_issues_water,_1430s,_NGA_48371.jpg',
  },
  // A digitally restored copy; its caption strip at the bottom is cropped off.
  valor: {
    src: valor,
    focus: '50% 45%',
    credit:
      'Hartmann von Aue rides out under his banner, Codex Manesse (detail), Zurich, c. 1305–1315. Heidelberg University Library, Cod. Pal. germ. 848, fol. 184v. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Codex_Manesse_Hartmann_von_Aue.jpg',
  },
  wisdom: {
    src: wisdom,
    focus: '50% 50%',
    credit:
      "Prudence, Wisdom and Knowledge at a tower, Christine de Pizan, L'Épître d'Othéa (detail), c. 1450–1475. KB, National Library of the Netherlands, The Hague, MS 74 G 27, fol. 4v. Public domain",
    url: 'http://resolver.kb.nl/resolve?urn=BYVANCKB:mimi_74g27:004v_min',
  },
  // Moses teaching the people; nothing in the crop marks him as Moses.
  'the-messiah': {
    src: theMessiah,
    focus: '50% 50%',
    credit:
      'A teacher instructs his followers (Moses teaching the people), Bible historiale of Jean de Vaudetar (detail), Paris, 1372. Museum Meermanno, The Hague, MS 10 B 23, fol. 97r. Public domain',
    url: 'https://www.europeana.eu/item/9200122/BibliographicResource_1000056125327',
  },
  // Leaders.
  socrates: {
    src: socrates,
    focus: '50% 15%',
    credit:
      'Socrates, Roman wall painting from the Terrace Houses, Ephesus, 1st century AD. Ephesus Museum, Selçuk. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Socrates_Efes_Museum.JPG',
  },
  cleopatra: {
    src: cleopatra,
    focus: '50% 20%',
    credit:
      'Cleopatra, Boccaccio, De mulieribus claris (detail), miniature by Robinet Testard, Cognac, c. 1488–1496. Bibliothèque nationale de France, Français 599, f. 74r. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:De_mulieribus_claris_(BnF_Fran%C3%A7ais_599)_f74r_-_Cleopatra.jpg',
  },
  'julius-caesar': {
    src: juliusCaesar,
    focus: '30% 30%',
    credit:
      'Alexandre Cingria, Caesar arrives in Geneva (detail), mosaic, Geneva, 20th century. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Caesar_arrives_in_Geneva.jpg',
  },
  alexander: {
    src: alexander,
    focus: '50% 35%',
    credit:
      'Alexander the Great, the Alexander Mosaic (detail), House of the Faun, Pompeii, c. 100 BC. Museo Archeologico Nazionale, Naples. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Alexander_Mosaic_detail_of_Alexander_the_Great.jpg',
  },
  'attila-the-hun': {
    src: attila,
    focus: '50% 30%',
    credit:
      'King Attila enthroned, Illuminated Chronicle (Chronicon Pictum, detail), Buda, c. 1360. National Széchényi Library, Budapest, Cod. Lat. 404, p. 10. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:K%C3%A9pes_kr%C3%B3nika_-_10.oldal_-_Attila_kir%C3%A1ly_a_tr%C3%B3nuson.jpg',
  },
  charlemagne: {
    src: charlemagne,
    focus: '50% 30%',
    credit:
      'Pope Leo III crowns Charlemagne, Chroniques de France ou de Saint-Denis (detail), France, second quarter of the 14th century. British Library, Royal MS 16 G VI. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Karel_Leo.jpg',
  },
  'joan-of-arc': {
    src: joanOfArc,
    focus: '50% 35%',
    credit:
      'Joan of Arc, Martin le Franc, Le Champion des Dames (detail), Arras, 1451. Bibliothèque nationale de France, MS fr. 12476. Public domain',
    url: "https://commons.wikimedia.org/wiki/File:Jeanne_d'Arc_-_Martin_le_Franc_-_le_champion_des_dames.jpg",
  },
  // A fresco: the closest in style to the manuscripts among the images of him (the source is a
  // 1192 px photo, upscaled 2x).
  'thomas-aquinas': {
    src: thomasAquinas,
    focus: '50% 30%',
    credit:
      'Saint Thomas Aquinas enthroned, Andrea di Bonaiuto, Triumph of St Thomas Aquinas (fresco, detail), 1366–67. Spanish Chapel, Santa Maria Novella, Florence. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Andrea_di_Bonaiuto._Santa_Maria_Novella_1366-7_fresco_0001.jpg',
  },
  // The only likeness made from life is Tassie's medallion; this engraving after it is tinted to
  // two tones (ink on parchment), with blank margin added on the right so the whole head fits.
  'adam-smith': {
    src: adamSmith,
    focus: '50% 40%',
    credit:
      'Adam Smith, engraving after the 1787 medallion by James Tassie (detail), tinted to two tones. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:AdamSmith.jpg',
  },
  // An engraving after Santi di Tito's portrait, tinted to two tones (ink on parchment).
  machiavelli: {
    src: machiavelli,
    focus: '50% 0%',
    credit:
      'Niccolò Machiavelli, engraving by Galgano Cipriani after François-Xavier Fabre and Santi di Tito (detail), 1807, tinted to two tones. Rijksmuseum, Amsterdam, RP-P-OB-35.926. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Portret_van_Niccol%C3%B2_Machiavelli,_RP-P-OB-35.926.jpg',
  },
  // The Chandos portrait, possibly painted from life.
  shakespeare: {
    src: shakespeare,
    focus: '50% 35%',
    credit:
      'William Shakespeare, the Chandos portrait, attributed to John Taylor (detail), c. 1600–1610. National Portrait Gallery, London. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Shakespeare.jpg',
  },
  // No likeness of him survives: a Mongol horse archer, for his cavalry. The source is an 892 px
  // scan, upscaled 2×.
  subutai: {
    src: subutai,
    focus: '50% 40%',
    credit:
      'A Mongol horse archer, Timurid drawing by Muhammad ibn Mahmudshah al-Khayyam (detail), 15th century. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:IlkhanidHorseArcher.jpg',
  },
  // Engraving, tinted to two tones like the other modern leaders.
  napoleon: {
    src: napoleon,
    focus: '50% 40%',
    credit:
      'Bonaparte, First Consul, engraving published by Charles Furne, Paris, 19th century. Musée Carnavalet, Paris, G.40317. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Bonaparte_(Premier_Consul),_G.40317.jpg',
  },
  // Print, tinted to two tones like the other modern leaders.
  beethoven: {
    src: beethoven,
    focus: '50% 35%',
    credit:
      'Ludwig van Beethoven, print by Antoon Derkinderen, 1902. Rijksmuseum, Amsterdam, RP-P-1944-2790. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Portret_van_Ludwig_van_Beethoven,_RP-P-1944-2790.jpg',
  },
  // Etching, tinted to two tones like the other modern leaders.
  einstein: {
    src: einstein,
    focus: '50% 30%',
    credit:
      'Albert Einstein, etching by Ferdinand Schmutzer, 1921. Sigmund Freud Museum, Vienna. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Albert_Einstein,_Etching_by_Ferdinand_Schmutzer_1921.jpg',
  },
  // Photograph, tinted to two tones like the other modern leaders.
  gandhi: {
    src: gandhi,
    focus: '50% 30%',
    credit: 'Gandhi writing, photograph by Kanu Gandhi, August 1942. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Gandhi_writing_1942.jpg',
  },
  // Steel engraving of the young queen, tinted to two tones like the other modern leaders.
  victoria: {
    src: victoria,
    focus: '50% 40%',
    credit:
      'Victoria, Queen of England, steel engraving after Tavernier, in J. H. Wright, A History of All Nations, 1905. Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Victoria,_Queen_of_England._From_the_steel_engraving_by_Tavernier.jpg',
  },
  // The planet Sun as a cosmic power; cropped below its label so it names no particular god.
  'the-ancient': {
    src: theAncient,
    focus: '50% 40%',
    credit:
      'The Sun, De Sphaera (detail), Milan, c. 1470. Biblioteca Estense Universitaria, Modena, MS Lat. 209 (α.X.2.14). Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Sphaerae_coelestis_et_planetarum_descriptio-17-Sol.jpg',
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
