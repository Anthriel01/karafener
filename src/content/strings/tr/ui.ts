/**
 * Interface text. The writing rule (DESIGN §11): if showing or sounding it is enough, do not write it.
 * No sentences about state, no jokes, no decoration, no exclamation marks, no em dashes.
 * Casing is written by hand (İ/ı); never use CSS text-transform.
 */
import type { Entry } from '../entry';

export default {
  'game.title': ['Karafener', 'Game name on the title screen. Do not translate.', 12],

  'menu.start': ['Başla', 'Title menu, first visit', 16],
  'menu.continue': ['Devam et', 'Title and pause menu', 16],
  'menu.newGame': ['Yeni oyun', 'Title menu', 16],
  'menu.confirmNewGame': ['Kayıt silinsin', 'Second press on "new game": the save is erased', 20],
  'menu.settings': ['Ayarlar', 'Title and pause menu', 16],
  'menu.credits': ['Emeği geçenler', 'Title, settings and ending menus', 18],
  'menu.back': ['Geri', 'Settings and credits menus', 12],
  'menu.restartRoom': ['Odayı baştan al', 'Pause menu: restart this room', 22],
  'menu.quit': ['Ana ekrana dön', 'Pause and ending menu: back to the title', 22],

  'controls.move.key': ['WASD', 'Key name in the controls list', 12],
  'controls.move': ['Yürü', 'Controls list', 24],
  'controls.sneak.key': ['Shift, C', 'Key names in the controls list', 12],
  'controls.sneak': ['Sessiz yürü', 'Controls list', 24],
  'controls.attack.key': ['Sol tık', 'Left mouse button', 16],
  'controls.attack': ['Hançer, infaz', 'Controls list: dagger, takedown', 24],
  'controls.shoot.key': ['Sağ tık, basılı', 'Right mouse button, held', 20],
  'controls.shoot': ['Köz oku', 'Controls list: Ember bolt', 24],
  'controls.absorb.key': ['Q, basılı', 'Q held', 16],
  'controls.absorb': ['Işığı yut', 'Controls list: swallow the light', 24],
  'controls.dash.key': ['Boşluk', 'Space bar', 12],
  'controls.dash': ['Gölge adımı', 'Controls list: shadow step', 24],
  'controls.mend.key': ['R, basılı', 'R held', 16],
  'controls.mend': ['Yaranı dağla', 'Controls list: Sear', 24],
  'controls.interact.key': ['E', 'Key name', 4],
  'controls.interact': ['Kullan', 'Controls list: interact', 24],
  'controls.cancel.key': ['X', 'Key name', 4],
  'controls.cancel': ['Vazgeç', 'Controls list: cancel a draw or a swallow', 24],
  'controls.pause.key': ['Esc', 'Key name', 6],
  'controls.pause': ['Duraklat', 'Controls list', 24],

  'settings.language': ['Dil', 'Settings row: language', 20],
  'settings.master': ['Ana ses', 'Settings row: master volume', 24],
  'settings.music': ['Müzik', 'Settings row: music volume', 24],
  'settings.sfx': ['Efektler', 'Settings row: effects volume', 24],
  'settings.screenShake': ['Ekran sarsıntısı', 'Settings row', 28],
  'settings.reduceFlashes': ['Parlamaları azalt', 'Settings row', 28],
  'settings.barks': ['Bekçi sözleri', 'Settings row: the few words watchmen say over their heads', 28],
  'settings.sneakMode': ['Shift ile sessiz yürüyüş', 'Settings row: what Shift does', 32],
  'settings.sneakHold': ['Basılı tut', 'Value of the Shift setting', 14],
  'settings.sneakToggle': ['Aç, kapa', 'Value of the Shift setting: toggle', 14],
  'settings.on': ['Açık', 'Setting value', 10],
  'settings.off': ['Kapalı', 'Setting value', 10],
  'settings.export': ['Kayıtları indir', 'Settings button: download local play records', 28],

  'death.title': ['Öldün', 'The only word of the death moment. Large and calm.', 12],

  'seal.silent': ['Sessiz', 'Stamp: no one was alarmed', 14],
  'seal.bloodless': ['Kansız', 'Stamp: no one was killed', 14],
  'seal.hidden': ['Gizli', 'Stamp: the secret was found', 14],

  'ending.time': ['Süre', 'Ending ledger row', 20],
  'ending.deaths': ['Ölüm', 'Ending ledger row', 20],
  'ending.lamps': ['Yuttuğun lamba', 'Ending ledger row: lamps swallowed', 20],
  'ending.takedowns': ['İnfaz', 'Ending ledger row: takedowns', 20],
  'ending.alarms': ['Görülme', 'Ending ledger row: times spotted', 20],
  'ending.level': ['Seviye', 'Ending ledger row', 20],

  'credits.music': ['Müzik', 'Credits section', 20],
  'credits.sound': ['Ses', 'Credits section', 20],
  'credits.models': ['Modeller ve dokular', 'Credits section: models and textures', 28],
  'credits.fonts': ['Yazı', 'Credits section: typefaces', 20],
  'credits.art': ['Resimler', 'Credits section: paintings', 20],
  'credits.artLine': ['Üretken görsel araçlarla hazırlandı.', 'Credits: the paintings', 60],
  'credits.shortened': ['kısaltıldı', 'Credits: a music track was shortened (CC-BY notice)', 20],
} as const satisfies Record<string, Entry>;
