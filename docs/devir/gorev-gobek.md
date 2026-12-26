# Task "gobek": the sound of the rear hub

The player's words (26 December): "The hub sound should be more distinct and one should be able to choose it by model; look on the internet and add it."

Today there is one loop (`ratchet` in `src/audio/bank.js`, 36 clicks) for every bike, played quietly in `src/audio/ride.js` (`pawl`). A rider recognises a hub with closed eyes; that is the goal.

1. **New shop slot `hub`** ("Rear hub"; Turkish "Arka göbek"), a row in the garage like the other parts, factory hub per bike (cheap clicker on the hardtails, better ones on expensive bikes). Names changed a little as in `adlar.md` (add the rows there without the real names). The hub shell of the rear wheel takes the colour and roughly the shape of the chosen hub if this is cheap to do (`src/models/wheel.js`); at least the colour.
2. **About ten hubs with their own voice**, from the known facts: points of engagement, number of pawls, all together or in groups (out of phase), ratchet rings or pawls, spring force, shell material and size, grease.
   | in the game | character |
   |---|---|
   | Factory 18, Factory 24 | slow single clicks one can count, tinny |
   | Faith Pro 4 | 44 points, four strong pawls: loud, hard, rattling |
   | Faith Pro 5 | 108 points: denser, still loud and metallic |
   | Kris Kong Buzz | 72 points, one ring: the "angry bees", rising hum |
   | Industry 10 Hydro | several hundred points, very dense, high singing buzz |
   | DT Suisse Ratchet 18, 36, 54 | two rings against each other: full, even, low to bright |
   | Hadlow 72 | dry, clear, medium loud |
   | Profila Elite | 204 points, dirt jump: high zip like a zipper |
   | Oniks Silent | sprag clutch: truly silent, one hears only tyres and wind |
3. **Physics of the sound.** Click rate = wheel speed × points: at walking speed single clicks, then a rattle, then a tone; it must be right at every speed, so not one loop played faster and faster (that also shifts the metal ring of the shell up). Clicks as impulses at the true rate through fixed resonances of the shell, with small irregularities per pawl and per turn; above the rate where clicks melt, a loop per speed band or an AudioWorklet, whichever is cheap and safe in an old WebView. Silent while pedalling; a clear engagement "clack" when the cranks catch; backpedalling; slowing of the free wheel in the air, high and clear there, spinning out after a crash.
4. **More distinct:** clearly audible over tyres, wind and music on a phone loudspeaker (energy between 1.5 and 6 kHz), without hurting: measure the mix with the tools of `tests/ses-suru.test.mjs`, before and after. Slider "Hub sound" in the sound settings (0 to 150 percent).
5. **One hears it before buying:** choosing a hub in the garage lifts the rear wheel and spins it for two seconds with its sound; again on a tap.
6. Friends in a room: their hub is heard quietly when they coast past (their outfit carries the slot), only if it costs little.
7. **Everything synthesised by our own code.** No recordings from the internet: they belong to somebody. The facts are free, the recordings are not.
8. Proof: a contact sheet of spectrograms per hub at 5, 15, 30 and 50 km/h, numbers for click rate and loudness, a mono WAV demo (two seconds each) for the coordinator in the scratch folder; tests for rate, silence of Oniks, silence while pedalling, old saves without the slot, cost on the phone.
