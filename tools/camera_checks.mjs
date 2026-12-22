import { strict as assert } from "node:assert"
import { alloc, bytes, e, expand, read, row } from "./engine.mjs"

const flight = row(), tape = alloc(18000), position = alloc(24 * 8), view = alloc(60 * 4)
const stations = new Float64Array(e.memory.buffer, position, 24)
const rig = new Float32Array(e.memory.buffer, view, 60)
const close = (x, y) => assert(Math.abs(x - y) < 0.00005 * Math.max(Math.abs(x), 1), [x, y].join(" != "))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function projection(slot, point) {
    const v = point.map((x, i) => x - rig[12 + i])
    const depth = -dot(v, rig.subarray(8))
    const extent = Math.max(1, ...v.map(Math.abs), ...point.map(Math.abs))
    const error = extent * 8 * 2 ** -23
    const scale = Math.max(Math.abs(rig[slot + 2]), 0.0001)
    const x = (rig[slot] * 2 - 1) * scale * rig[32]
    const y = (1 - 2 * rig[slot + 1]) * scale * rig[33]
    assert(Math.abs(depth - rig[slot + 2]) < error)
    assert(Math.abs(x - dot(v, rig)) < error)
    assert(Math.abs(y - dot(v, rig.subarray(4))) < error)
}

function check(mode, aspect, yaw, elevation, zoom, inset) {
    if (inset === undefined) assert.equal(e.camera_rig(flight, 80, mode, aspect, yaw, elevation, zoom, view, 60), 0)
    else assert.equal(e.pilot_rig(flight, 80, mode, aspect, yaw, elevation, zoom, inset, view, 60), 0)
    assert(rig.every(Number.isFinite))
    close(rig[32] / rig[33], aspect)
    for (const base of [0, 16]) {
        for (const x of [0, 4, 8]) {
            assert.equal(rig[base + x + 3], 0)
            for (const y of [0, 4, 8]) {
                close(dot(rig.subarray(base + x), rig.subarray(base + y)), +(x === y))
            }
        }
        assert.equal(rig[base + 15], 1)
    }
    const f = read(flight)
    for (let id = 0; id < 6; id++) projection(36 + id * 3, [...stations.slice(4 * id, 4 * id + 3)])
    projection(54, [f[10], f[11] + 2, f[12]])
    assert(rig[34] > 0 && rig[35] > 12000)
}

let count = 0
for (const [seed, script] of [[27, ""], [5, "r180wr100dw20"], [197, "r100wd80s10"], [65535, "r50w780"]]) {
    const input = expand(script)
    bytes(tape, input.length).set(input)
    assert.equal(e.flight(seed, 0, tape, input.length, flight, 80), 0)
    assert.equal(e.stations(seed, position, 24), 0)
    for (let mode = 0; mode < 4; mode++) {
        for (const ratio of [0.4, 1, 16/9, 2.4]) {
            for (const angle of [0, 0.7, -1.2, 2.7]) {
                check(mode, ratio, angle, angle / 7, 1 + angle / 8)
                count++
            }
        }
    }
}
assert.equal(e.flight(27,3,tape,0,flight,80),0)
assert.equal(e.stations(27, position, 24), 0)
const length = e.guide_flight(flight,80,5,tape,18000)
assert(length > 0)
for (let index = 0; index < length; index += 30) {
    for (const [ratio,inset] of [[320/568,.36],[390/844,.25],[568/320,.27],[1120/680,.26],[1,.4]]) {
        check(0,ratio,0,0,1,inset)
        const f = read(flight)
        assert(rig[55] + inset < .94)
        assert(rig[55] > .37)
        assert(f[3] === index)
        count++
    }
    assert.equal(e.advance_flight(flight,80,tape+index, Math.min(30,length-index)),0)
}
assert.equal(read(flight)[4],1)
console.log(count + " camera poses agree with independent screen projections.")
