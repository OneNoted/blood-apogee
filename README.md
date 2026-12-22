# Apogee

Pilot's charts for the mountain post in the Kitefall Range. A sheltered lake lies between the mail sheds at Spar Quay and the weather bell at Old Chime. Six landing grounds serve the basin. Apogee builds the landscape, measures crossings and exports elevation profiles in Blood.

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
mise run run -- profile 27 0 1 --csv
```

Choose a seed from 0 to 65535. Each chart spans 4.8 km. North is up. The symbols run from lake (~) through low ground (. :) to the highest peaks (^ #). Digits mark the closest printed cells to the landing grounds. Use `pads` for their exact positions.

The first crossing on every chart is 960 metres north from Spar Quay to Lark Island. On chart 27 the run from Ash Crane to Old Chime is 1,375 metres on a bearing of 82 degrees. The highest sample is 433 metres.

## Use the terrain

Call `reach(seed)` to build a region. A point has x east, y elevation, z south in metres. The CSV and pilot's directory print northing, the negative of z. The lake surface is at 24 metres. Valid x and z positions run from −2400 to 2400 inclusive.

Query `node(region, i, j)` for a bed elevation with grid indices 0 through 120. The 40-metre cells split along their northwest to southeast diagonal. `surface(region, x, z)` returns height, slopes and a water flag. It clamps outside queries to the edge. Call `in_bounds(x, z)` separately to test the boundary.

`transect(region, from, to)` samples the direct line between two pad IDs at intervals up to 20 metres. The summary rounds peak samples upward. CSV values round to the nearest metre. Narrow terrain features between samples can be higher. These charts describe a fictional landscape.

## Check a direct crossing

`clearance 27 3 4 5` joins points five metres above each strip. On the way to Old Chime the rising track clips a slope after 1,203 metres. With eleven metres above both strips the line clears the ground.

`sweep(region, p, q)` traverses cell edges and the diagonal dividing each pair of terrain triangles. Its result gives the first contact time as a fraction of the segment, and the lowest clearance anywhere along the line. A graze is a hit. For repeated queries on the same chart, use `sweep_cached(region, mut cell, p, q)` with a `Cell {}` initialized once. Both endpoints must lie inside the chart. The query tracks a single point, so allow room for wings and landing gear.
