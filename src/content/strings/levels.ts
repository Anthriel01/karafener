export const levelStrings = {
  testYard: {
    name: 'Deneme Avlusu',
    hintSneak: 'Shift basılı tut ya da C: sessiz yürü.',
  },
  sokak: { name: 'Gümrük Sokağı', secret: 'Kırık mühür. Yük çoktan geçmiş.' },
  avlu: { name: 'Gümrük Avlusu', secret: 'Aynı yük iki kere tartılmış.' },
  esik: { name: 'Yağhane Eşiği', secret: 'Boru sıcak. İçeride biri var.' },
  yaghane: { name: 'Yağhane', secret: 'İs içinde bir bekçi yüzüğü.' },
} as const;
