import { strict as assert } from "node:assert"
import { alloc, bytes, e, read, row } from "./engine.mjs"

const flight = row(), words = e.courier_words(), target = alloc(4 * (words + 1)), tape = alloc(18000)
const output = new Float32Array(e.memory.buffer, target, words + 1)
function model(seconds) {
    output.fill(-999)
    const n = e.courier(flight, 80, seconds, target, words)
    assert(n > 0 && n <= words && n % 18 === 0)
    assert.equal(output[n], -999)
    return output.slice(0, n)
}

function validate(data) {
    const layers = new Set()
    let minX = 0, maxX = 0, minY = 10
    for (let i = 0; i < data.length; i += 6) {
        const [x, y, z, colour, type] = data.subarray(i, i + 5)
        assert(Math.abs(x) <= 6.5 && Math.abs(z) < 5 && y >= 0 && y <= 4.4)
        assert(Number.isInteger(colour) && colour <= 0xffffff && colour > 0)
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        layers.add(type)
    }
    assert.equal(minY, 0)
    assert(maxX > 6.4 && minX === -maxX)
    assert.deepEqual([...layers].sort(), [3, 4, 5])
}

assert.equal(e.flight(27, 0, tape, 0, flight, 80), 0)
const first = model(1.1)
const rotated = model(1.2)
validate(first)
assert.deepEqual(first, model(1.1))
assert.equal(first.length, rotated.length)
let moved = 0
for (let i = 0; i < first.length; i += 6) {
    if (first[i] !== rotated[i] || first[i + 2] !== rotated[i + 2]) {
        const error = Math.hypot(Math.abs(first[i]) - 4.38, first[i + 2] + 0.44)
        assert(error < 1.77 && first[i + 1] > 2.1 && first[i + 1] < 2.4)
        moved++
    }
}
assert(moved >= 64)
assert.equal(e.flight(27, 3, tape, 0, flight, 80), 0)
const cargo = model(1.1)
validate(cargo)
assert(cargo.some((n, i) => n !== first[i]))
bytes(tape, 4200).fill(16)
assert.equal(e.advance_flight(flight, 80, tape, 4200), 0)
assert.equal(read(flight)[4], 2)
assert.deepEqual(model(1.1), model(1.2))
assert.equal(e.courier(flight, 80, NaN, target, words), 0)
console.log(`${first.length/18} triangles, ${moved} blade vertices, full beam, cargo and stopped rotors verified.`)
