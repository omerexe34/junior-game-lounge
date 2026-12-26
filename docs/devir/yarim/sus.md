# Team sus: working notes (branch yap/sus, worktree w-sus)

!! MERGE yap/sus AGAIN: claude/happy-cori-yyjnyj (59e3fee..) has my start gate with BOTH tower collision boxes at x=0, an invisible
wall on the start line. Fixed in the commit "Başlangıç takının çarpışması kulelerin yerinde". The same commit teaches dev/town-stubkit.js
the race props (six tests of town.test.mjs were red because of that). Red in the base too, not mine: "dükkânın önünde..." (3 shops), "kapana kısılma yok" (10 cells @59,139).

DONE (committed): mosque and simit cart removed; gold cog = real chainring; painted kickers (`BOYA` in town-race.js);
cloth layer (`src/game/cloth.js`, `race-art.js` atlas, `race-cloth.js` one mesh for all race cloth); race props (`src/world/kit-race.js`:
seyirci0-7, fotografci, bariyer, balya, minder, cadir, sismeTak, kagitFener, asiliSemsiye + carves startGate, grandstand, podium);
race dressing (`race()` in `src/world/town-race.js`, called first in `decorate()` of town-decor.js, returns `bezler` + `seyirci`,
which go through town.js keep('veri-kasaba') -> LISTS in world/index.js -> createMarkers in game/missions.js).
Layout per stair corner is the table `DUZEN` (letters explained above it). 187 static spectators, 192 cloth pieces.

NOT DONE, in this order:
0. src/world/town-overhead.js is written and committed (03:12) but NOT YET SEEN in a picture: the first picture run (cek.sh with ust.json) ended with
   2 page errors and no pictures: find out why (SON=40 shows the messages), then look and correct.
1. (what the overhead was meant to be) laundry Upper Town, `kagitFener` lanterns on Lantern Hill
   (props exist, nothing places them; glow .85 must keep its own colour: kit-mesh.js line 47 phone, 50 desktop,
   `float kc = 1. - step(abs(vFx.z - .85), .02)`, amber mix `.88*kc`), bunting fan Clock Square, ceiling of `asiliSemsiye` over the
   Market street (z 128.5-135.5, x -14..14), streamers Skygate, flag lines harbour. >= 4.6 m above ground, above TRANSFERS flights, ground.addShade.
2. Skinned spectators near the player (new src/world/life-fans.js): list world.seyirci {x,y,z,yaw,c,s,i}; hide the static one with
   `kit.showFan(i, false)`; pool low 6 / mid 12 / high 16, without the 2900 triangle LOD; clap, gaze, applaud, pity. life.js, life-walkers.js.
3. Plants: ivy on walls and arches, pots on steps/sills/wall tops, trees between flights, palms; olive tree in the camera at the Boulevard.
4. Street furniture per district, cats on warm walls; thin out lamps/benches/palms that stand at even distances.
5. MIMARI.md (kit list, "Kasabanin yuzu ve susu", "Canlilar", markers.js line), tr.js, dev/town-stubkit.js, tests/town.test.mjs
   (race and overhead props keep the lanes free), then after pictures and tables, full suite, StructuredOutput report.

COMMANDS (always `cd .../w-sus` first; S=/tmp/claude-0/s/152669943713/scratchpad):
  node tools/build.mjs $S/yap/sus/x.html
  $S/yap/sus/arac/cek.sh $S/yap/sus/yaris.json $S/yap/sus/y3 $S/yap/sus/x.html    (views; also yaris2.json close-ups, gece.json with SAAT=21.6)
  node --import ./tools/node-assets.mjs $S/yap/sus/arac/yaris.mjs      (how many people/cloth per corner, 3 s)
  node --import ./tools/node-assets.mjs $S/yap/sus/arac/plan.mjs -34 44 128 180 12 $S/yap/sus/liman.ppm   (top view of collisions, convert to png)
  node --import ./tools/node-assets.mjs $S/yap/sus/arac/sayim.mjs mid   (triangles per prop type at 14 stations)
  $S/sira.sh env D=$S/yap/sus/son HAT=A ADIM=22 timeout 240 node tools/play.mjs dev/harita/hat-foto.mjs --size 844x390 --touch --q mid --dpr 1 --url $S/yap/sus/x.html
