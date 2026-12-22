# Apogee

Fly a twin-rotor courier for the mountain post in the Kitefall Range. A sheltered lake lies between the mail sheds at Spar Quay and the weather bell at Old Chime. Six landing grounds serve the basin. Apogee is a three-dimensional flight engine and pilot’s atlas written in Blood.

## Play offline

Open **apogee.html** in a browser with WebGL 2. To make the file yourself, install the pinned toolchain below and Node.js 22 or newer, run `mise run game`, then open `build/apogee.html`. The whole game travels with that file. No web server or installation on the playing machine is necessary.

Pick **First ferry** and press **Start flight**. Hold R to rise 30 metres, then W to accelerate north. At around 110 metres from Lark Island the brake forecast should be inside the circle. Hold S until nearly stationary, then keep it down and add F to lower. For a demonstration, choose **Fly along** from the job board. Take over with any flight control.

| Input | Action |
| --- | --- |
| W / X | Thrust / reverse |
| A / D | Turn left / right |
| R / F | Rise / lower |
| S | Brake or charge |
| E / T | Assist for one leg / change the speed of assistance or replay |
| C | Cycle cameras. Drag to look around, scroll to zoom |
| M / Q | Pause for a map / toggle route marks and rings |
| G | Show or hide the replay aircraft in a race |
| V | Switch sound on or off |
| H / Esc | Read the flight guide / pause |

Sound starts off. Press V or select the speaker on the board or pause sheet. Two quick taps tell you when braking should bring you inside the circle. An ascending pair signals a stable approach. A descending pair warns of an urgent hazard. Keep checking the gauges as you descend.

On touch screens hold multiple controls with separate fingers. Release to coast and hold altitude. The clock starts on takeoff and keeps running during deliveries. The white arrow on the landing display shows your position relative to the pad. The hollow dot forecasts your stopping point. Green indicates a good brake or a steady approach. Cross the circle with care. The battery, bank and sink limits still apply.

On the last three jobs the blue arrow shows which way the wind blows relative to your nose. The number beside it is horizontal wind speed. **Aloft** gives the reading 48 metres above the pad. Turn toward **Aim** at cruise to offset drift. On final approach, the bearing changes to the direction of local airflow. Use the brake to steady the ship above the circle.

Paused and finished flights have a replay timeline, a five-second rewind and **Save log**. To branch from replay, scrub to the moment you want and choose **Take over**. The built-in log keeps the last active flight if local storage is available. Another flight can replace it. Save a separate `.apg` file before switching. **Open log** reads the same files as the command line. Assisted, imported and practice flights leave manual records intact.

Run `mise run test-game` with Chromium available as `chromium` or set `CHROMIUM` to its executable. Add `-- --shots` to capture selected screens in `build/screens`. The checks use a disposable profile, local files, a controlled frame clock and real keyboard and pointer events.

## Open a chart

