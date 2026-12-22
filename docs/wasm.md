# Embed Apogee

Build the import-free module with `mise run wasm`. Load `build/apogee.wasm` as bytes. The engine keeps each position in a caller-owned array, so two pilots can share an instance without sharing a clock. A tick lasts 20 milliseconds. All functions are synchronous.

```js
const e = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
const count = e.frame_words()
const address = e.blood_alloc(count * 8, 8)
const input = e.blood_alloc(18000, 8)
const frame = new Float64Array(e.memory.buffer, address, count)
const tape = new Uint8Array(e.memory.buffer, input, 18000)
tape.fill(16, 0, 50)
tape.fill(1, 50, 830)
tape.fill(2, 830, 1000)
tape.fill(32, 1000, 1232)
if (e.flight(27, 0, input, 830, address, count)) throw Error("Cannot start")
if (e.advance_flight(address, count, input + 830, 402)) throw Error("Cannot fly")
console.log(frame[3], frame[4], frame[59])
```

This prints 1232, 1 and 526. Make the allocations before constructing typed views. Rebind views after any growth of the linear memory. Use disjoint, aligned buffers. Pointers are byte addresses, lengths count elements. A row is an array of 80 little-endian 64-bit floats. A tape is an array of [input bytes](engine.md), one per tick.

## Replay and fly

* `flight(seed, job, tape, length, row, count)` starts at Spar Quay and runs up to the first result. A zero-length tape starts a new job.
* `advance_flight(row, count, tape, length)` continues the row in place. The number of controls consumed is the change in slot 3. A finished job remains unchanged, even if the input continues.
* `export_flight(seed, job, tape, length, file, capacity)` returns a byte count. Provide up to 54,012 bytes. Pass only the controls through slot 3. An invalid tape, trailing controls after the end or insufficient capacity return zero.
* `import_flight(file, length, tape, capacity, row, count)` checks the file and replays its contents before writing either destination. Use slot 3 for the decoded tape length.

With the exception of `export_flight` and size queries, zero means success. Errors 1, 2, 3 and 5 indicate an out-of-range request, a short buffer, a malformed frame or a bad log. A rejected control at one-based tick N returns `256*N + 4`. Input errors leave outputs intact.

Use rows produced by the engine for live stepping. The frame reader checks bounds and structure. Only a replay verifies how the flight reached its current state. Use APG1 files for persistence.

## Read the frame

| Indices | Values in order |
| --- | --- |
| 0–6 | Frame format, seed, job ID, elapsed ticks, result, completed stops, units recharged |
| 7–9 | Aircraft state, pad ID, ticks in flight |
| 10–15 | Position x y z, velocity x y z |
| 16–21 | Heading, yaw rate, bank, pitch, collective, remaining charge |
| 22–24 | Metres flown horizontally, last touchdown ground speed, sink rate |
| 25–54 | Five receipts of six numbers each. Pad, elapsed ticks, radial error, ground speed, sink, quality |
| 55–59 | Destination, payload fraction, bonus time in ticks, limit in ticks, score |
| 60–64 | Ground clearance, ground speed, nearest pad, destination range, signed angle to target in radians |
| 65–69 | Heading and bearing in degrees, destination altitude, required change in elevation, inside target circle |
| 70–75 | Up to five destination IDs followed by their count |
| 76–79 | Nearest pad distance, charger available here, battery percent, seconds left |

Six means no pad. Position uses x east, y elevation, z south. Angles in the primary state are radians. Receipts and routes can have unused entries. Respect the counts in slots 5 and 75.

## Survey

`stations(seed, output, 24)` returns six groups of x, y, z and a charger flag. `segment(seed, x, y, z, u, v, w, output, 12)` tests the straight path connecting two points. Its 12 doubles give a hit flag, contact fraction, point x y z, ground height, slope in x and z, fraction at nearest approach, minimum clearance, water flag and interval count. Use the same limits as the [command line probes](engine.md).

## Plan a corridor

`flight_path(row, count, destination, output, 270)` computes a [clearance profile](engine.md) from the current position to any landing ground, using the current payload. The first ten doubles give the waypoint count, length, half-width, highest surface, spacing, climb gradient, descent gradient, clearance margin, unit direction x and unit direction z. Each following group of four holds waypoint x, recommended elevation, z and the local floor. Read only the indicated number of waypoints.

## Ask for a control tape

