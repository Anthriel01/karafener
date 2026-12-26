/** Turkish card texts for `content/upgrades`; screens translate by card id. */
import cards from './tr/cards';

const card = <Id extends string>(id: Id) => ({
  name: cards[`card.${id}.name` as keyof typeof cards][0],
  text: cards[`card.${id}.text` as keyof typeof cards][0],
});

export const upgradeStrings = {
  uzunKoz: card('uzun-koz'),
  genisHazne: card('genis-hazne'),
  kalinCam: card('kalin-cam'),
  uzunKol: card('uzun-kol'),
  isPerdesi: card('is-perdesi'),
  sessizBicak: card('sessiz-bicak'),
  sonNefes: card('son-nefes'),
  yankiliOk: card('yankili-ok'),
  ciftAdim: card('cift-adim'),
  sicakEl: card('sicak-el'),
  karanlikDis: card('karanlik-dis'),
  kuruFitil: card('kuru-fitil'),
  inceTaban: card('ince-taban'),
  kozSoken: card('koz-soken'),
  agirPerde: card('agir-perde'),
  korElek: card('kor-elek'),
  ketenTaban: card('keten-taban'),
  ipUstasi: card('ip-ustasi'),
  kisNefesi: card('kis-nefesi'),
  yanki: card('yanki'),
  inceIs: card('ince-is'),
  golgeKini: card('golge-kini'),
} as const;