Install [mise](https://mise.jdx.dev/) and review [mise.toml](mise.toml). The first install builds the pinned [Transfusion](https://github.com/AfkaraLP/transfusion) interpreter.

```sh
mise trust
mise install
mise run test
mise run run -- --help
mise run run -- map 27
mise run run -- pads 27
mise run run -- profile 27 3 4
mise run run -- clearance 27 3 4 5
mise run run -- route 27 5 4
mise run run -- profile 27 0 1 --csv
```

Choose a seed from 0 to 65535. Each chart spans 4.8 km. North is up. The symbols run from lake (~) through low ground (. :) to the highest peaks (^ #). Digits mark the closest printed cells to the landing grounds. Use `pads` for their exact positions.

The first crossing on every chart is 960 metres north from Spar Quay to Lark Island. On chart 27 the run from Ash Crane to Old Chime is 1,375 metres on a bearing of 82 degrees. The highest sample is 433 metres.

## Fly the courier

```sh
mise run run -- fly 27 r50w780s170f260
mise run run -- fly 27 "r50 wr50 wd80 s70" --json
mise run run -- fly 27 r50w350s150f650 --csv
```

The first flight lifts from Spar Quay for one second, accelerates north for 15.6 seconds, brakes over the island and eases down. Touchdown comes at tick 1232, just over two metres from the centre of the landing circle. The last flight stops too early and lands off the field.

Each group of keys ends in a tick count. There are 50 ticks per second. Use **w** for thrust, **s** for braking, **x** for reverse, **a/d** for left/right and **r/f** for climb/descent. A dot releases the controls. Hold several keys at once with a chord like `wr30`. A script can span up to six minutes.

Raise the collective before trying to move. The flight computer holds altitude in still air and softens descent near the ground. Allow room to brake. Touch down inside a 46-metre circle at up to 10 m/s horizontal speed and 4.5 m/s sink, banked at most 0.42 radians. A landing outside the circle, a water strike or leaving the chart ends the flight. The ceiling is 1,100 metres.

Use `--json` for the final craft state or `--csv` for every frame through first impact. In CSV the `frame` column counts all commands, including time spent parked. The craft counts active flight ticks. Angles are in radians clockwise from north for heading, right bank positive and nose down positive. The engine tracks a point at skid height. The console uses calm air and an empty hold.

## Practise in moving air

```sh
mise run run -- wind 27 3 4 120 90
mise run run -- practice 27 1 r130.250
mise run run -- practice 27 1 r130s250 --csv
```

The first command reports the evening squall at Old Chime, two minutes in and 90 metres above the field. Read wind directions as the bearing the air is moving **toward**. Sky 0 is clear, 1 has a crosswind from the west, 2 brings snow flurries and 3 brings an evening squall.

Take off into the crosswind on chart 27. After climbing for 130 ticks and releasing the controls for another 250, the courier is 52 metres east of its pad. Repeat with the brake held to keep it near the quay. Wind varies with height, location and time. The ground shelters the last few metres of descent. Practice flights carry an empty hold.

## Take a contract

```sh
mise run run -- jobs
mise run run -- post 27 0 r50w780s170f260
mise run run -- post 27 1 r50w780s170f260rd50d51s40w780s170f260
mise run run -- post 27 2 r50w780s170f260 --json
```

The board lists each itinerary and time limit. Fly to each marked pad in order. Landing elsewhere is a legal stop. The timer keeps running on the ground. Hold **s** while parked at Spar Quay, Rookstead or Blueglass to charge five units a second. A full pack holds 180 units and powers a light hover for three minutes. A laden courier accelerates and climbs more slowly.

The first job ends at Lark Island. The second brings a signed permit back to Spar Quay. **The winter lens** adds a heavy case at Lark Island and an uphill approach to Blueglass. **The bell circuit** visits the other four stations and finishes back at Spar Quay. Include time for charging on the long run. A flat pack away from a charger strands a parked courier. In flight, the rotors spin down and the courier falls.

**Paper kites** takes you north into a crosswind, then east with the air behind you. **Frost line** sends ice picks up the quarry road in driving snow. **Last light** follows the evening squall to Old Chime, then heads west into the wind. Charge at Rookstead before climbing to the bell and at Blueglass before heading home. Try `mise run run -- director 27 6` to see the last route in full.

A complete contract earns 250 points per delivery, two per second left and a 100-point bonus for beating or matching the board time. Each landing adds up to 100 more. Half the landing score depends on distance from the centre, a quarter on ground speed and a quarter on sink rate. On chart 27 the example return flight earns 891 points.

## Collect sky stamps

Each leg has three optional rings. The striped one is next. Paired chevrons mark the sides of the route. The three dots below the destination show your progress and the number beside them gives the height correction. Q hides the rings and route marks. The game still scores the flight. The best manual badge for each job and chart appears on its ticket.

Ring positions stay fixed if you take a detour. The first forward crossing is final. Pass the centre of your skids through the ring for up to 100 points. A touch on the rim earns 20 and a miss earns zero. All deliveries, elapsed times and regular scores stay the same.

```sh
mise run run -- stamps 27 0 ''
mise run run -- stamps 27 0 r50w780s170f260
mise run run -- stamps 27 0 r75w780s170f320 --json
```

On the first crossing the centres are 154 metres above sea level, 34 metres above Spar Quay. The quick ferry earns 225 stamp points and Silver. Spend a little longer climbing for a perfect 300 and Gold. In the cockpit use `stamps` before takeoff for gate positions, or after a crossing for a breakdown with time, rightward error and height error. Try the same command after `resume` to score an old log.

Complete the delivery with at least half the rings collected for Bronze. Average 65 points per ring including misses for Silver. Collect every ring and average 90 for Gold.

## Race a replay

Finish a flight and choose **Race this log**. You can also use **Fly along** to set a target or **Open log** to race a completed `.apg` from another pilot. On takeoff a blue copy follows the recorded inputs. It cannot collide with you. The arrow on the timing panel points toward the ghost relative to your heading. Tap the panel or press G to hide the copy. The map shows its position even when it’s out of view.

Each ring and delivery updates your split. Open the comparison on the pause or results sheet for a breakdown in seconds and stamp points. **Rematch** keeps the original opponent. **Race this log** uses your new flight as the target instead. Seeking and rewinding move both aircraft together. **Continue flight** restores both aircraft when local storage is available. **Save log** exports only your own controls. Keep a copy of the other file to race the same opponent on another device.

```sh
mise run run -- race 27 0 r50w780s170f260 r75w780s170f320
mise run run -- race 27 0 r50w780s170f260 director --json
mise run run -- save quick.apg 27 0 r50w780s170f260
mise run run -- race 27 0 director @quick.apg
```

Either entry can be a script, a log prefixed with `@`, or `director`. The rival on the right must have completed the same chart and job. The pilot on the left can be partway through. Each row gives the elapsed time at that ring or delivery, the overall lead, time gained or lost since the previous row and the difference in stamp points. A negative time is faster. A positive stamp margin means better aim. Time decides the race, including time on the ground.

In the last example the director is 200 ms behind through the three rings but makes up 1,960 ms on the descent. A miss still counts for timing. You need a successful delivery to win.

## Inspect the flight radio

```sh
mise run run -- radio 27 0 r75w780s170f320
mise run run -- radio 27 6 r105w140 --json
```

The first command lists a climb, three centre stamps and a Gold finish. The second reports the flight events and six mixer channels during a squall. Radio times count the simulation tick where a cue becomes available, up to 20 ms after the exact ring crossing. The log lists route events. Approach calls in the cockpit depend on which instrument readings the player has just seen. Use `mise run test-radio` to compare the native event log with a sequence of live WebAssembly readings and check all three approach cues.

Export a single sound with `mise run run -- voice 8 centre.wav`. Choose a new filename. The result is a mono 24 kHz, 16-bit RIFF/WAVE file. The two-second loops are the fan (1), airflow (2), downwash (3), rain (4) and charging hum (5). Voices 6 to 20 are [radio calls](docs/wasm.md#sound-bank). Run `mise run test-voices` to check their spectra, chunk boundaries and WAV output.

## Read the wind along a route

```sh
mise run run -- brief 27 4 '' 0
mise run run -- brief 27 4 '' 15
mise run run -- brief 27 5 r80w120 0 --json
```

The first two briefings compare leaving Spar Quay now with waiting 15 seconds. The third starts in the air. In the cockpit type `weather` to sample the remaining route, or `weather 15` to consider a delay while parked. These queries leave the clock and controls alone.

Five marks span the next crossing at the suggested altitudes. Tail is positive when the wind pushes you forward, cross when it pushes you right. Aim is the compass heading that counters drift at the loaded cruising speed. Plan extra time to turn, climb, slow down and land. The model samples each quarter at the estimated time of arrival using the ground speed at the previous mark. Run `mise run test-briefing` to compare each mark with a fresh wind sample.

## Time the approach

`mise run run -- forecast 27 0 r50w780 w` projects three more seconds at full thrust. It also checks a separate braking manoeuvre. On this approach, braking now would leave you two metres from the island pad. In the cockpit use `check w`, `check sf` or `check .` to look ahead without changing the flight. The lookout warns of ground, water, boundary and landing hazards.

For a closer look try `mise run run -- approach 27 0 r50w780 w` and then `mise run run -- approach 27 0 r50w780s170 sf`. Watch the ground speed drop from 683% of the limit to 1%. A good brake forecast leaves you over the circle. Check the sink rate and bank as you come down. Add `--json` for the [landing display](docs/wasm.md#landing-display).

## Fly with the director

```sh
mise run run -- director 27 3
mise run run -- director 27 0 --tape
```

The director surveys each remaining leg and flies it using ordinary inputs. See how it banks into a turn, leaves enough room to brake, eases down over a landing circle and tops up before a long stretch without a charger. The compact tape can be flown again with `post`.

In the cockpit, type `route` to see the rest of the approach. Use `auto` to take the next delivery or `demo` for the whole contract. The director tries the route in a copy of the current flight. If the attempt would miss the deadline or hit the terrain, you keep the original position. You can still try a different approach. Use `undo` or `back` to practise the end of a flight yourself.

`mise run test-director` checks all seven routes on 256 charts, compares full runs with single-leg guidance and replays the generated inputs independently.

## Pause between moves

```sh
mise run run -- cockpit 27 0
```

At the prompt, try `r50`, then `w780`. Press Enter after each. At 68 m/s with just over 100 metres remaining, brake with `s170`. Use `f260` to descend. The clock stops while you consider the next move. Type `help` for the other controls, `tape` for your replay or `quit` to close the console.

Use `undo` to remove the last continuous chord, `back 50` to rewind a second or `retry` to start over. These also work after a loss. Save any flight with `save ferry.apg`. Each save requires a new file name.

```sh
mise run run -- save inbound.apg 27 0 r50w780
mise run run -- load inbound.apg --tape
mise run run -- load inbound.apg s170f260
mise run run -- resume inbound.apg
```

A flight log stores the chart, job and actual controls up to the last simulated tick. Loading recreates the flight from takeoff. The reader checks the version, lengths, chord combinations, checksum and ending. Both `load` and `resume` keep the original file intact.

## Export and verify

```sh
mise run run -- mesh 27 > kitefall.obj
mise run run -- probe 27 -820 360 -1320 585 430 -1560
mise run oracle
```

The Wavefront mesh includes the bed, water plane and six station points. The probe takes two positions in east, elevation, south order and returns JSON. See the [engine guide](docs/engine.md) for units, contact semantics, control masks and the binary format. With Python 3, the oracle independently clips tracks against exported faces, checks the flight instruments and exchanges saves with the cockpit.

## Use the terrain

Call `reach(seed)` to build a region. A point has x east, y elevation, z south in metres. The CSV and pilot's directory print northing, the negative of z. The lake surface is at 24 metres. Valid x and z positions run from −2400 to 2400 inclusive.

Query `node(region, i, j)` for a bed elevation with grid indices 0 through 120. The 40-metre cells split along their northwest to southeast diagonal. `surface(region, x, z)` returns height, slopes and a water flag. It clamps outside queries to the edge. Call `in_bounds(x, z)` separately to test the boundary.

`transect(region, from, to)` samples the direct line between two pad IDs at intervals up to 20 metres. The summary rounds peak samples upward. CSV values round to the nearest metre. Narrow terrain features between samples can be higher. These charts describe a fictional landscape.

## Check a direct crossing

`clearance 27 3 4 5` joins points five metres above each strip. On the way to Old Chime the rising track clips a slope after 1,203 metres. With eleven metres above both strips the line clears the ground.

`sweep(region, p, q)` traverses cell edges and the diagonal dividing each pair of terrain triangles. Its result gives the first contact time as a fraction of the segment, and the lowest clearance anywhere along the line. A graze is a hit. For repeated queries on the same chart, use `sweep_cached(region, mut cell, p, q)` with a `Cell {}` initialized once. Both endpoints must lie inside the chart. The query tracks a single point, so allow room for wings and landing gear.

## Plan a mountain crossing

`route 27 5 4` gives a climb schedule for Rookstead to Old Chime. The planner checks a strip 50 metres wide, keeps 42 metres above the highest ground in each section and begins climbing early enough to clear the next crest. Follow the recommended altitudes from the top of your initial climb until you are ready to land. These are geometric limits. Allow time to turn, slow down and correct for drift.

## Embed the simulator

`mise run wasm` builds an import-free WebAssembly module. The [embedding guide](docs/wasm.md) shows how to step two independent flights, read instruments, measure a route and exchange APG1 logs with the cockpit. Run `mise run differential` with Node.js 22 or newer to compare flight frames, probe results and file bytes with native Blood.
