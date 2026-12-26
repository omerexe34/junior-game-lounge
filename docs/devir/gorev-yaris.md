# Task "yaris": races that feel like races

The player's words on 26 December: "make the map, **the races** ... very, very good." Today a race is a lonely ride against a clock: seven lines (`tepedenLimana`, `gecitler`, `batiHatti` in the city, `dag_cam`, `dag_sarikiz`, `dag_kaz`, `dag_slalom` on the mountain) with gates, medal times and the ghost of the own best ride (`src/game/missions-modes.js` `raceRun`, `missions-ghost.js`, `markers.js`, `race-art.js`, `race-cloth.js`). Start arches, tapes and banners already look good. What is missing is people: somebody in front whom you want to catch, somebody behind whom you hear.

**Since 26 December the player pedals himself** (left stick forward). The start gate holds every bike until "GO" (`missions.pace(P) < 0.1`, every level), then whoever pushes first gets away first: rivals need a human reaction time.

Files: new `src/game/rivals*.js`, new tool `dev/rakip.mjs` (writes the recorded rides), `missions-modes.js`, `missions.js`, `missions-lines.js`, `markers.js`, `ui/hud.js`, `ui/kart.js`, `ui/menus.js` (lists), `shots.js`, `audio`. Other teams nearby: akis (`assist*.js`, `camera.js`), kumanda (`physics.js`, `tricks.js`, `ui/touch.js`, `ui/pads.js`), online (`src/game/other*.js`), insan (`world/life*.js`, spectators).

## Job rakip: riders beside you
1. **Five rivals with character.** Name (checked against `docs/devir/adlar.md`, no real person), own bike, colours, helmet and kit from the catalogue, a number, a way of riding (one jumps everything, one is clean and never brakes, one is wild and loses time in corners). The same faces come back in every race, so one gets to know them.
2. **They show the medals.** The medal rule stays the time. The best rival finishes just at the gold time of the chosen level of help, the second at silver, the third at bronze, two more behind so that everybody overtakes somebody at the first try. Place and medal always agree. That explains the medals without a number.
3. **Real rides, not sliding figures.** `dev/rakip.mjs` lets the master robot (`dev/harita/usta.mjs`, `dev/feel-olcum.mjs`) ride every line several times with different speeds, side positions, jumps taken or left out, small mistakes, and writes them small (position, angles, crouch, air, trick; about 10 per second, smooth interpolation; all together under 200 KB, loaded when a race starts). A test says when the lines have changed and the file is stale (as `teslim-yol` does); it is renewed with one command.
4. **Close fights.** The recorded ride is played a little faster or slower (at most 6 percent, hardly in the air) so that somebody is always in sight, but never in the last third and never unfairly: a perfect ride wins gold, a poor one never does.
5. **Nobody rides through anybody.** A rival leaves room to the side where the path is wide enough, and waits behind the player for a wide place where it is not. No collisions for the player, no invisible push.
6. **Drawing** comes from team online: `src/game/others.js`, `other-pose.js`, `other-tags.js`, `src/models/far-model.js` (branch `yap/online`, job "oteki"; if it is not in the main branch yet, merge `yap/online`). Do not write a second one. The wheels stand on the ground, on stairs too. Budget: at most 10 draws and 15 thousand triangles more on mid, three rivals on low, no hitch when they appear, at most 0.5 ms per frame.
7. **Start.** From the list, the map or the arch: six riders side by side behind the line, three lights and beeps, away. Pressing hop at the right moment gives a good start. Rolling start ("Go up" and Play): they roll beside you, nobody waits; the loop "down, up, down" must not become slower. The very first ride of a new player stays alone and quiet.
8. **While racing** the screen says only what matters: place ("2/6"), time, for a moment the gap at a gate. Names over riders nearby. You hear tyres and freehub of whoever is close, left or right.
9. **Result**: the list of six with bike and time, the own row marked, what is missing to the next place.
Setting "Rivals" on or off; the own ghost stays as a choice.
Proof: `tests/rakip.test.mjs` (files, places agree with medals on all levels, nobody inside anybody, playing time), robots at three levels ride all lines and get sensible places, pictures from the saddle at start, middle and finish in the city and on the mountain, cost before and after.

## Job gosteri: the show around it, and cups
1. **Before**: a short flight along the line with the names of the two or three best places (2 to 3 seconds, a tap skips it, only the first time per line and in cups).
2. **On the way**: gate sound and gap against the rival in front (green, red), spectators, cowbells and flags at the three best places of the line, the music builds up towards the finish.
3. **Finish**: arch with checkered floor, slow motion for a photo finish under 0.3 seconds, the rider rolls out between barriers, the others come in one after the other. Podium of painted wood for the first three with the real riders and bikes, short, skippable.
4. **Cups**: City Cup, Mountain Cup, Night Cup, Grand Cup with three to five lines each, points 10 8 6 5 4 3, table between the runs, a cup for the shelf in the garage and money at the end (`missions-econ.js` keeps the economy). Resumable after a pause or a crash of the app (`keep()`, `load()`).
5. A line reversed in light and weather (evening, night) is a new race without a new map.
6. The page of the races in the menu: photo, length, drop, own medal and place, best rival, one yellow button.
Proof: tests for cups and saves, film strip of a complete race from the first second to the podium.
