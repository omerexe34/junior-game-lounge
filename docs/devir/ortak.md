# Junior Freeride: shared note for every team (26 December, second session). Read it completely; it overrides older notes where they differ.

`S=/tmp/claude-0/s/152669943713/scratchpad` in this session. Your worktree is `$S/w-<area>` (branch `yap/<area>`), your scratch folder `$S/yap/<area>`. In a later session adapt the paths.

## What the player wants (translated, their words are the measure)
- "The riding feel, the MAP and the MODELS are what matters. The important thing is stairs, and transfers from stair to stair feel very good to people. The helmets must be very good. No lag, no freezing, and still really good graphics. Realistic. The game will be global: nothing related to Turkey. Languages, online play, accounts, APK and iOS. Changeable bike parts. The interface must not look as if an AI made it."
- New, today, with two photos (`/root/.claude/uploads/9872b039-cd76-58c7-bf43-4df147afda86/692c6590-image.jpg`: a two-tone full-face helmet, white back, graphite front, green emblem, mesh cheek vent; `.../a189f0b4-image.jpg`: a white DH bike, orange fork lowers, gold stanchions, orange coil, aggressive black tyres with white lettering, slim kicked-up saddle): "Make the bikes and helmets look like these real brands, even the same, but do not write the brand: instead of Fox write Rox, instead of YT write DR, and so on."
- The player is not technical, plays on an Android phone in landscape with two thumbs, and does not want questions. Decide, do it, do it well.

## The game in one paragraph
three.js r186, plain ES modules, Android WebView shell (`android/`), server (`server/`). City of stairs "Scalara" by the sea: ten terraces, 440 steps from top to harbour, 108 stairs, 34 transfers, four main lines (A The Cascade, B Zipper, C Overpass, D The Elbows); a mountain with downhill trails above it, a quarry bike park, olive terraces. Read `docs/DEVIR.md` (state), the sections of `docs/MIMARI.md` that concern you (`grep -n '^#' docs/MIMARI.md`), `docs/MODELLER.md` for models, `docs/devir/adlar.md` for every name.

## Rules
1. **Work only in your worktree and on your branch.** Commit every finished piece at once: small commits, Turkish message, ending with exactly these two lines:
   ```
   Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
   Claude-Session: https://claude.ai/code/session_01QGDncnNqMoXV6xhFsRfsuD
   ```
   A usage limit can end you at any moment without warning; only commits survive. Never leave more than about 20 minutes of work uncommitted.
2. **No pushes, no pull requests, nothing sent to outside services** (npm, PyPI and Ubuntu packages may be downloaded when really needed). No personal data, no secrets, no keystore, no AI model identifier anywhere in files or commits (the trailer above is the only exception): the repository is public.
3. Never `git stash`, `git gc`, `git worktree`, `git reset --hard` on work you did not commit. Never `rm -rf` with a variable in the path. Stop only processes you started. Do not commit `node_modules`, `.preview`, built html, `www/`.
4. **Source language of all player-visible text is English, inside `t('...')` / `tn('...|...', n)`** (`src/i18n/index.js`); data tables keep plain English strings and whoever shows them calls `t()`. Add the Turkish translation to `src/i18n/tr.js` for every new string (`tests/dil.test.mjs` tells what is missing). Texts are short and plain: no semicolons, no dashes as punctuation, no ellipsis, no emoji. Code comments and commit messages are Turkish, in the style of the file you are in: compact lines, comments that explain WHY, no dead code, no needless abstraction.
5. **The machine has 4 cores and about ten teams.** Everything that opens a browser, and every model bake, goes through the queue: `$S/sira.sh timeout 110 node tools/play.mjs <script> --size 844x390 --touch --q mid --dpr 1 --url <page.html>` (a queue slot can take minutes: give your Bash call `timeout: 600000`). Build your page once per change: `node tools/build.mjs $S/yap/<area>/x.html` (first argument = output path, never a flag). A script exports `async h => {}` with `h.load() h.start() h.sim() h.shot(name) h.eval() h.page h.log()`. Print little. No `sleep` loops, no `pgrep` loops, at most one heavy process of yours at a time.
6. **Tests:** while working only the files near your change: `node --import ./tools/node-assets.mjs --test tests/<file>.test.mjs`. The whole suite once at the end: `$S/testler.sh <your worktree>` (serialised, about 2 minutes, prints only failures). Change a test when behaviour changed on purpose, never to hide a defect.
   Red at the base, not yours unless your task says so: binis (3), dil (2, `src/core/flow.js`), feel-ride (2, camera), his (2), ilk-oturum "final", life "güvercinler", missions-economy (2), ui-cizim "sözler sade".
7. **Generated files** (`src/world/town-walks.js`, `src/world/layer-packs.js`, `src/game/teslim-yol.js`, `src/ui/pafta-veri.js`, `assets/kart/*`, `assets/foto/*`, `index.html`): do not commit them unless your task says so; the coordinator regenerates them after merging. A test that only says "regenerate" may stay red in your branch: name it in your report.
8. **Performance is a promise:** phone budgets are in `docs/MIMARI.md` "Bütçe" (low <= 80 draws and 140 thousand triangles, mid <= 120 and 260 thousand; no new shader program while riding; nothing allocated per frame). If you add, measure before and after (`dev/harita/yuk.mjs` with `play.mjs`, `--q mid` and `--q low`).
9. **Look at every picture you make** with the Read tool at the size a phone shows it, and be your own hardest critic: would a player who sees it for one second say "wow, I want to ride there / I want that"? If something looks like a cardboard box, a repeated stamp, a flat colour field or a random scatter, it is not finished. Compare before and after.
10. UI rules (`tests/ui-cizim.test.mjs`): radius only 0/2/3/4px/50%/inherit, no blur, filter, text-transform, letter-spacing, two fonts, no dead css, no emoji. The interface is made of the game's own things: enamel street signs, painted wood, paper maps.
11. If you find a bug outside your area: fix it when it is a line or two and nobody owns the file right now, otherwise write it into your report with file, line and cure.

## Useful tools
- `dev/harita/hat-foto.mjs`: a main line from the rider's eyes every 22 m (`D=folder HAT=A,B,C,D ADIM=22`), `gez.mjs`: fixed views and four aerial views, `atlayis-foto.mjs`: every transfer from the rider's eyes, `yuk.mjs`: draws and triangles at 20 places, `surus` `tek` `duz` `zincir` `yeralti` `yarik` `hucre`: robots without a browser (headers explain them).
- Contact sheet: `montage a.jpg b.jpg ... -tile 3x -geometry 600x277+4+4 sheet.jpg`.
- `dev/feel-olcum.mjs` (novice robots), `tools/hitch.mjs`, `tools/perf.mjs`, `tools/models/look.mjs` (rider, gear and bike in the game's own renderer), `tools/preview.mjs` (any module).
