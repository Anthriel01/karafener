export const levelStrings = {
  testYard: {
    name: 'Deneme Avlusu',
    hintSneak: 'Shift basılı tut ya da C: sessiz yürü.',
  },
  sokak: { name: 'Gümrük Sokağı', secret: 'Kırık mühür. Yük çoktan geçmiş.' },
  avlu: { name: 'Gümrük Avlusu', secret: 'Tartının altında ikinci bir kefil defteri.' },
  esik: { name: 'Yağhane Eşiği', secret: 'Boru sıcak. İçeride biri var.' },
  yaghane: { name: 'Yağhane', secret: 'Kazan dibinde bir bekçi yüzüğü.' },
} as const;