`guide_flight(row, count, legs, output, capacity)` flies one to five deliveries in a copy of a live frame. It returns a byte count and writes one input mask per tick. The underlying row never changes. A zero return leaves the destination alone and means an invalid request, insufficient capacity or an unsuccessful demonstration. Provide 18,000 bytes for the longest possible run. Advance through the resulting bytes with `advance_flight`. Discard the unused suffix when a pilot intervenes. Request a fresh plan from the new live position.

Guidance anticipates yaw response and the time needed to brake. It selects a loaded climb profile, slows before the pad and reserves enough charge for a chain of stops without chargers. This is a steering heuristic. A refusal does not establish that the job is impossible.

## Check a manoeuvre

`forecast(row, count, mask, output, 20)` evaluates a held chord for three seconds and a brake for up to 4.5 seconds. Each projection stops upon a delivery or a final result. The brake also stops at less than 0.5 m/s. The input row remains unchanged.

| Indices | Values |
| --- | --- |
| 0 | Advice ID |
| 1–8 | Held chord ticks, x, y, z, speed, craft state, pad, result |
| 9–13 | Brake ticks, x, y, z, speed |
| 14–19 | Horizontal brake distance, distance from brake endpoint to destination, closing speed, stopped flag, brake craft state and result |

Advice IDs in order from zero are cruise, launch, charge, left, right, brake, descend, hard landing, terrain, water, range limit, low charge, climb and flight ended. The endpoint can be a predicted crash. Read the projected states before treating a distance as a safe stop.

## Project the world

`camera_rig(row, count, mode, aspect, swing, tilt, zoom, output, 60)` prepares 60 **32-bit floats**. Modes 0 through 3 are chase, nose, orbit and overhead. Use viewport width divided by height for aspect (0.2 to 6), radians for swing and tilt, and 0.5 to 2 for zoom. The default chase uses 0, 0 and 1 for the last three controls. A terrain probe raises the eye if a slope blocks the subject.

Offsets 0 and 16 contain column-major world transforms for the camera and craft respectively. The columns are right, up, back and position. Both look along local negative z. Transform the difference between a world point and the eye by the transpose of the camera rotation. Perspective uses the horizontal and vertical half-angle tangents at 32 and 33. Near and far distances are at 34 and 35.

Offsets 36–53 are six triples of normalized screen x and y and signed depth for the landing pads. The origin is top left. Positive depth faces the viewer. Offsets 54 and 57 hold the same projections for the courier and an elevated destination marker. A point behind the camera retains its directional offsets for edge indicators. Run `mise run test-camera` to check the projections independently.

Use `pilot_rig(row, count, mode, aspect, swing, tilt, zoom, inset, out, 60)` for a playable chase view. Set inset to the fraction of screen height covered by the controls, between 0 and 0.5. The camera lifts as the aircraft slows near its scheduled pad and eases down again at touchdown. Nose, orbit and atlas views match `camera_rig`. The two functions share the same matrix and projection layout.

## Draw a landscape

Allocate `landscape_words()` floats and call `landscape(seed, buffer, length)`. The return value counts **32-bit floats written**. Zero indicates bad input. Divide the count by six for the vertex count. Vertices are ordered in unindexed triangles with x, y, z, a packed 24-bit RGB colour, a material ID and an auxiliary float. Each colour is an exact integer stored as a float.

Material 0 is the collision mesh. Material 1 is the lake sheet. Its final float stores signed water depth relative to the terrain vertex below or above it. Interpolate this value across each triangle to shade the shore. A depth buffer hides submerged ground and the dry portions of the lake sheet. Material 2 forms three rings of mountains beyond the playable area. Its last float is the band number. Run `mise run test-landscape` to compare all ground faces to the OBJ export.

## Draw the courier

`courier(row, count, seconds, buffer, length)` emits the same six-float triangle format in aircraft-local metres. Reserve `courier_words()` floats and use only the count returned. Material 3 is enamel or metal, 4 is luminous and 5 is canopy glass. The skids sit at y = 0. The aircraft points toward negative z and spans 12.89 metres across the wing lights.

Use the second matrix from `camera_rig` to place the aircraft in world coordinates. Elapsed animation seconds turn the fans and pulse the anti-collision lamp. The frame determines cargo size and motor state. Use a constant time to freeze motion and skip the airframe in nose view. Run `mise run test-courier` for dimension, blade, cargo and stopped-motor checks.

