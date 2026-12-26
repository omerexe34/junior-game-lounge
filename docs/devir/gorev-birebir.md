# Task "birebir": the player's own photos, built exactly

The player sent seven photos on 26 December and wrote: "Model these bikes very well and add them, change only the brands; make the bike in the picture **one to one**, it must definitely be the same. The air shocks are not good, their proportions: correct them like in the picture. The enduro forks are not good either, make them realistic. Add the fork I sent too. And bring the bikes that are already there into the best, realistic shape."

The photos lie in `$S/ornek/` (never copy them into the repository, never write the real makers' names): `dh-yesil.jpg`, `hardtail-gri.jpg`, `enduro-gumus.jpg`, `hardtail-siyah.jpg`, `freeride-beyaz.jpg`, `soklar.jpg`, `masa-kirmizi.jpg`.

## Method: measure, do not guess
1. Read the points off the photo in pixels: both axles, bottom bracket, head tube top and bottom, seat clamp, shock eyes, every pivot, kinks of the tubes, tube heights at three places, tyre outer radius, rim radius, bar, saddle. Scale: the outer diameter of the known wheel, checked with the wheelbase.
2. Put them into the numbers of the frame. Then render the same view (side photo: long lens from the drive side; three-quarter photo: camera solved from the wheels) and lay the render half transparent over the photo. Silhouette and pivots must lie within 1.5 percent of the wheelbase, tube heights within 10 percent. Keep this overlay as proof.
3. Only then details: edges, welds or smooth carbon, bolts, ports, guards, letters in place, size, angle and colour as in the photo, but with our names and own emblem.
4. Factory kit as in the photo: fork, shock, brakes, discs, tyres and their lettering, rims, bar, grips, saddle, pedals, cranks, chain guide. Take parts of the catalogue where they fit; what is missing for this bike is added.
5. The last picture for every bike: photo and render side by side at the same angle, for the player.

## Bikes (new ids; row in the catalogue, spec, art, kit, sound, park, Turkish text as for `kackar`)
| id | name in the game | photo | what makes it this bike |
|---|---|---|---|
| `kasirga` | Santa Luz V12 | dh-yesil | carbon DH race bike, satin olive green, neon yellow letters along the down tube, two short links, coil shock standing low in the frame opening, high triangular rear end, black dual crown fork, black stays guard, yellow tyre letters |
| `yaman` | Commensal FRX | freeride-beyaz | white aluminium freeride bike, straight top tube with wide black spaced letters, black rocker, long flat seat stays with thin line print, black guards on the down tube, orange dual crown fork with gold tubes, gold air shock, gold brakes, front mudguard |
| `devran` | Gigant Rein | enduro-gumus | enduro bike, front silver violet carbon, rear and lower link black, wavy top tube, upright air shock in front of the seat tube, single crown fork with gold tubes, wireless shifting, big cassette |
| `ari` | Dartmoon Wasp | hardtail-gri | raw grey aluminium hardtail for freeride, strongly bent top tube and seat tube, visible welds, outside hoses, black single crown fork with vertical letters, purple clamp, hubs, pedals and brake parts, silver cranks, black tyres with white letters |
| `kaya` | Rockraider Street | hardtail-siyah | the player's own bike as far as we can see, build it with love: matt black hardtail, thick down tube with grey letters, small frame, silver bar, neon yellow-green grips, headlight on the stem, blue ring at the head tube, red seat clamp, black saddle with a blue line, red pedals, red wrapped chain stay, violet rear hub, tan wall at the BACK, black tyre with white letters in FRONT, black fork with vertical letters |

## Air shocks (photo `soklar`, first to third; the fourth is the coil)
Today they are short and fat, all of one kind. In the photo: length to body diameter about 5 to 1. First: head with a small blue lever and red knob, gold upper sleeve, black band with ghost letters, long slim gold shaft. Second: the same with a slim reservoir beside it and a large black dial. Third: gold body showing between the head and the stepped black air can that sits at the OTHER end, reservoir with a big blue and a big red dial. Fourth: slim gold shaft, long orange coil with air between the windings, the same two dials. Rox Hover (new, `am_rox_hover`), Hover X, Hover X2, DHZ2 become exactly these four; the air shocks of Rokko, Nordin and the small one get their real slim proportions too. They must fit all bikes (eye to eye is given by the bike: make the length by the shaft, never by stretching the body).

## Enduro forks (photo `masa-kirmizi`)
Today the bridge is a big round loop, the legs are fat and the tubes short. In the photo: the bridge is low, angular, close to the tyre, hollowed behind, with a dark insert plate; legs slim and flat-sided, tapering towards the axle; tubes visible for more than a third of the height; short strong crown with a slim waist; tapered steerer; letters run DOWN the leg; axle with lever, brake mount with two bolts. Add `ma_zek_kirmizi` = Rokko ZEK Ultimate in this gloss red with white letters, exactly the photo. Then bring Rox 38, 36, 34 and Rokko ZEK, Lyrix, Spike to the same truth, each with its own bridge and crown.

## Afterwards: the bikes that are already there
With the new parts mounted: side view of every bike beside the real class, the three worst proportion faults of each corrected.
