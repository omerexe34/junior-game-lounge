# Scalara, the city of stairs: art direction and the four teams that build it

The layout (terraces, stairs, lines, transfers) works and rides well. What it looks like does not: from the saddle you see grey-beige cobbles, low roofs and the sea; every street, every stair and every house is the same; from the sea the stairs are brown stripes that look like soil. The first ten seconds decide whether the player keeps the game. Your job is that they say "wow" at the top, on every stair and from the harbour looking up.

Look at the starting point first: `$S/foto/taban-hat.jpg` (line A from the saddle), `$S/foto/taban-1.jpg` and `$S/foto/taban/h1-deniz.png` (from the sea).

## Principles
1. **You ride INSIDE a city.** On every street, buildings stand on both sides of the mouth of the stairs and rise one to three storeys above the rider; between them the stairs drop away and the sea is a framed slice. Today every house stands below the street it could frame.
2. **Every district is a colour world** (table below). A player says "the blue stairs", "the piano stairs", "the lantern street" and a friend knows where that is.
3. **Stairs are the heroes.** They are the brightest and most designed surface in the picture; street paving is quiet. The edge of every step stays readable at 12 m/s; pattern sits on the risers and in broad bands on the treads, never as noise under the wheel.
4. **The postcard is the view from the sea** (`h1-deniz`, `11-liman-yukari`, title screen): densely stacked tall coloured houses, white and painted stairs running down between them, green in the gaps, the great picture on the Grand Stairs in the middle.
5. **Something passes overhead** every few seconds: laundry, bunting, lanterns, umbrellas, cables, an arch, a cable car.
6. **There is a race in town.** Scalara hosts an urban downhill: wooden kickers and landing ramps, start gate at Skygate, tape along the line, banners, people behind the tape, finish arch in the harbour. Colourful, hand-made, friendly.
7. **Not a cardboard town.** Irregular widths and heights, set-backs, old and new, worn plaster, stains under sills, ivy, a cat on a wall. Repetition is the enemy: no two neighbours alike, no evenly spaced props. But no clutter where wheels go.
8. **Global.** No Turkish thing, no flag of a real country, no religious building, no real brand. Signs are short English words or wordless.
9. **Fast.** The budgets of rule 8 in `ortak.md` hold. The city is already at the mid limit (about 270 thousand triangles in three views), so what you add must be paid for: cheaper far versions, hidden faces dropped, instanced props, vertex colours before textures. Buildings that hide what is behind them should help, find out how (nothing culls by occlusion today).

## Districts
| Terrace | District | Walls | Doors, shutters, awnings | Stairs | Overhead and signature |
|---|---|---|---|---|---|
| 10 | **Skygate** | lime white, a little warm | cobalt blue | white steps, cobalt nosing | start gate of the race, long wind streamers, viewpoint |
| 9, 8 | **Upper Town** | blues from powder to indigo; the wash runs down over the plinth and the first steps | ochre, terracotta pots | washed blue steps, lighter in the middle where people walk | flower pots on the walls, laundry |
| 7, 6 | **Lantern Hill** | saffron, coral, brick | teal, dark green | warm painted risers (saffron to crimson, a gradient per flight) | round lanterns on lines across street and stairs, they glow at night |
| 5 | **Boulevard** | tall pastel houses, the biggest wall paintings | many colours | long painted flights | cars, crossings, the cable car crosses here |
| 4, 3 | **Old Town** | honey stone, terracotta, some lime | olive, wine red | glazed patterned tiles on the risers, worn stone treads | arches over the stairs, ivy, vines on pergolas |
| 2 | **Clock Square** | rose, mint, cream | white, brass | the piano stairs: black and white, every step plays a note | bunting, clock tower, café tables |
| 1 | **Market** | mixed, faded, shop fronts | striped awnings | fruit colours in broad bands | a ceiling of open umbrellas over one street |
| 0 | **Harbour** | strong fishermen's colours, boat houses | white, navy | **The Grand Stairs: one huge picture over all 48 risers** (sun, waves, a leaping bike), readable from the sea | flags, finish arch, grandstand |

Line B (Zipper) is a pair of stairs side by side: give the two flights two colours that swap at every terrace, so that a jump from one to the other is also a jump from colour to colour. Line C: the flights after the big gaps get a clear "landing" colour. Cat Alley: narrow, potted, cats, every wall a different colour. Garden Steps: green on both sides, flowers in the risers.

## Teams, files, contracts
Everybody may read everything. You edit your own files; in somebody else's file only the few lines you need to connect your work, and you say so in your report.

### ev: houses (`town-houses.js`, `kit-house.js`, SPECIAL in `town-data.js`)
- Tall houses. A house stands against the wall of the terrace above; its storeys above that street are a second front that opens onto the UPPER street (door, shop, windows, balcony, awning on the north side: people live there). Terraces are 5.9 to 7.8 m high, a storey is 3 m, so 4 storeys rise 4 to 6 m above the upper street, 5 storeys 7 to 9 m. Mix: some stay low with a roof terrace level with the upper street (furniture, plants, laundry, rideable where it is today), many 4, some 5, a few slim towers of 6. Transfers, main lines, stair mouths and their approach stay open (`lanes`, `blocked`), the flight corridors of roof transfers too; from each street the next stairs of the line must still be visible as a framed gap.
- The camera follows 4 to 6 m behind the rider: check that it never ends up inside a house or behind a wall (`dev/kamera-olcum.mjs`), and that streets keep at least 8 m.
- District palettes for walls, doors, shutters, awnings (table above) instead of one mixture for the whole town, with worn paint, darker plinths, stains, a few unpainted stone houses, roof variety (tiled gable, hip, flat terrace with parapet and pots, a small tower room), bay windows, iron balconies with plants, outside stairs, house numbers. No satellite clutter in the foreground, no air conditioner on every wall.
- A house may leave a blank wall for a painting: `h.mural = { face: 'left'|'right'|'front'|'back', y0, y1 }`; export the list `murals()` (centre, normal, width, height of each blank wall in world space) for team resim. At least 14 of them, the best where riders look: beside and across the ends of streets and stairs.
- Far version of a house: a handful of quads with painted windows; the skyline must not pop.
- Rideable roofs and all transfers of `town-data.js` keep working: `tests/town.test.mjs`, `tests/town-ride.test.mjs`, `dev/harita/surus.mjs` for A, B, C, D.

