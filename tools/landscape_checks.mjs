import { strict as assert } from "node:assert"
import { alloc, e, native } from "./engine.mjs"

const words = e.landscape_words()
const address = alloc(4 * (words + 1))
const buffer = new Float32Array(e.memory.buffer, address, words + 1)
let faces = 0, water = 0
for (const seed of [0, 27, 65535]) {
    const obj = native("mesh", seed).trim().split("\n")
    const points = obj.filter(s => s.startsWith("v ")).map(s => s.slice(2).split(" ").map(Number))
    const indices = obj.filter(s => s.startsWith("f ")).flatMap(s => s.slice(2).split(" ").map(n => Number(n) - 1))
    buffer.fill(-99)
    const n = e.landscape(seed, address, words)
    assert(n > 0 && n < words && n % 18 === 0)
    assert.equal(buffer[n], -99)
    assert(buffer.subarray(0, n).every(Number.isFinite))
    const colors = new Set()
    let index = 0, ridges = 0
    for (let i = 0; i < n; i += 18) {
        const mode = buffer[i + 4]
        assert.equal(buffer[i + 10], mode)
        assert.equal(buffer[i + 16], mode)
        if (mode === 0) {
            for (let j = i; j < i + 18; j += 6) {
                const expected = points[indices[index++]]
                assert.equal(buffer[j], expected[0])
                assert.equal(buffer[j + 1], expected[1])
                assert.equal(buffer[j + 2], expected[2])
                const rgb = buffer[j + 3]
                assert(rgb > 0 && rgb <= 0xffffff && Math.floor(rgb) === rgb)
                colors.add(rgb)
            }
            const normalY = (buffer[i + 8] - buffer[i + 2]) * (buffer[i + 12] - buffer[i])
                - (buffer[i + 6] - buffer[i]) * (buffer[i + 14] - buffer[i + 2])
            assert.equal(normalY, 1600)
            faces++
        } else if (mode === 1) {
            for (let j = i; j < i + 18; j += 6) {
                const v = (buffer[j] + 2400) / 40 + (buffer[j + 2] + 2400) / 40 * 121
                assert.equal(buffer[j + 1], 24)
                assert.equal(buffer[j + 5], 24 - points[v][1])
            }
            water++
        } else {
            assert.equal(mode, 2)
            ridges++
        }
    }
    assert.equal(index, 86400)
    assert.equal(ridges, 2880)
    assert(colors.size > 200)
    assert.equal(e.landscape(seed, address, n - 1), 0)
    assert.equal(buffer[n], -99)
}
console.log(`${faces} GPU terrain faces match exported triangles. ${water} water faces agree on signed depth.`)
