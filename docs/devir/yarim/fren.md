# Handover, team fren (levers + calipers), branch yap/fren, worktree w-fren
Start every command with `. $S/yap/fren/env.sh`. Discs and the slot `rotor` belong to team disk (w-disk).

## Done and in the game
Packs: `fren_magma` (147 KB: M7 Pro, M7 Raceline = same mould in neon, M5 = M7 body with own blade and caliper, Gustaf Pro), `fren_shimada` (72 KB: Saynt). Table: `src/models/brake-kit.js` `BRAKE` (`pack`, `use`, `tint`, `look`). Rows: br_m5, br_h4 (now Saynt), br_magma, br_m7r, br_gustaf.
Palette: brakes add only `brakeL` to the 40 shared materials (`bolt` and `brakeB` are gone: `alloy`, `ano`).
## Next
Faith Tech 4 V4 (`fren_faith.py`, six colours), Shimada Deora / SLK / XD / XDR (into `fren_shimada.py`, share the Saynt body or clamp), Stram DB9 / Cipher RSC / Maverick, TRQ, Haze. Old moulds still used by br_h2, br_cipher, br_pro, br_pro_mor, br_tel. When none is left, delete `lever_h2/h4`, `cal_h2/h4` and `OLD`.
Row ids: br_slk br_xd br_xdr br_db9 br_cipher_k br_maverick br_pro_{siyah,gumus,mavi,turuncu} br_trq br_haze.
## Recipe for a new brake (about 5 rounds)
Copy `saynt_*` in `parts/fren_shimada.py`. Bake: `python3 -W ignore tools/models/build.py parts.fren_x --bake --jobs 2` (25 s). Add the pack to `packs.js`, the entry to `BRAKE`, the row to `parts.js`, the text to `tr.js`.
Studio: `bash $S/yap/fren/m5.sh out.png c:parts.fren_magma:gustaf.cal k:parts.fren_magma:gustaf.body+gustaf.blade --lv 0 --v uc,ust,dis --cols 3 --size 480x360 --ao 6`. In the game: `$S/yap/fren/dort.sh out.png high "br_m5 br_h4" firtina` (one row per brake). Phone levels: `bash $S/yap/fren/tel.sh` (dev/bike-foto.mjs, because look.mjs cannot draw the phone material).
## Measures
Lever frame, caliper frame, finger place: header of `fren_ortak.py`. A front face of the blade lies at path z + half width; drilled dimples need crisp edges (cylinders), spheres vanish. Letters: `KERN` in `freze.py`, `harf.json` holds only the letters listed in `tools/models/harf.py`.
## Traps
`FREZE_H=1.4` env = quick draft mesh. `p.opt = {'scale': .5}` keeps rings round. Print on a caliper needs `lift=.24`, otherwise letters sink into the simplified mesh. The right lever has its own mirrored print (yaziR). Real maker names never in the repo.
