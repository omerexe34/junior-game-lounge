# Task "koruma": chest protection, knee pads, gloves, shoes, jerseys

Files: `tools/models/gear/koruma.py diz.py eldiven.py ayak.py forma.py`, `assets/models/koruma.bin diz.bin eldiven.bin ayak.bin forma.bin`, `src/models/gear/koruma.js diz.js eldiven.js ayak.js forma.js pantolon.js`, their rows in `src/data/catalog.js`. Read `docs/MODELLER.md` and `docs/devir/adlar.md`.

Same wish as for the helmets: like the real products of the big brands at first sight, with our names and marks.
1. **Rox Raceplate** (today the chest guard looks like a toy breastplate): a modern race chest guard: flexible frame, several floating plates with vents, thin edges, straps, back plate with spine, worn over the jersey; **Lett 3.5** (white hard shell with coloured inserts); the suit with shoulder and elbow guards; the thin vest under the jersey.
2. **Rox Launchpad** and **COP Joint** knee pads: hard cap with shin, soft sleeve with foam cells.
3. Gloves **Rox Warden**, **ODE Palm**: seams, knuckle print, cuff, palm; hands on the bar must look right from the chase camera and in the shop.
4. Shoes **Nine Ten Freeride**, **Ride Theory**: flat grippy sole with a dot pattern, toe cap, laces with a loop, ankle version for downhill.
5. Jersey and trousers: prints a brand would sell (big mark on the chest, number and name on the back, sleeve print), DH trousers with knee room; names in English from the same worlds (Rox, LT Design, 99%, Knott). No text that means something only in Turkish.
6. Catalogue: names, colour names, short descriptions (at most five words), Turkish in `tr.js`; ids stay. 
7. Proof: sheets front, back, side, in the game from 5 m, in the shop light; triangle budget; `tests/rider.test.mjs`, `giyinme`, `oturus` green. No shop cards (coordinator).
