import { strict as assert } from "node:assert"
import { alloc, e } from "./engine.mjs"

const stations = alloc(24 * 8), sample = alloc(12 * 8)
const buffer = alloc((Math.max(e.settlement_words(), e.forest_words()) + 1) * 4)
const pins = new Float64Array(e.memory.buffer, stations, 24)
const ground = new Float64Array(e.memory.buffer, sample, 12)
const region = new Float32Array(e.memory.buffer, buffer)
function work(seed, fn, capacity) {
    region[capacity] = -55
    const n = fn(seed, buffer, capacity)
    assert(n > 0 && n <= capacity && n % 18 === 0)
    assert.equal(region[capacity], -55)
    const batch = region.slice(0, n)
    assert(batch.every(Number.isFinite))
    return batch
}

let trees = 0, buildings = 0, checks = 0
for (const seed of [0, 27, 429, 1227, 2460, 21009, 65535]) {
    assert.equal(e.stations(seed, stations, 24), 0)
    const fields = work(seed, e.settlements, e.settlement_words())
    const rims = Array.from({ length: 6 }, () => new Set())
    const landmark = Array(6).fill(0)
    for (let k = 0; k < fields.length; k += 6) {
        const [x, y, z, colour, material] = fields.subarray(k, k + 5)
        assert([3, 4, 5, 8].includes(material))
        assert(Number.isInteger(colour) && colour > 0 && colour <= 0xffffff)
        let inside = false
        for (let j = 0; j < 6; j++) {
            const dx = x - pins[j*4], dz = z - pins[j*4+2], h = y - pins[j*4+1]
            const d = Math.hypot(dx, dz)
            if (d > 135) continue
            inside = true
            if (material === 8) {
                assert.equal(fields[k+5], j)
                assert(Math.hypot(dx-35, dz+49)<10)
            }
            if (d < 46) assert(h < 0.21, `${j} has an obstruction at ${dx},${dz}`)
            if (Math.abs(d - 46) < .001) rims[j].add(Math.round(Math.atan2(dz, dx) * 32 / Math.PI))
            landmark[j] = Math.max(landmark[j], h)
        }
        assert(inside)
    }
    assert(rims.every(r => r.size === 64))
    assert(landmark.every(h => h > 28))
    buildings += fields.length / 18
    const data = work(seed, e.forest, e.forest_words())
    assert.deepEqual(data, work(seed, e.forest, e.forest_words()))
    const size = 14 * 18
    assert.equal(data.length % size, 0)
    assert(data.length / size >= 1800 && data.length / size <= 3600)
    for (let i = 0; i < data.length; i += size) {
        const x = (data[i]+data[i+6])*.5, z = (data[i+2]+data[i+8])*.5
        assert(Math.abs(x) > 54.99 || z <= 330 || z >= 1570)
        for (let j = 0; j < 24; j += 4) assert(Math.hypot(x-pins[j], z-pins[j+2]) > 125.99)
        if (trees % 11 === 0) {
            assert.equal(e.segment(seed, x, 800, z, x, -500, z, sample, 12), 0)
            assert(ground[0] && !ground[10] && ground[5] <= 458.01 && ground[5] >= 29.99)
            assert(data[i+1] < ground[5])
            checks++
        }
        trees++
    }
}
for (const [fn, cap] of [[e.settlements, e.settlement_words()], [e.forest, e.forest_words()]]) {
    region[0] = -99
    assert.equal(fn(27, buffer, cap - 1), 0)
    assert.equal(fn(65536, buffer, cap), 0)
    assert.equal(region[0], -99)
}
console.log(`42 clear pads, ${buildings} station triangles, ${trees} trees, ${checks} checked against vertical traces.`)
