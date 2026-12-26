# Task "kirmizi": what is still red or rough

1. `tests/binis.test.mjs` (3 red): in a curve scene one bone moves 0.18 m in a frame; little compression on landing (0.77 -> 0.72); coasting while leaning left the outer foot does not go down. The scenes may stand at places that no longer fit the new city: first check the place, then the pose code (`src/models/rider-pose.js`, `src/game/avatar.js`).
2. `tests/life.test.mjs` "güvercinler": a pigeon perch in the air or in the ground.
3. `tests/dil.test.mjs` (2 red): `src/core/flow.js` sentences are still Turkish: English source in `t()`, Turkish in `tr.js`. `tests/ui-cizim.test.mjs` "sözler sade".
4. Everything Turkish that is left in the look of the game (search textures, signs, props, animals, sounds, names in `src/world/**`, `src/audio/**`, `tools/models/halk*.py`: headscarf, skullcap, salvar, simit tray; clothes of the town's people should be those of any seaside town: shirts, dresses, shorts, caps, sun hats, headphones, a skateboarder, a painter, a tourist with a camera).
5. Black box, frame pacer and "how smooth was it" (`src/core/tempo.js`, `flow.js`, `karakutu.js`): independent review. Read it as somebody who distrusts it, run `dev/tempo-oyun.mjs` and `tools/hitch.mjs --part dongu|kasaba|dag|ekran`, list every frame over 50 ms after the title and fix the cause.
6. Shader programs: 44 in the game, goal 30: find duplicates and useless variants.
