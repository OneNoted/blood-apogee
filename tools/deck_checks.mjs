import { strict as assert } from "node:assert"
import { alloc, bytes, e, expand, json, read, row, same } from "./engine.mjs"

const flight = row(), backup = row(), tape = alloc(18000), panel = alloc(8 * 24)
const fields = alloc(8 * 24)
const points = new Float64Array(e.memory.buffer, fields, 24)
const deck = new Float64Array(e.memory.buffer, panel, 24)
const board = json("bulletin")
assert.equal(board.fields.length, 6)
assert.equal(board.jobs.length, 7)
assert.equal(board.hz, 50)
for (let mask = 0; mask < 128; mask++) {
    const turn = (mask & 12) === 12 ? 0 : mask & 12
    const lift = (mask & 48) === 48 ? 0 : mask & 48
    const engine = mask & 2 ? 2 : (mask & 65) === 65 ? 0 : mask & 65
    assert.equal(e.hand_controls(mask), turn | lift | engine)
}

for (const [seed, job, script, key] of [[27,0,"r50w780","w"], [27,0,"r50w780s170","sf"],
    [27,4,"r130.250","w"], [412,5,"r110a20","s"], [0,6,"r160w55","d"],
    [0,2,"rd130w100","w"], [65535,3,"r26aw26","d"], [332,0,"r50w780s170f260","."]]) {
    const raw = expand(script)
    bytes(tape, raw.length).set(raw)
    assert.equal(e.flight(seed, job, tape, raw.length, flight, 80), 0)
    assert.equal(e.deck(flight, 80, expand(key + "1")[0], panel, 24), 0)
    const v = json("approach", seed, job, script, key, "--json")
    const expected = [v.advice, v.position.x, v.position.z, v.brake.x, v.brake.z, v.speed, v.sink, v.bank,
        v.braking, v.stop_error, v.closing, v.capturable, v.ready, v.power_lost, v.target_charge,
        v.charge_seconds, v.ceiling, v.edge, v.stopped, v.brake_seconds, v.hold_state, v.hold_seconds,
        v.suggested, v.urgent]
    deck.forEach((value,i) => same(value, Number(expected[i]), `approach ${script} at ${i}`))
}

const brake = alloc(225)
bytes(brake, 225).fill(2)
let samples = 0, arrivals = 0
for (const seed of [0, 27, 541, 65535]) {
    assert.equal(e.stations(seed, fields, 24), 0)
    for (const [id, job] of board.jobs.entries()) {
        assert.equal(e.flight(seed, id, tape, 0, flight, 80), 0)
        const n = e.guide_flight(flight, 80, job.legs.length, tape, 18000)
        assert(n > 0)
        const frame = read(flight)
        assert.equal(frame[58], job.deadline * 50)
        assert.deepEqual([...frame.slice(70, 70 + frame[75])], job.legs)
        while (frame[3] < n) {
            const tick = frame[3]
            const raw = bytes(tape + tick, 1)[0]
            assert.equal(e.deck(flight, 80, raw, panel, 24), 0)
            assert(board.calls[deck[0]])
            assert.equal(e.hand_controls(deck[22]), deck[22])
            same(Math.hypot(deck[1], deck[2]) * board.radius, frame[63], "reticle radius")
            const target = 4 * frame[55]
            const temp = read(backup)
            temp.set(frame)
            const duration = Math.round(deck[19] * board.hz)
            assert.equal(e.advance_flight(backup, 80, brake, duration), 0)
            const x = temp[10] - points[target], z = temp[12] - points[target+2]
            same(Math.hypot(x, z), deck[9], "independent stop")
            const angle = frame[16]
            const rx = board.radius * (deck[3] * Math.cos(angle) - deck[4] * Math.sin(angle))
            const rz = board.radius * (deck[3] * Math.sin(angle) + deck[4] * Math.cos(angle))
            same(rx, x, "map east")
            same(rz, z, "map south")
            if (deck[12]) {
                assert(deck[11] && frame[69] && frame[7] === 1)
                assert(frame[61] <= board.slide && -frame[14] <= board.sink && Math.abs(frame[18]) <= board.bank)
                arrivals++
            }
            samples++
            assert.equal(e.advance_flight(flight, 80, tape + tick, Math.min(37, n - tick)), 0)
            assert(frame[3] > tick)
        }
        assert.equal(frame[4], 1)
    }
}
assert(arrivals > 40)
console.log(`128 key combinations, ${samples} live reticles checked against fresh stops, ${arrivals} within limits.`)