TRAPS: sira.sh overwrites the variables D, S, K, M, A: pass them behind it with `env`. The top of the frame at the spawn is only +13 degrees.
  'wood' with a light colour turns brown, use 'paint'. Red now because generated files wait for the coordinator: hazir yaya yollari (3 in town.test).
BEFORE pictures and tables: $S/yap/sus/once/ (hat-A..D.jpg, gez.jpg, gece.jpg, yuk-mid.txt, yuk-low.txt).

## Otomatik ek (03:26 UTC): son sözler ve son commitler
- 7360a08 Birleştirme: fren (Magma M7 Pro oyunda: yeni kol ve kaliper, neon halkalar)
- 3a1ea98 Birleştirme: parca (garaj tezgâhı: parça duvarı, boya kartları, dokununca seçilen parça)
- 51ecec1 Garaj tezgâhı: parça duvarı, boya kartları, dokununca seçilen parça, duyulan farkı gösteren çubuklar (ilk hâli)
- e7a33ec Birleştirme: catal (çatal atölyesi ve Rox 40'ın ilk gövdesi)
- 349d06a Magma M7 Pro: yeni kol ve kaliper oyunda (tek parça gövde, neon halkalar, dört balata, tek parmaklık ağız)
- d450d34 Başlangıç kaskı yeni kalıpta: Rox Swiftframe Junior; Kabuk yerine Rox Swiftframe Sand
- d1b1e2b Yarım: çatal atölyesi (jf/catal.py) ve Rox 40'ın ilk gövdesi
- 44534ec Birleştirme: akis (Yarım: yeni yere konan bisiklet hattını ilk karede bulur (acemi başarısı %97); zıpl)
Önceki ajanın bütün kaydı: /root/.claude/projects/-home-user-junior-game-lounge/9872b039-cd76-58c7-bf43-4df147afda86/subagents/workflows/wf_b65451cd-6e1/agent-aa44e21e4f3d090d6.jsonl
> Before placing anything I want a true top-down plan of the start and finish areas, drawn from the real collision data.

> The plan shows the start corridor and the harbour clearly. First I'll secure what exists: near tests, a build and a commit.

> The other teams have committed their big pieces (two rows of houses, painted stairs). I'll commit mine first, then merge theirs so that I place everything against the real new city.

> The conflict is in the mesh weaver between two other teams' work. That resolution belongs to them and the coordinator, so I'll back out of this merge and stay on the houses only.

> Houses now hug both sides of every stair, so lines can truly span from wall to wall. I need to see this new city from the rider's eyes before designing over it.

> The queue script now uses the variable `D` itself, so my picture folder was overwritten. I'll pass it past the queue, and check whether there is a bulletin for my team.

> 187 people placed along the lines, no page errors yet known. Time to look at it from the rider's eyes.

> A race now lives in the town. Harsh look: the start gate's header is cut off in the very first frame, its towers are muddy brown, and the crowds need a closer look. Full-size check of two.

> Merged cleanly. Now the notes for a successor, then a quick check that the merged world still builds and passes the near tests.

> The test caught a real defect: both towers' collision boxes sat in the middle of the gate, an invisible wall on the start line. Fixing that at once.

> The coordinator's branch already contains my race with that invisible wall, so the fix must be merged again. I'll put that at the top of the notes, then start on the overhead lines.

> The houses' flank walls stand right at both sides of most stairs, 6 m above the upper street: ideal for lines. I'll write the overhead module now, with a flight envelope check for every transfer.

> The merged base itself crashed at loading (a leftover between the stairs and murals teams). There are newer merges on the main branch; I'll take them and check whether that is cured.

> The crash's cause is gone in the newer merge. Build and look at the overhead lines.

