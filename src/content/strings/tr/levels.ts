/** Room names. */
import type { Entry } from '../entry';

export default {
  'level.test-yard.name': ['Deneme Avlusu', 'Test room name (development only)', 24],
  'level.gumruk-sokak.name': ['Gümrük Sokağı', 'Room name', 24],
  'level.gumruk-avlu.name': ['Gümrük Avlusu', 'Room name', 24],
  'level.gumruk-esik.name': ['Yağhane Eşiği', 'Room name', 24],
  'level.yaghane.name': ['Yağhane', 'Room name: the boss room', 24],
  'level.tuz-rampa.name': ['Tuz Rampası', 'Room name', 24],
  'level.tuz-setler.name': ['Beyaz Setler', 'Room name', 24],
  'level.tuz-ambar.name': ['Tuz Ambarı', 'Room name', 24],
  'level.gumruk-vardiya.name': ['Gece Vardiyası', 'Room name', 24],
  'level.siginak.name': ['Sığınak', 'Room name', 24],
  'level.dokum-avlu.name': ['Çekiç Avlusu', 'Room name', 24],
  'level.dokum-oluk.name': ['Bakır Oluk', 'Room name', 24],
  'level.dokum-potahane.name': ['Potahane', 'Room name', 24],
  'level.canhane.name': ['Çanhane', 'Room name', 24],
  'level.saray-bahce.name': ['Servi Bahçesi', 'Room name', 24],
  'level.saray-atolye.name': ['Tasvir Atölyesi', 'Room name', 24],
  'level.perde-sahnesi.name': ['Perde Sahnesi', 'Room name', 24],
} as const satisfies Record<string, Entry>;
