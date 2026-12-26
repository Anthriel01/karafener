/** Upgrade cards: a name (docs/sozluk.md) and one plain line of effect. */
import type { Entry } from '../entry';

const NAME = 'Upgrade card name';
const TEXT = 'Upgrade card: one line of effect';

export default {
  'card.uzun-koz.name': ['Uzun Köz', NAME, 16],
  'card.uzun-koz.text': ['Ok ışığı 9 saniye sürer, geniş düşer.', TEXT, 44],
  'card.genis-hazne.name': ['Geniş Hazne', NAME, 16],
  'card.genis-hazne.text': ['Fener bir Köz fazla alır.', TEXT, 44],
  'card.kalin-cam.name': ['Kalın Cam', NAME, 16],
  'card.kalin-cam.text': ['Fener 3 yerine 4 Köz’de parlar.', TEXT, 44],
  'card.uzun-kol.name': ['Uzun Kol', NAME, 16],
  'card.uzun-kol.text': ['Yutma menzili 1 metre uzar.', TEXT, 44],
  'card.is-perdesi.name': ['İs Perdesi', NAME, 16],
  'card.is-perdesi.text': ['Gölge adımı ardında karanlık bırakır.', TEXT, 44],
  'card.sessiz-bicak.name': ['Sessiz Bıçak', NAME, 16],
  'card.sessiz-bicak.text': ['İnfaz sessiz olur, beden bulunmaz.', TEXT, 44],
  'card.son-nefes.name': ['Son Nefes', NAME, 16],
  'card.son-nefes.text': ['Lambası sönük bekçiyi infaz: 1 Köz.', TEXT, 44],
  'card.yankili-ok.name': ['Yankılı Ok', NAME, 16],
  'card.yankili-ok.text': ['Ok sesi yüzde 50 uzağa gider.', TEXT, 44],
  'card.cift-adim.name': ['Çift Adım', NAME, 16],
  'card.cift-adim.text': ['Gölge adımı 25 dayanıklılık harcar.', TEXT, 44],
  'card.sicak-el.name': ['Sıcak El', NAME, 16],
  'card.sicak-el.text': ['Dağlama hızlanır ve aydınlatmaz.', TEXT, 44],
  'card.karanlik-dis.name': ['Karanlık Diş', NAME, 16],
  'card.karanlik-dis.text': ['Karanlıktan hançer +%30, 5 saniyede bir.', TEXT, 44],
  'card.kuru-fitil.name': ['Kuru Fitil', NAME, 16],
  'card.kuru-fitil.text': ['Yuttuğun lamba 7 saniyede yanar.', TEXT, 44],
  'card.ince-taban.name': ['İnce Taban', NAME, 16],
  'card.ince-taban.text': ['Sessiz yürüyüş yüzde 20 hızlı.', TEXT, 44],
  'card.koz-soken.name': ['Köz Söken', NAME, 16],
  'card.koz-soken.text': ['Üçüncü hançer savuşturmayı kırar.', TEXT, 44],
} as const satisfies Record<string, Entry>;