## Airfields and the tree line

Allocate a shared scratch buffer for `landscape_words()`, `settlement_words()`, `forest_words()` and `courier_words()` using the largest value times four bytes. Upload the returned word counts from `settlements(seed, ptr, count)` and `forest(seed, ptr, count)` as separate static batches before reusing that storage. Build both only when the chart changes. Material 8 is the moving part of each windsock. Its detail value identifies the field. Rotate the windsock around its mast using the corresponding pair of axes from `atmosphere`.

The outer gold ring is the 46 m landing boundary. Lights sit outside it. Tall structures, mixed conifers and larches are visual landmarks. Only the terrain and water participate in contact. The windsocks add motion in the calm flight model. Run `mise run test-fields` to check clearances and place sample trunks against vertical traces.

## Landing display

Call `hand_controls(buttons)` before passing live keyboard or pointer input to the engine. A brake overrides forward and reverse, opposing buttons on each other axis cancel, and an unknown high bit releases everything. The stricter command parser and replay validator still reject illegal combinations.

`deck(row, count, mask, output, 24)` computes the following doubles without changing the flight.

| Indices | Values |
| --- | --- |
| 0 | Advice ID as in `forecast` |
| 1–4 | Courier x and z, brake endpoint x and z relative to the pad in radii |
| 5–7 | Speed, sink rate and absolute bank as fractions of the landing limits |
| 8–10 | Brake distance, predicted radial error and closing speed |
| 11–13 | Brake ends safely inside, within landing limits now, airborne with no power |
| 14–17 | Suggested charge percentage, seconds of top-up, metres to ceiling, metres to nearest edge |
| 18–21 | Safe stop in forecast, seconds of braking, held craft state, held seconds |
| 22–23 | Suggested button mask and urgency flag |

Draw a circle centred on the destination. Positive x points right and positive z points down with the nose up. A radius of one represents 46 metres. The same transform applies to both dots. Check the stop flag before relying on a projected endpoint. A green reticle means the aircraft currently meets the limits and braking should stop it inside the circle. Pilots still need to hold position while descending.

`mise run run -- bulletin` emits JSON with names, notices, ordered field IDs for each job, callouts, limits and file sizes. Use `mise run test-deck` to compare the exported panel with the CLI and independent braking runs.

## Scenic flights and guidance

`postcard(seed, seconds, aspect, out, 60)` fills the same two matrices, lens and projections as `camera_rig` for a flyby above the lake. Time is purely visual. Keep the selected job’s live frame for the cargo and controls. The flyby leaves the left side free on wide screens and space below the aircraft in portrait.

`clouds(seed, ptr, cloud_words())` returns the number of floats written to a static batch. Move material 7 slowly along x using the auxiliary phase. Its cloud bases sit above the flight ceiling.

`waymarks(row, count, seconds, path, ptr, mark_words())` draws a sweeping ring and a marker above the current target. The floating marker disappears in the last 105 metres. Set path to 1 to add paired chevrons to the sides of the planned corridor from the previous scheduled stop. They shrink near the aircraft, leave room for the rings and clear the final approach. Set it to 0 for the target alone. The function returns zero for finished flights and bad requests. These landmarks describe the filed route, which stays put when a pilot detours. `flight_path` still computes from the actual position.

`mise run test-scene` projects the courier at 720 preview camera positions and follows a five-stop route through the moving beacons.

## Sample moving air

`sample_air(seed, sky, tick, x, y, z, output, 12)` returns a local reading at a world position. Use a sky from 0 to 3, a tick from 0 to 18,000 and a position between ground and ceiling. The 12 doubles give the velocity x, y, z in m/s, horizontal speed, bearing toward motion, gust strength, exposure, haze, snow, rain, dusk and the ground height. Factors from strength through dusk lie between 0 and 1.

The practice CSV appends the three wind velocity components applied during each step. The initial row reports zero. The craft senses the air at the start of the step, then updates its velocity and sweeps a movement segment. The brake damps horizontal ground velocity. `mise run test-wind` checks the force balance from the reported controls and verifies the last partial step of seven hill strikes.

## Wind instrument and moving weather

`atmosphere(row, 80, readings, 40)` fills 40 doubles. The first 12 words are the current local wind sample. The next four give the heading correction in degrees, recommended compass bearing at cruise, horizontal speed and direction 48 metres above the skids. The upper reading stops at the ceiling. At a sheltered pad it shows the air ahead of a climb. For each of the six stations the last 24 words hold mast x, mast z and a unit direction x, z. Use that direction for the local positive x axis of the sock. In clear weather all six point east.

