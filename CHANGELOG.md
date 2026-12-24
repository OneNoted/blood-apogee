# Changes

## 0.8.0

Apogee now builds with Blood itself.

New

- A [page to play on](https://onenoted.github.io/blood-apogee/), with a side view of the first flight that follows a script as you type, and a relief map of the seven jobs.
- `apogee.html` holds the same game in one file for offline use.
- `mise run site` builds the page, and programs for Linux and macOS come with each release.

Changed

- Commands have names for jobs, pads and weather, options and `--help`: `apogee post first-ferry r50w780s170f260`. The chart is `--chart`, 27 by default. The old numbers of jobs, pads and weather still work.
- `brief` is `briefing` with `--delay`, `practice` is `fly --sky`, and `director --tape` is `director --script`.
- The CSV of `fly` has words for keys and status, and always includes the wind. JSON has names for jobs, pads and endings.
- `voice` takes the name of a sound instead of a number.
- `clearance` goes up to 1,100 metres, the ceiling, instead of 1,500.
- A mistake in the arguments still ends with status 2. A flight or file that is refused ends with status 1.
- A log or sound that does not fit on the disk leaves no broken file behind.
- In the game, the call to brake is silent once you hover over the pad.
- The WebAssembly module keeps whole games behind handles and answers in JSON. Its 23 calls replace the 46 of 0.7.0. See the [embedding guide](docs/wasm.md).
- A frame costs the engine less than a third of the time that it took in 0.7.0.

Gone

- The commands `probe` and `bulletin`.

Flight logs and scores are the same as in 0.7.0.

## Earlier versions

- 0.7.0: sound made by the engine, and radio calls for braking, landing and danger.
- 0.6.0: races against a recording, with a blue aircraft and split times.
- 0.5.0: sky stamps, three rings on every leg, with bronze, silver and gold.
- 0.4.0: crosswind, snow and a squall in three more jobs, and wind briefings.
- 0.3.0: the 3D game in a browser, offline in one file.
- 0.2.0: the autopilot, planned altitudes, braking forecasts and a WebAssembly module.
- 0.1.0: charts, the flight model, four jobs, the cockpit prompt and flight logs.
