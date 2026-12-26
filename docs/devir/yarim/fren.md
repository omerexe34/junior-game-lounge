# Handover, team fren (brakes + discs), branch yap/fren, worktree w-fren
Start every command with `. /tmp/claude-0/s/152669943713/scratchpad/yap/fren/env.sh` (exports S, PYTHONPATH, cds into the worktree).

## Done / committed
- `tools/models/jf/freze.py` milling toolkit in mm, `jf/harf.json` letters (made by `tools/models/harf.py`), `parts/fren_ortak.py` shared brake pieces, `parts/fren_magma.py` Magma M7 Pro lever + caliper (looks good, round 3 done). `build.py` hashes files named in `LIBS`.
## M7 Pro is in the game (committed): `src/models/brake-kit.js` holds BRAKE table (pack, tint, look), old brakes via OLD map; builder appends pack-own materials; lite MATS 48.
Picture: `$S/sira.sh node tools/models/look.mjs out.png '{"wear":{"bike":"firtina","brakes":"br_magma"},"rider":false,"cams":[...]}' --cell 760x620` (cams used: [[0.72,0.50,0.32],[0.038,0.42,0.60],20] caliper like garage, [[0.75,1.28,0.75],[0.28,1.05,0.28],18] lever).
Open for M7: pack 65 KB (aim 45), hose kinks near fittings.
- META lever: pivot (4,0,41) mm, axis [0,1,0], pull ~.30, hose start (-85.8,.4,28.3) mm, dir [-1,0,0]. Caliper hose = (9,16.4,23.6)+(2.8,0,0)+unit(0,.82,.57)*16.5 mm (compute it in META: HOSE dict is empty when the part comes from the cache).
- OCCLUDERS: lever frame and caliper frame share the origin -> group them apart (body+blade+yazi+bar tube / cal+disc ring).
- JS plan: BRAKE in bike-kit.js keyed by brake model id -> {pack, name}; parts name.body/.blade/.yaziL/.yaziR/.cal; `new Builder([...F.mats, 'brakeB','bolt','brakeL','spider'])` (mats list comes from the frame pack; lite-model MATS limit = 40); paint.js needs brakeB/bolt/brakeL colours per brake; bike.js `dressing` shape key must hold brake model + rotor.
## Next, in this order
1 M7 in game, look at it, commit. 2 Shimada Saynt (fren_shimada.py). 3 Faith Tech 4 V4 (fren_faith.py). 4 new slot `rotor` (Discs, di_orj, di_*) with IceTek Freezer RT9, Magma Storma HC, Galfor Wave, Faith Floating. 5 the rest of the brief. 6 rows/prices/texts, tests, MODELLER.md, sheets.
Row ids: keep br_orj br_tel br_h2(Deora) br_h4(Saynt) br_cipher br_magma(M7 Pro) br_pro/br_pro_mor(Faith red/purple); new br_m5 br_m7r br_gustaf br_slk br_xd br_xdr br_db9 br_cipher_k br_maverick br_pro_{siyah,gumus,mavi,turuncu} br_trq br_haze.
## Tools
`python3 $S/yap/fren/bak.py out.png kind:module:part --lv 0 --v views --cols n --size WxH --look json` (k lever, c caliper, d disc); `$S/yap/fren/m7.sh` = with M7 colours; `say.py module part -m` triangle counts. Always `--lv 0`.
Targets L0/L1/L2/L3: caliper 4.5k/1.3k/330/110, lever body+blade 3.6k/1.4k/430/150, disc 4.5k/1.6k/550/150.
## Traps
`FREZE_H=1.4` env = quick draft mesh. p.opt={'scale':.5} keeps rings round. Print on the right lever needs its own mirrored part (yaziR). Real maker names never in the repo.

## Otomatik ek (03:29 UTC): son sözler ve son commitler
- d308d5b Yarım: fren, oturum sınırında elde kalan iş
- 349d06a Magma M7 Pro: yeni kol ve kaliper oyunda (tek parça gövde, neon halkalar, dört balata, tek parmaklık ağız)
- 1d35276 Yarım: Magma M7 Pro paketi pişti (ölçüler ve köşe gölgesiyle), oyuna bağlanıyor
- 09e5617 Yarım: frenler baştan, freze takımı ve Magma M7 Pro'nun kolu ile kaliperi
- 31fd7a9 Merge branch 'claude/happy-cori-yyjnyj' into yap/catal
- 7a182be Merge branch 'yap/bisiklet' into yap/catal
- 64b5fb2 Birleştirme: ev (iki sıra evler, yeni rampalarla birlikte)
- 59e3fee Birleştirme: bisiklet
Önceki ajanın bütün kaydı: /root/.claude/projects/-home-user-junior-game-lounge/9872b039-cd76-58c7-bf43-4df147afda86/subagents/workflows/wf_0a50bf81-30b/agent-af5102a2a68a4768f.jsonl
> I'll start by reading the required documents in order and checking the state of the worktree.

> Now the player's photos and the rejected pictures.

> Now the code I will own and the patterns from team parca.

> Environment is merged and ready. Let me see whether reference material can be reached (generic product searches only, nothing about the project).

> Images are blocked by the network settings, so I rely on written descriptions plus what I know of these parts. A few generic searches for construction details.

> The descriptions confirm the main facts. I know these parts well enough from handling them. Baseline first: I render the old brakes with the same camera I'll use for the new ones.

> The variable expanded before it was set. I'll use an env file.

> I'll pick up at the current worktree state and commit the uncommitted toolkit first.

> The queue note says I may be cut off within minutes, so I'll commit the toolkit and write the handover note first.

> Committed. Next I need the meta and occluder conventions so I can bake the M7 pack.

> Now I'll give the M7 module its meta and occluders, write the shared helpers for them, and bake the pack.

> Now the JS side: a new `brake-kit.js` table, with the builder, bike assembly and paint reading from it.

> The M7 is in the game and looks right. I'll commit it now and then fix what I can see: hose kinks near both fittings, and pack weight.

> The phone material can't be drawn by this tool, so I'll check mid level in the real game page later. The hose kinks and a broken letter on the caliper print are visible, so I'll fix those first.

