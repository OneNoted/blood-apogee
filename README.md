# Apogee

A 3D mountain flight game for the browser: fly a small twin-fan aircraft through generated mountains and deliver the mail, in wind, snow and squalls. A terminal program flies, scores and races the same flights as text.

**[Play it in the browser](https://onenoted.github.io/blood-apogee/)** | [Guides](#guides) | [Releases](https://github.com/OneNoted/blood-apogee/releases/latest) | [![CI](https://github.com/OneNoted/blood-apogee/actions/workflows/ci.yml/badge.svg)](https://github.com/OneNoted/blood-apogee/actions/workflows/ci.yml)

[![The orange aircraft from behind, about to pass a striped ring in front of the landing pad and lighthouse of Lark Island, with speed, height and keys along the lower edge](docs/pictures/flight.webp)](https://onenoted.github.io/blood-apogee/)

Hold R to rise, W to fly, S to brake and F to land. It works with a mouse and on a touch screen, too.

## What you can do

- **Fly seven jobs**, from a hop across the lake to a delivery in a squall at dusk. Every chart number from 0 to 65535 makes another mountain range. See the [pilot’s guide](docs/flying.md).
- **Race a recording** of yourself, a friend or the autopilot. A blue aircraft repeats its keys, and every ring shows who is ahead.
- **Hand over the controls.** Press E and the autopilot flies the next leg with the keys that you have. Any key takes over again.
- **Write a flight as text.** `apogee post first-ferry r50w780s170f260` flies it, scores it and gives the same result as the game. See [Apogee in a terminal](docs/terminal.md).
- **Put the engine in your own page.** It is a WebAssembly module of less than 300 KB without imports. See the [embedding guide](docs/wasm.md).

## Install

The [browser version](https://onenoted.github.io/blood-apogee/) needs nothing but WebGL 2. For a computer without a connection, save the game as [one file](https://onenoted.github.io/blood-apogee/apogee.html).

For the terminal, take a program from the [latest release](https://github.com/OneNoted/blood-apogee/releases/latest): `apogee-linux-x86_64.tar.gz`, `apogee-linux-arm64.tar.gz` or `apogee-macos-arm64.tar.gz`.

Or build it. You need Clang and [Blood](https://blood-lang.org):

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
git clone https://github.com/OneNoted/blood-apogee
cd blood-apogee
mkdir -p build && blood build -o build/apogee
export PATH="$PWD/build:$PATH"
```

With [mise](https://mise.jdx.dev), `mise trust` and then `mise run game` packs the browser game into `build/apogee.html`.

## A first session

A script is a run of keys and how long to hold them, 50 ticks to the second. This one rises for a second, flies north for 15.6, brakes and lowers:

```console
$ apogee post first-ferry r50w780s170f260
First ferry    /    Delivered    /    1 of 1 stops
Docked at Lark Island   /   chart 27   /   tick 1232 at 50 Hz
East 0 m   North -482 m   Altitude 120 m   Clearance 0 m
Heading 0   Speed 0 m/s   Climb 0 m/s
Track 958 m   Battery 84%
Elapsed 24640 ms    Limit 70 s    Recharged 0 units
  Lark Island   frame 1232   2 m from centre   86/100
Score 526 points
```

Is the autopilot better?

```console
$ apogee race first-ferry r50w780s170f260 director
First ferry   Chart 27   Lost
Pilot 24640 ms   Rival 22880 ms
Delivery 526/523   Stamps 225/264
To Lark Island
  Ring 1   7317 ms   200 ms ahead   Sector -200 ms   Stamp margin -13
  Ring 2   11026 ms   200 ms ahead   Sector 0 ms   Stamp margin -26
  Ring 3   14573 ms   200 ms ahead   Sector 0 ms   Stamp margin -39
  Landed   24640 ms   1760 ms behind   Sector 1960 ms   Stamp margin -39
```

You were faster in the air and lost on the way down. `apogee cockpit` is a prompt to try again: time stands still until you enter keys, and `undo` takes them back.

## Guides

[Pilot’s guide](docs/flying.md), [Apogee in a terminal](docs/terminal.md), [the engine](docs/engine.md), [embedding it](docs/wasm.md), [changes](CHANGELOG.md)

## How it works

Everything but the page around the canvas is written in [Blood](https://blood-lang.org): terrain, flight, wind, autopilot, cameras, models and sound. The engine moves in ticks of 20 milliseconds, and a function that reads files, a clock or the network would have to say so with `needs`. None of them does. So a flight is only its chart, its job and its keys, and a saved first ferry has 24 bytes.

The types keep a flight honest: an aircraft is `Docked` on a pad, `Flying` or `Lost` with a cause, and nothing else can be written down. A tick allocates no memory, which a `@budget` in a test checks. One frame for the browser, with all its triangles, takes the engine less than 0.1 ms, or about 0.2 ms in snow. JavaScript passes them to WebGL 2.

| Folder | Contents |
| --- | --- |
| [engine](engine) | Terrain, aircraft, jobs, autopilot, models and sound. [What is where](docs/engine.md) |
| [cli](cli) | The terminal program |
| [wasm](wasm) | The module for browsers |
| [web](web), [site](site) | The game’s JavaScript, styles and shaders, the page, and the Blood program that packs them |
| [tests](tests) | Checks in Node: the module against the terminal program, and the game in Chromium |

`mise run test` runs the Blood tests, `mise run test-module` compares 21 flights bit by bit, and `mise run test-game` plays the game.

## Limits

- It is a game, not a trainer. Thrust, drag and battery are simplified, the aircraft is one point to the terrain, and trees and buildings are scenery.
- No gamepad, and no other players: races are against recordings.
- Scores and the last flight stay in one browser. Save a log to keep a flight.
- Blood is pre-alpha, and so is this.

## Close relatives

[Cartograph](https://github.com/OneNoted/blood-cartograph) is a trading game on seven islands with the same idea of replays. [Fulcrum](https://github.com/OneNoted/blood-fulcrum) is a 2D physics engine with a workshop for machines. They belong to a [collection of programs in Blood](https://github.com/OneNoted/blood-transfusions-boogaloo).
