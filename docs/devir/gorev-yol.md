# Task "yol": the bike trails on the mountain, and the map

The player's words on 26 December: "The game is good, but make **the map**, the races, **the bike path** ... very, very good." The city below has its own teams; this task is the mountain: Pine Flow (`dag_cam`), Blackroot DH (`dag_sarikiz`), Wild Goose (`dag_kaz`), Quarry Slalom (`dag_slalom`), the quarry park, and later the longest stair and the cable car, and the map screen.

How it looks today from the saddle (pictures `$S/yap/ana/bakis/dag_*-yol.jpg`): forest, sea and light are good. The trail itself cannot be read. The same brown lies everywhere, often as wide as the whole slope; there is no polished line, no edge, no wall in the bends, no crisp lip; one sees the way only by the yellow cloths. The rock is one lump with a hard seam in the middle. The roots are brown sausages lying on the ground. Close to the wheel the ground is a blur.

Files: `src/world/mountain*.js`, the ground layers and textures of the mountain, `src/world/mountain-data.js` (transfers, races, zones), props of the trail; for the last job `src/ui/mapscreen.js`, `pafta.js`, `minimap.js`. Not: city (`town*.js`), camera and assist (akis), races as a game (yaris).

## Job pist: a trail one wants to ride
Take the great bike parks and World Cup downhill tracks as the measure (Whistler, Leogang, Val di Sole, Les Gets, Fort William) and look at them in your memory from the rider's eyes.
1. **The line reads at 12 m/s, 40 m ahead.** A groomed trail of 1.6 to 3 m: a lighter, polished, slightly damp looking middle with tyre tracks along the way, darker crumbly shoulders, then grass and needles that hang over the edge. The slope beside it is meadow, needles or rock, not the same brown. Colour and brightness of trail against ground differ enough for bright sun on a phone.
2. **Shaped by shovels.** Berms are high smooth walls of dark clay with a round top edge and tracks that show how others rode them, some held by logs or planks. Tables, doubles and hips have a crisp straight lip, cut sides, a clean landing with its own lighter strip. Rollers in rhythm. Everything that is drawn is also ridden: wheels touch what the eye sees.
3. **Each trail its own character**, recognised in one second:
   - Pine Flow: friendly, red-brown earth under tall pines, berm after berm, rollers, small tables, light spots through the crowns.
   - Blackroot DH: a World Cup track, course tape on both sides, root carpets that grow out of the ground from real trunks, rock gardens of many stones with a visible line through them, steep chutes, wooden drops, mats on trees, marshals.
   - Wild Goose: the jump line, big shaped earth, wooden kickers and bridges, log gap, barn roof, road gap, airbag green landings no, real landings yes.
   - Quarry Slalom: two lanes side by side like a dual slalom, gates left and right, pale quarry earth.
4. **Wood**: ladder bridges, drops, wall rides made of real planks with gaps, screws and posts, grip mesh on top. **Signs**: trail name with blue, red or black mark at the start, arrows, "slow", kilometre boards, small and few.
5. **Beside the trail**: stones, ferns, stumps, trunks close by (speed is felt by what passes near), dust in the sun, birds; free sight on the next bend.
6. Texture close to the wheel is sharp (small stones, needles, tyre knobs), costs no more memory than today's.
Every trail before and after from the saddle at eight places on one sheet each. Budgets hold at the worst place. Robots (`dev/mountain-ride.mjs`, `dev/feel-olcum.mjs ilk`) ride down as well as before.

## Job sekil: the shapes and the flow
Ride all four with the robots at three levels and look at speed over way: where does one have to brake, pedal, or land flat? Build the missing berms, move lips and landings so that speed carries from one thing to the next, add two or three wonderful places per trail (a hip into a berm, a step up onto a rock with a view of the city, a tunnel of trees, a wall ride along the quarry, a creek gap, a drop from a wooden tower) with their transfers in the data format. A beginner gets down everything without falling, an expert never touches the brake. Side lines (easy and brave) at three places per trail, both arrive. The end of each trail leads into the city and onto the first stairs without a stop: mountain to harbour in one breath. Check trees in flight paths, landings, guide arrows, race gates, medal times.

## Job bin: The Thousand Steps and the cable car
See points 1 and 2 of `docs/devir/gorev-dag.md`.

## Job harita: the map
1. The map screen (paper chart, `src/ui/mapscreen.js`) must be beautiful and useful at once: mountain and city as one printed trail map as they hang in bike parks: relief, forest, trails in blue, red and black with their names along the line, stairs as fine ladders, lifts, viewpoints, jumps as small numbered marks, own position with direction, friends of the room, the way already ridden today.
2. Tap a trail or stair line: photo, length, drop in metres and steps, own best time, medal, jumps in it, one yellow button "Ride" that puts you at the top.
3. Filters as drawn tabs (lines, jumps, races, friends), what is not done yet stands out softly.
4. Two fingers zoom smoothly on a cheap phone, names never overlap, 640x320 to 1000x450 and upright.
5. The small map while standing shows the next bends and jumps.