### merdiven: stairs and paving (`town-masonry.js`, `pave()` in `town-dressing.js`, `textures.js`, `materials.js`, `town-terrain.js`, piano notes in `audio/stairs.js`)
- Every stair gets a dress from its district: material and colour of tread, nosing, riser, side walls, newels, landings. Risers can be painted plank by plank with vertex colours. New texture layers only where they pay off (glazed patterned tile for Old Town, fine light stone for treads; every layer costs about 1.3 MB on mid): `docs/MIMARI.md` "Zemin ve malzeme adları", `tests/terrain.test.mjs` (surfaces you ride on stay calm).
- From above you see treads, from below risers: design both. Going down, broad bands or a runner in the middle of the treads tell where the line is; from the sea the risers are the picture.
- Far version: stairs must stay stairs from 300 m (light nosing line, dark riser, average colour right), never a brown slope.
- The piano stairs on Clock Square: white and black keys over the full width, every step the front wheel hits plays its note (a scale that sounds good in any order, in the key of the music; `audio/stairs.js`, `game/stair-beat.js`), louder with speed, for walkers too.
- Paving per district (laid patterns, a runner that leads to the next stairs, worn edges, drain channel, patches), kerbs, so that streets stop looking like one endless cobble texture; still calm.
- The Grand Stairs (`c1`): give every riser of `c1` texture coordinates of the great picture: call `gradePicture(stepIndex, steps, x0, x1)` from `src/world/town-murals.js` if it exists (team resim writes it), otherwise paint a simple gradient; they connect it.
- Balustrades and side walls: low walls with coping, some iron rails, some planted strips.

### resim: wall paintings and the great picture (new `src/world/town-murals.js` and the texture behind it, `kit-signs.js` posters)
- One picture atlas for the whole city, painted by code at start (or in the baked world pack), 2048 x 1024 on mid, half on low, compact in memory; its own small material and one or two draw calls, compiled in prewarm (no new program while riding), lit and fogged like the rest of the world on both render paths (`lite-*.js` and the desktop path), at night by the lamps too. No extra texture read for the pixels of all other walls.
- 12 to 16 different paintings in one hand: flat shapes, bold colours, a little brush texture and weathering, clearly the work of the same street-art festival: a rider jumping over the sun, a huge cat asleep over two storeys, a wave that turns into stairs, an octopus holding wheels, a mountain with trails like a hand, birds, lemons, a lighthouse with a bicycle bell, hands, fish, plants, geometric tiles. Beautiful from 60 m and from 6 m. No words except a few very short ones ("RIDE", "UP"), no real logo, no portrait of a real person.
- **The Grand Stairs picture**, 32 m wide over 48 risers (texture row per riser): a rising sun, waves, a leaping rider, must read from the sea, from the harbour and from the title camera.
- Where: retaining walls of the terraces (long blank stone walls you see from below), house sides offered by team ev (`murals()`, until it exists use a list of wall positions of your own from `cliffs()`), the wall behind the bus stop, stair sides. Not on every wall: a painting is an event.
- Posters and stencils: race posters (wordless or "SCALARA DOWNHILL"), arrows, small stencilled cats and cogs near transfers.

### sus: life, plants, things overhead, the race (`town-decor.js`, `dress()` in `town-dressing.js`, `kit-props.js`, `kit-plants.js`, `kit-signs.js` race signs, `life*.js`)
- Overhead lines of each district (laundry, bunting, lanterns that glow at night, umbrellas, streamers): swaying is one shader uniform, cheap, at least 4.4 m above rideable ground, not in the camera's way (`ground.addShade` where cloth could swallow the camera).
- Plants: climbing plants on walls and arches, pots on steps and sills, trees in gaps between flights, palms in the harbour, planted strips beside stairs. More green, but no bush in front of a stair mouth, a landing or a flight path.
- The race: start gate at Skygate, finish arch in the harbour, painted wooden kickers and landing ramps (the existing kickers are drawn by `kit.kicker`: give them painted sides, supports, a coloured lip), tape on posts, hay bales or foam blocks at corners, flags, banners with invented sponsors from `adlar.md`, a small grandstand by the Grand Stairs, photographers. Spectators: 20 to 40 people standing in groups behind the tape along lines A to D, clapping and turning their heads (`life-walkers.js` `applaud`, `gaze`), inside the existing single skinned draw; the far ones cheap.
- The gold cog: the collectible still has the old ring model: make a golden chainring with teeth, spider arms and bolts, glinting, slowly turning.
- Street furniture that tells where you are: café tables, crates, fishing nets, bikes against walls, cats on warm walls. Remove what looks like clutter.
- `kit-mosque.js` and its use in `kit.js` go away.

## Proof of each team
Before and after sheets from the same cameras (line A to D, `gez.mjs` views, night once), draw and triangle table on mid and low before and after, tests near your files green, list of what you would still improve.
