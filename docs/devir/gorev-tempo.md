# Task "tempo": no lag, no freezing on any Android phone (worktree $S/w-tempo, branch yap/tempo, scratch $S/yap/tempo)

The player's first words are always "lag, freezing". We still have no measurement from their phone (they are on 2.1.2 or on the APK, which sends nothing), so the solution must be right on ANY Android phone: 60, 90, 120 Hz; Mali-G52/G57/G68, Adreno 610-7xx, PowerVR; first launch, hot phone, night.

## What exists
Your worktree already contains the merged game plus an unfinished start of this job: src/core/tempo.js (98 lines, third version of the pacer: measure once behind the loading bar, plan rate and sharpness, then only sharpness moves in small steps) and dev/telefon.mjs (124 lines, virtual phones). main.js is not wired.
Reports: $S/rapor/cpu.txt (findings 0, 1, 2, 4, 13), $S/rapor/gpu.txt. Prototype by the CPU expert: $S/anla/cpu/kopya/src (core/tempo.js, core/stage.js), simulators $S/anla/cpu/telefon.mjs, tempo7.mjs, sanal-gpu.js. The complete earlier brief with all decisions is the constant TEMPO in
/root/.claude/projects/-home-user-junior-game-lounge/acad51ca-eeb9-5880-b604-d597a50c1215/workflows/scripts/yap-akici-wf_b76fc92d-4b7.js (search for "const TEMPO"): it still holds, including the acceptance table. In short: own WebGL2 context on the visible canvas (alpha false, stencil false, antialias true),
buffer allocated once per screen size, sharpness = sub-rectangle plus CSS transform, measurement behind the loading bar, remembered per GPU and build, rate chosen before the player sees anything, a steady 30 beats an unsteady 60, 90 Hz panels handled, no reallocation while playing.

## This time
1. Finish it: tempo.js + canvas, wired into main.js, old createPacer and what only it used removed, all viewport users right at any sharpness (minimap, prewarm, point sizes, showroom, photo, touch coordinates), settings 'quality' and 'fps' keep working, behaviour with rotation, split screen, tab hidden, menu, shop, title.
2. CPU side: the frame must fit into the period on a phone with a slow core. Measure script + style + layout + paint per frame at 4x and 6x throttling on the title, riding, in a combo, standing, in the map and shop (dev/ui-perf.mjs, tools/cpu-time.mjs, tools/hitch.mjs --part dongu|kasaba|dag|ekran). Find everything over 8 ms at 1x-equivalent and the rare long frames
   (garbage, first use of something, chunk uploads, sounds, zone changes, crash, landing, reward, trick); fix the cause where it lies outside other people's areas, otherwise write the exact place and cure into your answer. Bytes allocated per frame before/after.
3. Freezes over 100 ms after the title: there must be none in a scripted ten-minute session (ride line 1, finale, card, Yukarı çık, mountain, crash, map, tasks, garage, shop with three purchases, night). Programs: none linked after the title accepts input, except behind the shop's own progress screen.
4. Black box src/core/karakutu.js: add what pacer.state offers, waits for programs over 30 ms with the name, camera jumps over 1.5 degrees outside deliberate cuts, time to first picture / input / riding, heap every minute, context losses; one write per 20 s, document under 200 KB. Because the APK sends nothing: Settings > Görüntü already shows how the last ride ran; make sure
   `actions.flow()` returns a short honest Turkish sentence and a compact text the player can copy or photograph (the interface colleague draws it, you provide the data).
5. Android: GameWindow.java asks for a 60 Hz mode for 'auto'; check with the pacer's needs (90 and 120 Hz phones), Surface frame rate hint, sustained performance mode where supported, allowGameDownscaling=false in res/xml/game_mode_config.xml if the file supports it, no overdraw of the window background. Keep `node tools/android/webview.mjs --apk <apk>` green (build with `node tools/android/build-apk.mjs --html <page> --out <apk>`).

## Must hold at the end
- The table on virtual phones from the earlier brief (ten GPUs x three refresh rates x 20 minutes with places, noise, 35 % heat, nightfall): 95 % of frames within 1.2 periods, at most 1 % over 1.5, no visible sharpness jump, no rate change in the first minute, at most one per ride; today's pacer beside it.
- The real game in headless Chromium with the virtual GPU for three phones, first and second launch.
- Unit tests without a browser (tests/tempo*.test.mjs), the whole suite green, the pacer section of docs/MIMARI.md rewritten.
- The coordinator is wiring context loss (src/ui/donus.js) into main.js right now, near 'webglcontextlost'; leave those lines alone and tell in your answer what the wiring must call.
