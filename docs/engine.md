# Working with the Kitefall engine

## Coordinates

Build a region with `reach(seed)` using an integer from 0 to 65535. The x axis points east, y up and z south. All positions are in metres. The horizontal domain is the closed square from −2400 to +2400 on each axis. Heading is zero facing north and increases to the right in radians. A positive roll lowers the right wing. Positive pitch tilts the fans forward.

The pickup and delivery points are in `region.pads`. Each pad has a 46-metre landing radius. The sampled ground stays level across the full pad. On the way down, `surface` includes the lake. For an underwater survey read the underlying `bed` field.

## Mesh and segment probes

```sh
mise run run -- mesh 27 > kitefall.obj
mise run run -- pads 27 --json
mise run run -- probe 27 -820 360 -1320 585 430 -1560
```

The Wavefront file has a 121 × 121 grid of elevations, 28,800 terrain triangles and two lake triangles. The full water plane at 24 metres passes below the hills. Each `pad_N` group references one terrain vertex as a point. Normals point up. Grid cells split from northwest to southeast.

The probe accepts two integer positions. Horizontal coordinates must fit inside the chart and y must lie between −10000 and 10000. It calls `sweep` and prints JSON. A hit includes tangency and initial overlap. The `point` field gives the moving point at first contact, or at the end if clear. `ground` describes the surface there. The lowest altitude above ground over the entire segment is `clearance`, which can be negative even though the path starts and ends in clear air. Both `t` and `nearest` measure fractions of the segment.

The solver advances from one east, south or diagonal grid line to the next. Within each interval the distance above the triangle plane changes linearly. So does the distance above the lake. The earlier of the two zero crossings gives first contact. The lower of two linear functions takes its minimum at an interval endpoint. This also handles a shoreline inside a triangle.

## Flight

`at_pad(region, id)` initializes a craft. Create a fresh `Cell {}` and pass it to `step(region, mut cell, mut craft, controls, air)` with each new input at 50 Hz. The cell caches the last four terrain heights. Set `Axes.drive`, `turn` and `lift` from −1 to 1. Brake overrides thrust and cancels horizontal drift. `Air.flow` is a velocity in world coordinates. `Air.load` ranges from zero to one.

The flight computer slews yaw rate, bank, fan tilt and collective. Forward motion combines tilt thrust with linear and quadratic drag relative to the air. Banking curves the velocity vector. Collective tends toward hover when lift is released. Near the ground, the controller reduces the requested sink rate. Empty batteries remove power, and the rotor winds down under gravity. Each step integrates position from the average velocity, clips the segment against the chart and ceiling, then tests the remaining path against the terrain and lake. The moving point is the centre of the skid plane. The aircraft states are 0 parked, 1 airborne, 2 terrain, 3 hard landing, 4 water and 5 out of range.

Use `new_post(region, job)` and `post_tick(region, mut cell, mut post, mask)` to run a timed contract. The first landing at the requested pad after takeoff records a receipt. The input masks are in the table below. Call `compatible` before using untrusted input. Post results are 0 active, 1 complete, 2 wrecked, 3 late and 4 stranded.

## APG1 flight log

All multi-byte values are unsigned little-endian integers. The 12-byte header contains the four ASCII bytes APG1, a two-byte chart number, one job byte, a zero byte, a two-byte tick count and a two-byte checksum. Starting at 1, update the checksum as `(257 * sum + byte) % 65521` for every byte in file order except offsets 10 and 11. It detects accidental corruption.

Each following record is one input byte and a two-byte positive repeat count. Identical adjacent records must be combined. Count only simulated frames up to the first result. Each tick can include at most one action per row.

| Action | Masks |
| --- | --- |
| Propulsion | 1 thrust, 2 brake, 64 reverse |
| Steering | 4 left, 8 right |
| Collective | 16 climb, 32 descend |

Zero means neutral. The decoder rejects unknown flags, inconsistent lengths and durations beyond the job limit. `pack_flight` and `unpack_flight` implement the envelope. Replay the decoded tape with `run_post` and reject a count that differs from `post.elapsed`, as the native file reader does. This catches extra input beyond a terminal result.

## Wind and guidance

