# akis: handover note (26 Dec, 03:20 UTC)
Branch yap/akis, worktree w-akis. Brief: docs/devir/ortak.md, gorev-akis.md. All work is committed.
## Finished
- Layout: 63 town transfers (22 mountain): Overpass from the centre of every landing (over*), High Road on wooden decks (high*), Garden Steps (garden*), Cat Alley roof (cat5, cat5b), Clock hip (clock). Trap at (17,137) closed by COL[3]=16.
- Physics: stairs have one terminal speed (12-13 m/s), falling on steps gives no forward speed. Chains ridden without brakes: node --import ./tools/node-assets.mjs dev/harita/usta.mjs $PWD köprü|yüksek|bahçe|fermuar|kaskad
- Arrows and stair lines run beside a centre kicker (st.roll in town-plan.js, l.up in assist-lines.js); a transfer whose landing is off the arrow path does not pull (astray()).
- Novice success (dev/feel-olcum.mjs transfer --level kolay --n 8): 97 %, only dag_devgap 5/8.
- Camera awning jumps: Ground.inside() skips noSide solids, dodge never rises into cloth. feel-ride all green.
- Tests green here: feel-ride, feel-assist, town, town-ride, his, physics, ilk-oturum except the one below.
## Open, in this order
1. ilk-oturum "yazısız dersler" passive seed 3: hop lesson opens twice (rider leaves the kicker over its side before the auto hop). lessons.js.
2. Merge claude/happy-cori-yyjnyj, then its reds (missions-economy, feel-assist first deliveries, ui-cizim full stop in high10).
3. Item 2 of the brief: STAIR TO STAIR chain (nothing built yet). Rule: link = landing from a flight on a stair with another id than the last stair touched; alive while rolling, no crash, 7 s; own bus event for hud, shots, camera, slow beat (main.js line dt *= Math.min(finale.slow, lessons.slow), same in tests/feel-bots.mjs), purse, stat, card, milestone.
4. Camera items 5b (raise and tilt before a stair mouth) and 5c (narrow stairs): baseline dev/kamera-olcum.mjs merdiven: near cover 1.45 %, half hidden 3 %, jumps 1.1/min, largest 2.4 m.
5. Pictures of all new geometry (never looked at): atlayis-foto.mjs YER=high10,over9,garden5,cat5,clock..., hat-foto.mjs HAT=A,B,C,D.
6. Stairs at 5, 8, 11 m/s (item 6), tr.js strings, docs/MIMARI.md, yuk.mjs table, whole suite.
## Traps
- src/world/town-walks.js is regenerated locally and hidden with skip-worktree. Undo before the end: git update-index --no-skip-worktree. After layout changes: node --import ./tools/node-assets.mjs tools/yaya-yollari.mjs
- Scratch tools here: kisa.sh (red tests only), usta-like helpers bas.mjs, tut.mjs, kamera-iz.mjs, bez.mjs, ders3.mjs, yol.mjs, plan-dok.mjs + plan-ciz.py; taban/ is the unpacked base commit.

## Otomatik ek (03:26 UTC): son sözler ve son commitler
- 5f1c56c Zıplama dersi rampanın kenarından düşünce de bir kez açılır; yeni transferin sözü
- 7edbad5 Merge branch 'claude/happy-cori-yyjnyj' into yap/akis
- a0efe87 Yarım: yeni yere konan bisiklet hattını ilk karede bulur (acemi başarısı %97); zıplama dersi rampanın kenarında açılmaz
- 3766e4a Birleştirme: kask-c (Rox Swiftframe, dört renk; açık kaskların yeni paketi)
- 0976610 Rox Swiftframe: yeni kabuk, siperlik, dört renk; açık kaskların yeni paketi (kaskc)
- 2b1866d Birleştirme: fren
- f633c3f Birleştirme: resim (resimli yüz temiz kalır)
- 2d89a60 Teslimat kısa bir iniş: uzak kapı seçilmez, uzayan yolda ara kapı düşer; denge listesi yeni transferlere göre
Önceki ajanın bütün kaydı: /root/.claude/projects/-home-user-junior-game-lounge/9872b039-cd76-58c7-bf43-4df147afda86/subagents/workflows/wf_989aea4f-13f/agent-a878408474d03a327.jsonl
> I'll start by reading the shared rules and the task documents completely.

> Now the state document and the architecture headings.

> Now the town plan and its data.

> Now the game code that I own.

> The files have long lines, so I'll read them with the Read tool.

