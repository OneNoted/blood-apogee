# The engine

The package in `engine/` holds the whole simulation. It reads no files and no clock. Use it from another Blood project:

```sh
blood pkg add https://github.com/OneNoted/blood-apogee --branch main --path engine --name apogee
```

```blood
namespace crossing

pub fn main() -> u8 needs { std.sys.Stdio } {
    let flight = apogee.Flight.new(27, .FirstFerry)
    let .Some(tape) = flight.direct(1) else { return 1 }
    flight.fly(tape)
    let report = flight.stamp_report()
    std.sys.Stdio.eprintln("${flight.score()} points, ${report.hits} rings, ${flight.clock} ticks")
    0
}
```

This prints `523 points, 3 rings, 1144 ticks`.

| Folder | What is in it |
| --- | --- |
| [space](../engine/space) | Vectors, poses, interpolation |
| [land](../engine/land) | Chart, terrain, sweeps, pads, wind |
| [craft](../engine/craft) | Controls, scripts, the aircraft |
| [post](../engine/post) | Jobs, flights, stamps, races, recordings, the cockpit with replay and rewind |
| [pilot](../engine/pilot) | Corridors, autopilot, forecasts, landing display, briefings |
| [scene](../engine/scene) | Models as triangles, cameras |
| [sound](../engine/sound) | Mixer, radio calls, synthesizer |

## Space and time

x points east, y up and z south, in metres. A chart is a square from −2400 to 2400 on both axes, and the lake lies at 24 metres. Angles are radians, clockwise from north. One tick is 20 milliseconds.

## Terrain

`Chart.survey(seed)` places the six pads. A seed has 16 bits and the dice count modulo 65521, so charts 65521 to 65535 repeat 0 to 14. `Chart.height(i, j)` computes one of 121 by 121 grid points. Cells are 40 metres wide and split from northwest to southeast into two triangles. `Chart.ground(x, z)` gives the height and slope at any point, and `Ground.height` includes the lake.

`Terrain.sweep(from, to)` follows a straight path from one grid line to the next. Between two lines the distance above a triangle changes linearly, so the first contact and the lowest clearance are exact, not sampled. A graze is a contact. The path is a point: leave room for wings.

## Flight

`Flight.new(seed, job)` puts an aircraft on Spar Quay, and `Flight.tick(controls)` moves everything by one tick: aircraft, wind, battery, rings, deliveries and the end of the job. `Flight.replay(seed, job, tape)` does it for a whole recording. The state cannot contradict itself: `Status` is `Docked` on a pad, `Flying` or `Lost` with a cause, and a flight that is over has an `Ending`.

`Craft.step` turns bank into a curve and fan tilt into thrust, with linear and quadratic drag against the moving air. It slows a descent near the ground. The aircraft is one point in the middle of the skids, and its path in each tick is swept against terrain, lake and ceiling.

`Cockpit` adds what a player needs: a tape, seeking, taking over, the autopilot’s plan and a rival.

## Wind

`Chart.wind(sky, tick, point)` depends on nothing else, so pausing or replaying meets the same gust. It adds a long wave along the valley, a faster one that changes with height, and a slow front. The first 29 metres above the ground are sheltered.

## Planning

`Corridor.plan(chart, from, to, load)` divides a leg into sections of at most 120 metres, 25 metres to each side, and finds the highest ground in each. It stays 42 metres above that. It climbs at most 0.205 metres per metre, or 0.165 with a full load, and descends at most 0.135. `Flight.direct(legs)` flies these corridors in a copy of the flight and answers with the keys, or with nothing if it does not arrive.

`Flight.look_ahead(controls)` holds some controls for three seconds in one copy and brakes in another. `Flight.approach` turns that into the landing display.

## Rings and races

`Ring.cross(from, to, tick)` finds where a step passes the plane of a ring from behind, with the fraction of the tick. Points fall from 100 to 20 with the square of the distance. `Race.compare(pilot, rival)` refuses flights on different charts or jobs, and a rival that did not deliver everything. A split has the time gap in milliseconds, negative when the pilot leads.

## Flight logs

An `.apg` file has 12 bytes and then 3 for each change of keys. Numbers are little-endian.

| Offset | Size | Content |
| --- | --- | --- |
| 0 | 4 | `APG1` |
| 4 | 2 | Chart |
| 6 | 1 | Job, 0 to 6 |
| 7 | 1 | 0 |
| 8 | 2 | Ticks in total |
| 10 | 2 | Checksum |
| 12 | 1 | Keys: 1 thrust, 2 brake, 4 left, 8 right, 16 rise, 32 lower, 64 reverse |
| 13 | 2 | Ticks to hold them, at least 1 |

The checksum starts at 1 and becomes `(257 * sum + byte) % 65521` for each byte except its own two. It finds damage, not forgery. `Recording.decode` also refuses unknown or opposite keys, equal neighbours, wrong totals and flights longer than the job, and `Recording.fly` refuses keys after the end. Logs of all earlier versions still fly.

## Sound

`Flight.sound(controls)` gives six looping channels with gain, rate and pan. `Flight.radio_call(since)` gives the call for what happened after a tick. `Voice.sample(at)` computes one sample.
