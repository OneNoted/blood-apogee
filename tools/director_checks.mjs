import { strict as assert } from "node:assert"
import { alloc, bytes, e, expand, json, native, read, row, same } from "./engine.mjs"

const live = row(), replay = row(), input = alloc(18000), leg = alloc(18000)
const seeds = [0, 1, 27, 65535, 412, 97]
for (let i = 0; i < 250; i++) seeds.push((i * 13337 + 371) % 65536)
assert.equal(new Set(seeds).size, seeds.length)
const cards = json("bulletin").jobs
assert.deepEqual(cards.map(card=>card.sky), [0,0,0,0,1,2,3])
let jobs = 0, deliveries = 0, ticks = 0, energy = 180, longest = 0
for (const seed of seeds) {
    for (let id = 0; id < cards.length; id++) {
        const tag = "Chart " + seed + " job " + id
        assert.equal(e.flight(seed, id, input, 0, live, 80), 0)
        const n = e.guide_flight(live, 80, 5, input, 18000)
        assert(n, tag)
        assert.equal(read(live)[3], 0)
        assert.equal(e.flight(seed, id, input, n, replay, 80), 0)
        const result = read(replay)
        const stops = result[75]
        assert.equal(result[4], 1, tag)
        assert.equal(result[3], n)
        assert.equal(result[5], stops)
        assert.equal(result[7], 0)
        assert.equal(result[8], result[70 + stops - 1])
        assert.equal(e.guide_flight(replay, 80, 1, leg, 18000), 0)
        if (seed === 27 || seed === 65535) {
            const script = native("director", seed, id, "--tape").trim()
            assert.deepEqual(expand(script), bytes(input, n))
            const report = json("post", seed, id, script, "--json")
            assert.equal(report.score, result[59])
            same(report.post.craft.battery, result[21], "Flight reserve")
        }
        if (jobs < 64) {
            let at = 0
            for (let i = 0; i < stops; i++) {
                const count = e.guide_flight(live, 80, 1, leg, 18000)
                assert(count > 0)
                assert.deepEqual(bytes(leg, count), bytes(input + at, count))
                assert.equal(e.advance_flight(live, 80, leg, count), 0)
                at += count
                assert.equal(read(live)[5], i + 1)
                assert.equal(read(live)[3], result[26 + i * 6])
            }
            assert.deepEqual(read(live), result)
        }
        ticks += n
        energy = Math.min(energy, result[21])
        longest = Math.max(longest, n)
        deliveries += stops
        jobs++
    }
}
console.log(`${jobs} flights reached all ${deliveries} scheduled stops on ${seeds.length} charts (${ticks} ticks).`)
console.log(`Longest flight ${longest / 50} s. Lowest final charge ${energy.toFixed(2)} units.`)
