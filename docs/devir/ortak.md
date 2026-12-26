# Junior Freeride, stage 4: shared note (26 December). Read this completely; it overrides older notes where they differ.
S = your own scratch folder (work copies `$S/w-<area>`, notes `$S/rapor`); the paths below are from the first session, adapt them.

## The player's new order (translated, their words are the measure)
"Don't use anything related to TR (Turkey), the game will be global too. Add language support as well, do everything. Add online play too, I will get a VDS (server). And prepare the game directly as an APK and for iOS, there will be no website. Set up account creation and so on. But right now much more important: the RIDING FEEL, the MAP and the MODELS. The map is not good, there are too few stairs. The important thing is stairs, and transfers off stairs feel very good to people. And the helmets are terrible right now. Make these good."
Earlier words that still hold: no lag, no freezing; really good graphics; realistic; UX/UI must not look like AI slop; easy to play; joy; models a rider recognises at first sight as that class of product, every name invented, never a real mark or logo; changeable bike parts; "keep going without stopping".

## Consequences for everybody
1. The game is GLOBAL. Source language of all player-visible text (code and data) is ENGLISH, wrapped in `t('...')` / `tn('...|...', n)` from `src/i18n/index.js` (read its header). Turkish and the other languages are tables. Never write a Turkish text for the player into code again. Names of places and products: $S/rapor/adlar.md.
   Code comments and commit messages stay Turkish, as in the rest of the repository.
2. There is NO WEB PAGE any more: only the Android app (APK/AAB, WebView shell in android/) and the iOS app (WKWebView shell in ios/). The single html file built by tools/build.mjs stays as the test vehicle and is packed into the apps. The 16 MB page limit is gone; the download should still stay small (whole app below about 60 MB), and phone budgets (draws, triangles, memory, no lag) hold unchanged.
3. The city is being rebuilt from scratch as a city of stairs (worktree w-harita, by the coordinator). Do not touch src/world/town*.js; do not polish old town places.

## Who works where now
- coordinator: w-ana (integration, yap/ana), w-harita (new city: src/world/town*.js, layout, town data, routes, map picture), changeable parts (w-parca).
- his (w-his): riding feel. tempo (w-tempo): smoothness. kask (w-kask): face, helmets, goggles, protection. pismis (w-pismis): baked world pack.
- dil (w-dil): languages and global texts. online (w-online): server, network client, accounts. ios (w-ios): iOS shell.

## Rules (they did not change)
- Work only in your worktree and on your branch. Commit every finished piece at once: small commits, Turkish message, ending with the attribution lines your own session gives you.
  A usage limit can end you at any moment without warning; only commits survive. Never leave more than about 20 minutes of work uncommitted.
- No pushes, no pull requests, nothing sent to outside services. No personal data anywhere (never the user's name or e-mail address). Never an AI model identifier in code, comments or commits (the trailer above is the only exception). No secrets or keystores in commits.
- Never `git stash`, `git gc`, `git worktree`. Never `rm -rf` with a variable in the path: make new folders instead. Stop only processes you started. Do not commit node_modules, .claude, .preview, __pycache__, built html.
- The machine has 4 cores and many users. Browser runs only through the queue: `$S/sira.sh timeout 110 node tools/play.mjs <script> --size 844x390 --touch --q low|mid --dpr 1 --url <page.html>` (a script exports `async h => {}`: h.load(), h.start(), h.sim, h.shot(name), h.eval, h.page, h.log). Build the page once per change: `node tools/build.mjs $S/yap/<area>/x.html` (first argument = output path, never a flag). Keep commands under about a minute, print little, at most two processes at once, no `sleep` loops, no `pgrep` loops.
- Tests: `node --import ./tools/node-assets.mjs --test tests/<file>.test.mjs`; the files near your change while working; the whole suite once at the end: `$S/testler2.sh 280 <your worktree>`. A commit must leave the suite green; change tests when behaviour changes on purpose.
- Read docs/MIMARI.md (architecture contract: axes, budgets, two render paths, workers, tools, UI rules). Code style: compact lines, comments that explain WHY, no needless abstraction, no dead code, match the file you are in.
- UI rules (tests/ui-cizim.test.mjs): border-radius only 0/2/3/4px/50%/inherit, no blur/filter/text-transform/letter-spacing, two fonts (`--yazi`, `--boya`), no dead css classes, no emoji, short plain words. The game's own look: enamel street signs, painted wood, paper maps. If an element could sit in any other app unchanged, it is probably slop: make it belong here or leave it out.
- Look at every picture you make with the Read tool, at the size a phone shows it, and be your own hardest critic.

## Known red at the base 710fb93 (their owners are fixing them, ignore them): feel-assist "kararlı kıran parmak", feel-ride "uzun hareketli uçuş" and "denizden dönüş", ilk-oturum "final", tempo "iki netlikten F ve B".