`precipitation(row, 80, rig, 60, seconds, output, storm_words())` fills 32-bit floats in the same format as the terrain. Use the same camera as the main view. The return value is a word count, zero in clear weather, a dry crosswind or on invalid input. Draw material 9 as snow and 10 as rain. The sixth float of each vertex gives opacity. Use ordinary alpha blending with depth testing and disable depth writes for this layer. In replay, pass the elapsed ticks divided by 50 as seconds.

Particles occupy a periodic 120-metre cube in world space with the nearest copy of each particle selected for the camera. Particle positions use the prevailing airflow and local wind tilts rain streaks. Opacity falls to zero before a particle wraps. `mise run test-atmosphere` checks the headings against ground velocities and projects the triangle centres back through the camera at three aspect ratios.

## Score sky stamps

Keep an optional stamp array next to each flight row. Allocate `stamp_words()` doubles, currently 170. `trial_flight(seed, job, tape, length, row, 80, book, 170)` reconstructs both arrays from a control tape. Use this for a new flight, seeking or after importing an APG1 file. Use `advance_trial(row, 80, book, 170, more, count)` to continue. The regular flight row and delivery score match an ordinary flight.

| Book slots | Values |
| --- | --- |
| 0–4 | Format 1, chart, job, elapsed ticks, completed stops |
| 5–9 | Ring count, crossings so far, hits, stamp points, badge index in the bulletin |
| 10–15 | Next ring on this leg, horizontal range, bearing, height to climb, lateral displacement to the right, distance to its plane |
| 16–19 | Current position x, y, z and delivery result |
| 20–169 | Up to fifteen entries of ten words each |

Slot 10 is 1 when a ring is due on this leg. Otherwise slots 10 to 15 are zero, including on the approach after the third ring. At offset `20 + 10*i` read the centre x, y, z, forward axis x and z, radius, fractional tick of crossing, rightward error, height error and points. A zero tick marks a pending ring. A positive tick with no points marks a miss. Unused entries are zero.

The book caches the filed course. Keep it together with its own flight frame. Validation checks matching clocks, identifiers, positions, receipt order, geometry bounds and scoring totals. It cannot prove a flight's history. Recreate results from controls before comparing records. Malformed pairs or inputs leave both arrays untouched.

`mise run test-trials` measures crossings between consecutive ordinary flight frames and independently scores them. It compares with native reports, incremental trials, full replays and vertical probes around each rim.

## Render the post rings

`ring_mesh(row, 80, book, 170, output, ring_words())` returns the number of 32-bit floats written, or zero when no marks remain, the state is invalid or the output is too small. Draw as a world-space triangle list. Material 11 is the ring and carries its zero-based index as detail. Material 12 is a burst of coloured paper with normalized age in the detail channel. Both can use unlit vertex colours with mild haze.

A winged striped hoop leads the leg. Dashed hoops show the next two openings. The inner edge is tangent to the scoring circle. The front and back faces of the lead ring sit 85 centimetres from the crossing plane. Each burst lasts 0.65 seconds. Use `mise run test-rings` to check aperture sizes and active-leg selection.

## Racing a completed log

Keep a separate frame and stamp array for the rival at the finish. Reconstruct them once with `trial_flight` using the complete rival tape. To display a scorecard, call `race_card(row, 80, book, 170, finish, 80, record, 170, output, race_words())`. The four input arrays are read only. The output has 148 doubles. Both flights need matching job and chart numbers. A failed or partial rival is rejected. A failed or partial player is allowed.

| Slot | Value |
| --- | --- |
| 0 | Race in progress (0), win (1), loss (2), tie (3) or did not finish (4) |
| 1 | Number of splits reached by the player |
| 2–4 | Rival finish time in ms, delivery score, stamp points |
| 5–7 | Next leg, gate and milliseconds until the rival reaches it, all zero after a finish or loss |
| 8–147 | Up to twenty splits, seven doubles each. Unused rows are zero |

Each split holds leg and gate, player and rival arrival times in ms, overall time difference, sector time difference and cumulative stamp difference. Legs and gates count from one. The fourth gate is a delivery. Passing outside a rim still records a time. Each crossing time is rounded to the nearest millisecond before subtraction. Negative time differences favour the player. A positive stamp difference favours the player. A win requires a successful delivery in fewer ticks than the rival.

