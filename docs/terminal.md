# Apogee in a terminal

`apogee` flies the same jobs on the same charts as the game, without pictures. `apogee --help` lists all commands, and `apogee post --help` explains one of them. Most take `--chart N` for another range (27 if you say nothing) and `--json` for programs.

## Scripts

A flight is a run of keys and ticks, 50 ticks to the second. `r50w780s170f260` rises for one second, flies ahead for 15.6, brakes and lowers.

| Key | Meaning | Key | Meaning |
| --- | --- | --- | --- |
| `w` | Thrust | `a`, `d` | Turn left, right |
| `s` | Brake, or charge on a pad | `r`, `f` | Rise, lower |
| `x` | Reverse | `.` | Hands off |

Hold several keys with `wr30`. Spaces are allowed inside quotes. A script lasts at most six minutes.

## Fly and score

```console
$ apogee post signed-and-sealed r50w780s170f260rd50d51s40w780s170f260 | tail -1
Score 891 points
$ apogee stamps first-ferry r75w780s170f320
Sky stamps   First ferry   3/3 collected   300 points   Gold
To Lark Island
  Ring 1   100/100   7817 ms   Right 0 m   High 0 m
  Ring 2   100/100   11526 ms   Right 0 m   High 0 m
  Ring 3   100/100   15073 ms   Right 0 m   High 0 m
$ apogee director first-ferry --script
sr60wr56w12wf119w579wf9sf73s7sf229
```

`jobs` lists the seven jobs. `stamps` with a job and no script lists its rings. `director` lets the autopilot fly. `radio` prints the radio calls of a flight. `fly` leaves Spar Quay without a job: try `apogee fly r130.250 --sky crosswind` and see how far the wind carries you. With `--csv` it prints every tick.

## Race

```sh
apogee race first-ferry r50w780s170f260 director
apogee save quick.apg first-ferry r50w780s170f260
apogee race first-ferry director @quick.apg
```

Each side is a script, a log with `@` in front, or `director`. A log has to be from the same job and chart, and the second one has to finish the job. Negative times mean that the first pilot gained, positive stamps that they aimed better.

## The cockpit

`apogee cockpit first-ferry` is a prompt. Time stands still until you enter keys, so you can think. `check w` shows where three seconds of thrust would take you, `auto` flies the next leg, `undo` takes the last keys back, `back 50` rewinds a second and `save ferry.apg` keeps the flight. `help` lists the rest.

## Flight logs

The game and the program share `.apg` files. `save` never writes over a file.

```sh
apogee save inbound.apg first-ferry r50w780
apogee load inbound.apg --script
apogee load inbound.apg s170f260
apogee resume inbound.apg
```

`load` reads a log and flies on with the keys you add. `resume` opens the cockpit at its end.

## Plan

```console
$ apogee clearance ash-crane old-chime 5
Ash Crane to Old Chime    /    5 m above both pads
Minimum clearance -6 m at 1234 m along the leg (76 intervals)
First contact with ground after 1203 m. Add 6 m to clear the crossing.
$ apogee forecast first-ferry r50w780 w
Brake for the pad
Holding w for 150 ticks reaches east 0, north -377, elevation 142 m.
Stop after 100 m, 2 m from Lark Island.
$ apogee wind squall old-chime 120 90
Evening squall at Old Chime   +120 s   90 m over field
Speed 24 m/s toward 149 degrees   Vertical 0 m/s
```

| Command | Answers |
| --- | --- |
| `map`, `pads` | What does this chart look like, and where are the six pads? |
| `profile FROM TO` | How high is the ground between two pads? `--csv` prints samples |
| `clearance FROM TO METRES` | Does a straight line that far above both pads touch the ground? |
| `route FROM TO` | How high should I fly to stay 42 metres above the ground? |
| `briefing JOB [SCRIPT]` | What wind is ahead on the next leg? `--delay 15` waits on the pad |
| `wind SKY PAD SECONDS METRES` | What wind is there, then, that high? Directions are where the air goes |
| `forecast JOB SCRIPT KEYS` | Where am I after three more seconds, or if I brake? |
| `approach JOB SCRIPT KEYS` | What does the landing display say? |

## Export

`apogee mesh > kitefall.obj` writes the terrain as a Wavefront mesh: a grid of 121 by 121 heights, two triangles for the lake and a point for each pad. `apogee voice centre-stamp ring.wav` writes one of the twenty sounds as a mono WAV file with 24,000 samples a second. The five loops last two seconds.
