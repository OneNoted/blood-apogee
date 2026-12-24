# Embed Apogee

`mise run wasm` builds `build/apogee.wasm`, a module without imports. It keeps each game behind a handle, so several pilots can share one instance. A tick is 20 milliseconds and every call returns at once.

```js
const { exports: e } = new WebAssembly.Instance(new WebAssembly.Module(bytes))
const size = 1 << 20
const buffer = e.blood_alloc(size, 16)
const read = count => JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, buffer, count)))
const game = e.new_game()
e.take_off(game, 27, 0)
e.fly(game, 50, 16)
e.fly(game, 780, 1)
e.fly(game, 170, 2)
e.fly(game, 260, 32)
const { flight } = read(e.report(game, buffer, size))
console.log(flight.clock, flight.ending, flight.score)
```

This prints `1232 Delivered 526`. A handle is a BigInt. Calls answer 0 when they refuse, for example for an ended game, an unknown chart or a damaged log, and leave the game as it was. Buffers are an address and a number of elements. Make a new typed array after every call, because the memory can grow.

## Describe

`handbook(buffer, size)` writes JSON with everything a page has to name: `jobs`, `fields`, `advice`, `endings`, `losses`, `badges`, and the order of `views`, `models`, `materials` and `voices`, whose positions are the numbers below. `rig` lists the parts of a camera with their place and size.

`report(game, buffer, size)` writes the state of a game as JSON: the `flight` with its `craft`, `navigation`, `receipts` and `stamps`, the landing `approach`, the `breeze`, and the `rival` of a race. Both return the length in bytes. If that is more than `size`, call again with a larger buffer. The program prints the same `flight` object with `--json`.

## Fly

| Call | What it does |
| --- | --- |
| `read_script(text, length, buffer, size)` | Turn a [script](terminal.md#scripts) in UTF-8 into JSON: `runs` with `keys`, `buttons` and `ticks` for `fly`, or a `problem` in words |
| `new_game()`, `end_game(game)` | Open and close a game |
| `take_off(game, chart, job)` | Start a job on a chart from 0 to 65535 |
| `fly(game, ticks, buttons)` | Hold [keys](engine.md#flight-logs), as the sum of their numbers, for some ticks. Opposite buttons cancel and the brake wins |
| `guide(game, legs)` | Plan the next deliveries. `fly` follows the plan until it ends |
| `take_over(game)` | Drop the plan and everything recorded after this moment |
| `seek(game, tick)`, `replay(game, ticks)` | Jump within the recording and play it on |
| `restart(game)` | Start the same job again and keep the rival |
| `save_log(game, buffer, size)`, `open_log(game, data, length)` | Write and read [flight logs](engine.md#flight-logs) |
| `challenge(game)` | Race the flight that was just completed |
| `open_rival(game, data, length)`, `save_rival(game, buffer, size)` | Race a log from elsewhere and store it |

## Draw

`look(game, view, aspect, yaw, tilt, zoom, inset, seconds, floats, count)` places the camera and writes the rig as 32-bit floats: matrices for the eye, the courier and the ghost, the lens, the weather, the windsocks and the screen positions of pads, courier and beacon. Aspect lies between 0.2 and 6, zoom between 0.5 and 2, and inset, the share of the screen under the controls, between 0 and 0.5.

`build(game, model, seconds)` returns the number of vertices of a model. `vertices(game, buffer, count)` copies them, six 32-bit floats each: x, y, z, a 24-bit colour, the material and a detail. Three vertices make a triangle. Landscape, towns, forest and clouds change only with the chart. The rest changes with the flight.

## Listen

`listen(game, fast, doubles, 25)` writes the number of a radio call, or −1, and then voice, gain, rate and pan for six looping channels. A `fast` replay only calls deliveries and endings. `tune(game)` skips everything up to now. `voice(number, floats, count)` writes a voice as mono samples at the `sample_rate` of the handbook and returns its full length.
