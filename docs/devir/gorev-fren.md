# Task "fren": brakes and brake discs, the real ones with names changed a little

The player (26 December, third message, translated): "Brakes: M7 Pro, M5 and so on, SLK, Deora, Saynt and so on; discs: Ice Tech, the Magma discs and so on, discs too. You understand me: add the real things to the game, but change their names a little." Names: `adlar.md` "Parts". Quality and way of working: `model-2025.md` ("How to work" and "Proof" count here word for word).

You own from now on: `tools/models/parts/brakes.py` (and what you split from it), `assets/models/brakes*.bin`, everything about levers, calipers, discs, hoses and their fittings in `bike-build.js`, `bike-kit.js` (`BRAKE`), `paint.js`, the brake rows of `src/data/parts.js`, and **a new slot `rotor`** ("Discs", group `parca`, factory part `di_orj`, prefix `di_`): `SLOTS`, `FACTORY`, `worn`, `deriveStats`, save repair (`src/game/store.js`: an old save simply gets the factory discs), tests. Lever models live in `cockpit.py` today: take them over into your file. Team parca builds the garage from the data: a new slot must appear there by itself; tell the coordinator in your report if something is missing. Team catal does forks and shocks, bisiklet the wheels and cranks.

## What makes a brake recognisable
The lever (length and hook of the blade, holes or dimples, the reservoir: a long tube along the bar, a drop, a block with a lid and two bolts; clamp with one or two screws; adjuster wheels), the caliper (one piece or two halves, cut-outs, size of the four pistons, coloured rings or covers over them, finned pads, bolt heads, hose fitting: banjo or straight), the hose (black, braided steel), the colour of the small parts. Own bodies, not one body in ten colours:
- **Magma M5** (black, two-finger lever), **M7 Pro** (one-finger lever, neon yellow rings in the caliper, four single pads), **M7 Raceline** (all neon yellow), **Gustaf Pro** (huge caliper).
- **Shimada Deora** (plain black), **SLK** (dark grey, a silver line), **XD** (polished grey), **XDR** (light grey, thin), **Saynt** (black and gold, wide short lever, finned pads sticking out).
- **Stram DB9**, **Cipher RSC** (swinglink lever, black or silver), **Maverick Ultimate** (big caliper, titanium coloured bolts).
- **Faith Tech 4 V4**: milled from solid with visible tool paths, in black, silver, blue, red, orange, purple. **TRQ DH-R Evo** (gold), **Haze Dominator A4** (bronze), cable discs for the cheapest bike.

## Discs (new)
Pattern of the friction ring, shape of the arms, carrier colour, thickness, wave or round outline: **IceTek RT8** (steel arms), **IceTek Freezer RT9** (black cooling fins inside the ring), **Magma Storma HC** (sharp angular holes), **MDX-P** (two pieces, black carrier, 220), **MDX-C**, **CentroLine**, **HZ2** (black arms, swirling), **Galfor Wave** (wave outline, coloured carrier), **Faith Floating** (coloured spider with round rivets, six colours), **TRQ R1**, factory disc. Sizes 180, 203, 220 by class; the caliper moves with the size as it does today. They glint in the sun: a satin friction ring with fine circular brushing, not a white sticker.

## Rules
1. Order: Magma M7 Pro, Shimada Saynt, Faith Tech 4, the new slot with IceTek Freezer, Storma HC, Galfor Wave and Faith Floating, then the others. Commit after every body.
2. Both brakes, left and right mirrored correctly; hoses end in the fittings on every bike (`tests/parca-takma.test.mjs`, `tests/bike.test.mjs`); fingers reach the blade (`tests/oturus.test.mjs`).
3. Rows: about 20 brakes and 16 to 20 discs, prices and levels fit the economy, small honest effects (brakes: `stop`; discs: a few points of `stop`, 220 the most), at most five words of description, English plus Turkish.
4. Budgets of `MODELLER.md` per level; the phone draws levels 2 and 3 from behind: the disc and the caliper must be right there too. Brake and disc packs together under 1 MB; opened only when needed.
5. Proof: a wall of all brakes (lever and caliper) and all discs, same scale, beside the old ones; four bikes with different sets; close-up from the garage camera; from 5 m in the game on mid.
