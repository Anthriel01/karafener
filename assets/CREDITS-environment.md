# Kandiye çevre seti

Kaynakların tamamı [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) kapsamındadır.

- [Kay Lousberg / KayKit](https://kaylousberg.com/) — Dungeon Remastered 1.0 taş işçiliği, zeminler, yük ve sancaklar. Halloween Bits 1.0 direk ve fenerler. Furniture Bits 1.0 kapı kilimi.
- [Kenney](https://kenney.nl/assets) — Fantasy Town Kit çatılar, pencereler, bacalar, boru hattına uyarlanan baca modülü, servi ve araba. Castle Kit kule, kubbeli çatı ve düz yüzey. Graveyard Kit balya ve mangal. Pirate Kit iskele, tekne ve yelkenli.
- [Quaternius](https://quaternius.com/) — Fantasy Props MegaKit Standard kazan, halat, çuval, parşömen ve kap. Medieval Village MegaKit Standard kiremitli çatı, sıvalı pencere, kapı sövesi ve sarmaşık.
- [Poly Haven, Cobblestone Floor 04](https://polyhaven.com/a/cobblestone_floor_04) — rıhtım zemininde kullanılan renksiz, sıkıştırılmış taş dokusu.

Yerel kaynak paketlerinden üretim için `npm exec vite-node tools/build-environment.ts`. Modellerin renk atlasları köşe renklerine aktarıldı, palet yeniden ayarlandı ve cam yüzeyler ayrı malzemeyle kullanılmak üzere ayrıldı.

## Tuzhane

Ayrı paketi üretmek için `npm exec -- vite-node tools/build-environment.ts --salt`. V0 paketini değiştirmez.

- [KayKit](https://kaylousberg.com/) Dungeon Remastered ve Halloween Bits set zeminleri, temeller ve boş askı. Medieval Hexagon Pack dağ ve tepe modelleri tuz yığınlarına uyarlandı.
- [Kenney](https://kenney.nl/assets) Fantasy Town Kit ahşap duvar, dikme ve su çarkı. Pirate Kit sundurma, iskele ve kürek.
- [Quaternius](https://quaternius.com/) Medieval Village MegaKit Standard kiriş, ahşap korkuluk, çatı ve sıvalı duvar. Fantasy Props MegaKit Standard kova ve zincir.
- [ambientCG PavingStones049](https://ambientcg.com/view?id=PavingStones049) pürüzlülük dokusu, tuz zemininin mat renk ayrıntısı için tonlandı.