Use a third, independent frame for the moving rival. Replay its inputs up to the current player tick or its own finish, whichever comes first. This copy can use `flight` and `advance_flight` because the stamp book at the finish is already available. On a seek, rebuild both moving frames. Keep the two tapes in separate memory, particularly when branching from a replay.

Call `ghost_pose(row, 80, movingRival, 80, camera, 60, pose, 24)` after placing the camera. The output has 24 single-precision floats. Slots 0–15 are the rival body matrix. Slots 16–18 give projected position and depth in the player camera. Slot 19 is distance in metres. Slots 20–22 give position relative to the player in metres right, up and ahead, using heading alone. Slot 23 holds opacity, which fades near the courier, near the eye, and far away. A rival between the chase camera and the player fades along the sightline. A parked rival at the finish remains available for timing and has zero opacity.

To restore a local race, first import the player's APG1 log. Then call `restore_rival(row, 80, rivalBytes, count, tape, capacity, finish, 80, record, 170)` using the second APG1 log. This validates the entire file against the chart and job before installing the rival controls and completed trial. Slot 3 of the finish row holds the rival tape length. The player row is read only. A damaged, incomplete or mismatched rival returns error 5 without overwriting the tape or scorecard. You can continue the player flight alone.

Run `mise run test-races` to check split times against native races, the camera transforms against independent projection and the results after a series of seeks.

## Flight radio

Use `sound_panel(row, 80, book, 170, since, mask, out, sound_words())` to sample post-office calls and the environmental sound mix. Pass the tick just before the most recent batch and the final control mask. On a seek set `since` to the new tick to skip earlier calls. A future tick, conflicting controls or a mismatched stamp book is rejected before any output changes.

The first of 26 doubles is a cue number or zero for no call. A reading gives one call. An ending takes priority over a delivery, then a deadline warning, the last ring and takeoff. To collect every call over a long replay, read once per tick or use `radio --json` with the same tape.

Slot 1 gives the layer count. Each of six channels occupies four doubles from slot 2 onward, in the order voice number, linear gain, playback rate, stereo pan. A negative pan favours the left. The two fan channels share a waveform but turn at slightly different rates. The other four carry relative airflow, downwash near the ground, rainfall and a charging hum. Ramp changes at playback to keep rotor phase continuous.

For live guidance use `flight_audio(row, 80, book, 170, display, 24, since, mask, rate, dial, 9, out, 26)` instead. Supply the latest `deck` reading and the same controls used by `sound_panel`. Keep nine writable doubles in `dial` for each listener. Zero them at the start and after rebuilding a flight. Pass the current tick as `since` once to prime the listener without announcing old events.

The call uses the same mix format. At rate 1 the radio can also announce entry into a braking window, landing alignment or danger, with danger taking priority. It reads flags 11, 12 and 23 from the display. Each warning has its own two-second lockout. Ordinary radio events take precedence and the listener does not queue missed calls. At rates 4 and 12 only deliveries and endings sound. Invalid rates, display flags or listener state leave both output buffers unchanged.

## Sound bank

Use `sample_rate()` and `voice_frames(id)` to allocate one mono buffer per voice. A zero length means an unknown voice. `voice_pcm(id, start, out, length)` writes 32-bit samples from any offset, with no phase state. Length counts samples. An out-of-range start or ID returns error 1. A slice crossing the end returns error 2 and leaves the buffer intact. Play or loop the full buffer at its own rate, currently 24,000 Hz.

| Voice | Sound |
| --- | --- |
| 1–5 | Impeller, airflow, near-ground wash, shower, charger |
| 6 | First climb |
| 7–9 | Ordinary stamp, centre stamp of 95 points or more, missed ring |
| 10–12 | Intermediate delivery, final delivery, Gold finish |
| 13–15 | Impact, water strike, range or time limit or stranded aircraft |
| 16 | Ten seconds remaining |
| 17 | Radio ready |
| 18 | Inside braking range |
| 19 | Aligned over the pad |
| 20 | Urgent approach warning |

Voices 1–5 are periodic. Start them once and ramp their playback rates and gains from the mix. Treat the other voices as single shots. The separate native `voice ID FILE` command emits the same samples as signed 16-bit little-endian PCM using the range −32767 to 32767.