A delivery takes its weather from `manifest(id).sky`. Jobs 0 through 3 always fly in still air. Jobs 4 through 6 use crosswind, flurries and the evening squall respectively. Weather depends on chart, tick and position. Pause, fast-forward and log transfer preserve exactly the same front. Older readers reject the new job numbers.

Use `wind_at(region, sky, tick, point)` for the local reading. Supply a position between ground and ceiling. The field combines a long valley wave, a faster wave with a vertical gradient and a slowly travelling front. Surface shelter fades out over 29 metres for drift and 40 metres for vertical drafts. The vertical component changes both relative drag and lift. The brake uses the ground frame and damps lateral and forward motion independently.

`crab_angle(p, q, flow, load)` returns a heading correction in radians. It projects the wind onto a horizontal axis pointing to the right of track and turns the nose into the wind to cancel that component at estimated cruise speed. The director recomputes this angle every tick along the approach. At slow speeds, use the brake over the landing circle to arrest drift. Allow extra charge for headwinds and manoeuvring.

## Corridor planning

Use `route(region, start, end, load)` to plan a direct corridor. Each section covers at most 120 metres along track, with 25 metres either side. The half-width contracts when necessary to stay within the chart. The highest point of a clipped triangle lies on the rectangle boundary or at an interior vertex. The planner sweeps all four boundary edges and visits the enclosed grid points to find the full terrain maximum, including water.

At each station along the course the floor is the higher of its two neighbouring section maxima, bounded below by the lower of the two terminal surfaces. Start with a 42-metre margin above these floors. A forward pass limits descent to 0.135 metres per horizontal metre and a reverse pass limits climb to 0.205 at zero load or 0.165 fully laden. Linear interpolation between the resulting recommended elevations clears every section. Call `height_at` with metres flown along the route. The initial climb from the pad and the final descent are separate manoeuvres.

## Sky stamps

`filed_rings(region, manifest(id))` builds three rings per leg at one quarter, half and three quarters of its filed length. Their planes are vertical and face along the route from the previous landing ground. Offsets and radii fit inside the surveyed strip. The lowest rim lies at least ten metres above the highest applicable section floor.

`intersect_ring(gate, p, q, tick)` tests whether a segment starts strictly behind the plane and ends on or ahead of it. Interpolate between the two recorded positions by the fraction of total normal displacement needed to reach the plane. The result is a time in ticks and two signed offsets in metres, right and up. A crossing outside the rim consumes the attempt. A later reverse crossing cannot undo it.

Use `run_trial(region, id, tape)` for a full replay or `trial_tick` to update a post and book in place. Points fall from 100 at the centre to 20 on the rim in proportion to squared distance. Only a completed delivery earns a badge. Even an unranked flight can earn a full delivery score.

## Race clocks

Call `compare_trials(pilot, rival)` with two `Trial` values for the same chart and job. The rival must have completed the route. The returned verdict is 0 for racing, 1 for a win, 2 for a loss, 3 for a tie, 4 for an unsuccessful landing or delivery and 5 for an incompatible pair. Only read the first `count` entries of `marks`.

Legs start at one. Gates 1–3 are ring crossings, including misses, rounded to the nearest millisecond. Gate 4 is the delivery tick. Subtract the rival’s clock from the pilot’s at each mark to get `gap_ms`. Its change since the previous mark gives `sector_ms`, with a negative value indicating a gain. The stamp margin counts points earned up to that mark.

## Listening to a flight

For each tick, save `post.elapsed` before calling `trial_tick`. Pass the updated post, updated book and saved tick to `radio_cue`. A zero result means silence. For a text feed, use `cue_name` with a nonzero result. To play the cue, request its full length with `voice_frames` and render consecutive slices with `voice_pcm`. See the [sound bank](wasm.md#sound-bank) for sample formats and voice numbers.

Call `sound_mix(region, post, mask)` with the latest controls to get six channels. Give each channel an independent looping playhead, even the two fans that share the same source. Over one output sample, advance each playhead by `rate × sample_rate() / output_rate` source samples. Wrap at the end of the buffer. Interpolate between adjacent source samples when the playhead lies between them. Smooth gain and pan changes over several output buffers. Pause the mixer on a seek and re-read the levels when the new flight is ready.
