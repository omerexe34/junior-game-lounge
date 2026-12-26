# Task "logo": Stepdown

**17:47 UTC, the player: "The name got too long."** The name is STEPDOWN alone. FREERIDE is only a small second line in the big logo, and the logo must also stand without it.

The player chose the name on 26 December, 17:44 UTC: "Let it be Stepdown Freeride. And set up a logo, a very good logo." No "Junior" any more. A step-down is the jump that lands lower than it starts; the game is a bike flying down city stairs.

**What it must do**
- One idea, seen in half a second: the drop from step to step, and flight. Two lines: STEPDOWN is the hero, FREERIDE is second. The name reads at once for a ten year old in any country, also at 150 px width.
- Looks like the logo of a big paid mobile sports game or a real bike brand of 2025: own drawn or strongly reworked letters (not a font simply typed), exact optical spacing, clean joints, a silhouette that is recognised as a pure black shape. No gradients, glow, bevel, chrome, splashes, mountains, shields, wings. No likeness to a real brand or another game.
- Belongs to the game's world: enamel blue #1747a6, warm yellow #ffc629, brick red, white, dark ink #14202b. Works on the bright title picture, on dark, on white, and in one colour (jersey, helmet, frame sticker, laser on metal).
- A mark for the app icon: the same idea without words, clear at 48 px next to other games, survives round and square masks (safe circle 66 of 108), no letters smaller than half the icon.
- Vector paths only, at most 9 KB for the logo, no fonts needed at run time, no ids that clash.

**Where it goes:** `tools/arayuz/logo.py` writes `src/ui/logo.js` (title, loading page); `tools/android/icon.svg` and `icons.mjs` write all app icons, splash and shop icon; name on jerseys through `print('STEPDOWN')`.

**17:55 UTC, the player about the logo with the rider (concept b, in the game since then): "No, the logo is not good, give me a prompt, I will have it made by another tool."** He got a prompt (only the word STEPDOWN, no FREERIDE, realistic rider or none, no cartoon). When his picture comes: put it into the title and loading page and make the app icons from it. Until then concept b stays.

**18:00 UTC: the player showed six concepts made by another tool.** Recommended to him: concept 4 (realistic rider flying over the word, dark ramp under it), in white and yellow, both words straight, no thin parts. He was given a second prompt. His final files (logo with empty background, square icon) replace concept b in the title, the loading page and the app icons. The Turkish narrator: the first four voices were "too artificial"; six friend-like voices were sent, he chooses a number.

**18:12 UTC: the player sent the final logo; it is in the game.** Traced to lines in tools/arayuz/logo.svg; the icon uses his rider in white on blue above a step that goes DOWN (his sheet had a black rider, hard to see on blue, and a step going up). Done.
