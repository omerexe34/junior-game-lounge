# Task "his": the feeling of riding must be realistic (worktree $S/w-his, branch yap/his, scratch $S/yap/his)

The player asks for "realistic feeling and so on" and said earlier that riding down stairs, the ease and the fun are not good. Three earlier rounds improved it (cling on stairs, P.stair, body on stairs, tricks, camera,
sound per step, dust). Your job is to find what still feels fake and make it right, as a person who rides downhill bikes AND makes games would do it.

## Step 1: critique (do not skip, do not start from the code)
Watch the merged game: film strips from the chase camera at 0.08-0.1 s, side views, and time traces (speed, pitch, fork, rear, hip height, hip fore-aft, elbow and knee angle, camera distance, height, pitch, FOV) for: starting from a standstill; pedalling and coasting on
the flat; hard braking; curves at 5, 8 and 11 m/s; stairs at 4, 7 and 10 m/s (short, long, steep, with landings between flights, entered at an angle); hop on the flat; drop off the lip of a staircase; landing on flat ground, on a slope, on stairs; a transfer; a trick held and
released; a crash; the mountain slalom and one mountain trail with rocks; walking. Write a list of at least 20 things a mountain biker would call fake, each with evidence, worst first. Compare with real numbers (step depth 0.30-0.36 m and rise 0.15-0.17 m give the
hit frequency at a speed; fork travel 120-200 mm; a rider's hips move 20-40 cm on a landing; lean angle = atan(v*v/(g*r)); free fall; rolling and air drag of a mountain bike; cadence 60-90 per minute). Put the list in $S/yap/his/elestiri.md.

## Suspicions of the coordinator (check them, they may be wrong)
1. The speed hardly changes at level 'kolay': along line 1 it reads 7.5, 8.3, 8.9, 8.9, 7.1, 8.3, 11.3, 8.7, 7.9, 9.0 m/s. A ride where gravity does not speed you up and flats do not slow you down feels like rails. Stairs and slopes should pull (you feel the drop), flats should
   bleed speed, pedalling should be seen, heard and felt as strokes, the assist should brake late, visibly (weight back, fork dives, rear wheel light) and audibly, only when needed. It must stay just as easy.
2. In the side view the body is one frozen pose on the stairs (son-yan.jpg, pictures 5-12 are the same). Real riders are quiet in the hips and busy in the knees, ankles and elbows; the wheel comes up, the knee gives; no two hits are the same. The head stays level and looks to the end of the
   stairs, not at the front wheel; before a corner or a lip it looks there first.
3. Wheels: they must touch the tread edges and drop between them as a 29 or 27.5 inch wheel really does (it does not fall to the bottom of a 0.3 m tread), never sink into stone by more than 1 cm, never float. The tyre may flatten a little on a landing.
4. Hop and jump: load, pop, flight, extend, absorb. Is there an anticipation of 60-100 ms that does not cost input delay (body first, bike at once)? Does the bike rotate with the flight path, does the front wheel land right for the slope?
5. Landing: the weight. Compression by vertical speed relative to the surface, one rebound, sound with body, camera dip and return, a short strong vibration; a drop of 3 m must feel four times as serious as one of 0.8 m.
6. Cornering: lean follows speed and radius, bike leans more than the body, inner foot up, outer foot down, shoulders and head turn first, the bar is nearly straight at speed; tyres bite, on dirt the rear drifts a little at the limit with sound and dust; no yaw without a reason.
7. Camera: it is the player's inner ear. No cut over 1.5 degrees in a frame, a little roll in curves, lower and closer at speed, far enough to see the next flight of stairs before the lip, never inside a wall, no vibration that repeats like a machine.
8. Sound on a phone speaker: every stair hit has two wheels, a tyre 'thup' with body around 150-400 Hz, frame and chain rattle on top, louder with speed and depth, never the same twice; freehub ticks when coasting and stops when pedalling; tyre hum changes with the ground (stone, asphalt,
   wood, earth, grass, sand); wind only above 8 m/s; brakes; breath and cloth in the air; silence matters: the air is quiet, the landing breaks it. Measure loudness and spectrum with dev/ses-olcum.mjs, listen by looking at spectrograms.
9. Vibration: patterns that match what is seen (stairs, landing, skid, wall), not a buzz.
10. The crash: ground contact, tumbling, sliding, coming to rest, quickly back on the bike.

## Step 2: fix, worst first, in small commits. After each fix compare before and after (same place, same input).
Free to change constants, pose code, camera, audio design, particles. Keep: the controls design in tasarim.md, the interface of P, events and 'stairs' beat used by others.

## Must hold at the end
- Novices: `dev/feel-olcum.mjs ilk|kasaba|dag|transfer|bolge|yaris --level kolay --n 6` not worse than at the base (measure the base first, write both tables down): no crash for novices at kolay on line 1, finish rates equal or better, first 40 s average at least 25 km/h.
- All tests green (update only those whose old behaviour you changed on purpose, and say which).
- Script time per frame for physics + pose + camera + fx + audio not higher than at the base (tools/cpu-time.mjs or your own counter), no allocation per frame.
- tests that hold the new feeling: at least one for each main fix (speed gained on stairs, wheel contact, body variation, landing scale, camera cuts).

## Give back
The list with a verdict per item (fixed, better, left, why), before/after strips, the tables, what only a real phone can tell.
