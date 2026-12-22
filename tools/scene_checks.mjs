import { strict as assert } from "node:assert"
import { alloc, bytes, e, read, row } from "./engine.mjs"

const flight = row(), tape = alloc(18000), camera = alloc(60*4)
const ptr = alloc(4 * Math.max(e.courier_words(), e.cloud_words(), e.mark_words()))
const rig = new Float32Array(e.memory.buffer, camera, 60)
const mesh = n => new Float32Array(e.memory.buffer, ptr, n)
assert.equal(e.flight(27, 3, tape, 0, flight, 80), 0)
const model = mesh(e.courier(flight, 80, 1.0, ptr, e.courier_words())).slice()
let frames = 0, min = 1, max = 0
for (const aspect of [.2, .38, .56, .8, 1.1, 1.11, 1.36, 1.55, 1.78, 2.4, 3.2, 6]) {
    for (let t = 0; t < 180; t += 3) {
        assert.equal(e.postcard(27, t, aspect, camera, 60), 0)
        assert(rig.every(Number.isFinite))
        for (let k = 0; k < model.length; k += 6) {
            const x = model[k], y = model[k+1], z = model[k+2]
            const a = rig[28] - rig[12] + x * rig[16] + y * rig[20] + z * rig[24]
            const b = rig[29] - rig[13] + x * rig[17] + y * rig[21] + z * rig[25]
            const c = rig[30] - rig[14] + x * rig[18] + y * rig[22] + z * rig[26]
            const depth = -(a * rig[8] + b * rig[9] + c * rig[10])
            const u = .5 + (a*rig[0] + b*rig[1] + c*rig[2]) / (2 * depth * rig[32])
            const v = .5 - (a*rig[4] + b*rig[5] + c*rig[6]) / (2 * depth * rig[33])
            min = Math.min(min, u, v)
            max = Math.max(max, u, v)
            assert(depth > rig[34] && u > .025 && u < .975 && v > .025 && v < .975, `${aspect}/${t} at ${u},${v}`)
        }
        frames++
    }
}
let clouds = 0
for (const seed of [0, 27, 65535]) {
    const data = mesh(e.clouds(seed, ptr, e.cloud_words()))
    assert(data.length > 20000)
    for (let i = 0; i < data.length; i += 6) {
        assert(data[i+1] > 1100 && data[i+4] === 7)
        assert(Math.hypot(data[i], data[i+2]) > 3600)
    }
    clouds += data.length / 18
}
const n = e.guide_flight(flight, 80, 5, tape, 18000)
assert(n > 0 && bytes(tape, n).some(k => k === 2))
const frame = read(flight)
const pairs = new Set()
while (!frame[4]) {
    const mark = mesh(e.waymarks(flight, 80, frame[3] / 50, 1, ptr, e.mark_words()))
    assert(mark.length > 0 && mark.length % 18 === 0)
    assert(mark.every(Number.isFinite))
    pairs.add(frame[55])
    const offset = frame[3]
    assert.equal(e.advance_flight(flight, 80, tape + offset, Math.min(115, n-offset)), 0)
    assert(frame[3] > offset)
}
assert.equal(pairs.size, 5)
assert.equal(e.waymarks(flight, 80, 0, 1, ptr, e.mark_words()), 0)
console.log(`${frames} flyby angles in ${min.toFixed(3)}..${max.toFixed(3)}, ${clouds} cloud faces, 5 approaches.`)
