import { strict as assert } from "node:assert"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { alloc, bytes, e, expand, json, native, read, row, same } from "./engine.mjs"

const tape = alloc(18000), file = alloc(54012), first = row(), second = row()
const points = alloc(24 * 8), path = alloc(270 * 8)
assert.equal(e.frame_words(), 80)

function compare(address, data) {
    const { seed, post: m, score } = data
    const c = m.craft
    const list = [1, seed, m.job.id, m.elapsed, m.result, m.delivered, m.charged,
        c.state, c.pad, c.ticks, c.position.x, c.position.y, c.position.z, c.velocity.x, c.velocity.y,
        c.velocity.z, c.heading, c.yaw_rate, c.roll, c.pitch, c.collective, c.battery, c.metres, c.slide, c.sink]
    for (const r of m.log) list.push(r.pad, r.elapsed, r.offset, r.slide, r.sink, r.quality)
    list.push(m.job.route[m.delivered] ?? 6, m.job.load[m.delivered] ?? 0, m.job.par, m.job.limit, score)
    if (m.delivered === m.job.count) {
        list[55] = 6
        list[56] = 0
    }
    const f = read(address)
    list.forEach((value, i) => same(f[i], value, "Frame slot " + i))
    assert(f.every(Number.isFinite))
}

function compareTape(seed, job, script) {
    const data = expand(script)
    const result = json("post", seed, job, script, "--json")
    bytes(tape, data.length).set(data)
    assert.equal(e.flight(seed, job, tape, data.length, first, 80), 0)
    assert.equal(e.flight(seed, job, tape, 0, second, 80), 0)
    let offset = 0
    while (offset < data.length) {
        const n = Math.min(data.length - offset, 1 + (offset * 23 + seed) % 97)
        assert.equal(e.advance_flight(second, 80, tape + offset, n), 0)
        offset += n
    }
    assert.deepEqual(read(first), read(second))
    compare(first, result)
    return result
}

function compareTicks(seed, script) {
    const columns = [3, -1, 7, 8, 10, 11, 12, 13, 14, 15, 16, 18, 19, 17, 20, 21, 22]
    const rows = native("fly", seed, script, "--csv").trim().split("\n").slice(1)
    const data = expand(script)
    bytes(tape, data.length).set(data)
    assert.equal(e.flight(seed, 1, tape, 0, first, 80), 0)
    const f = read(first)
    for (const [index, raw] of rows.entries()) {
        const values = raw.split(",").map(Number)
        if (index) {
            assert.equal(values[1], data[index - 1])
            assert.equal(e.advance_flight(first, 80, tape + index - 1, 1), 0)
        }
        columns.forEach((slot, k) => {
            if (slot !== -1) same(f[slot], values[k], "Tick " + index + " slot " + slot)
        })
    }
    return rows.length
}

function savePair(folder, seed, job, script) {
    const result = compareTape(seed, job, script)
    const n = result.post.elapsed
    const source = join(folder, "origin.apg")
    const dest = join(folder, "wasm.apg")
    native("save", source, seed, job, script)
    const data = readFileSync(source)
    const count = e.export_flight(seed, job, tape, n, file, 54012)
    assert.equal(data.length, count)
    assert.deepEqual(Buffer.from(bytes(file, count)), data)
    writeFileSync(dest, bytes(file, count))
    compare(first, json("load", dest, "--json"))
    read(second).fill(0)
    bytes(tape, n).fill(255)
    assert.equal(e.import_flight(file, count, tape, 18000, second, 80), 0)
    compare(second, result)
    assert.deepEqual(bytes(tape, n), expand(script).slice(0, n))
    bytes(file, count)[4] ^= 16
    assert.equal(e.import_flight(file, count, tape, 18000, second, 80), 5)
    assert.deepEqual(read(first), read(second))
}

const hop = "r50w780s170f260"
const round = "r50w780s170f260rd50d51s40w780s170f260"
let snapshots = 0
for (const [seed, script] of [
    [0, "r50w780s170f232"], [27, hop + "rd50d51s40w780s170f232"], [1, "r150dw87ra42wd135s70f280"],
    [65535, "r50w350s150f650"], [91, "r4200"], [27, "r50w3100"],
]) snapshots += compareTicks(seed, script)
console.log(snapshots + " per-tick snapshots match native flight instruments")

for (const [seed, job, script] of [
    [0, 0, ""], [27, 0, hop], [11, 1, round], [65535, 2, hop + "ra140s230w90"],
    [31, 3, "r180wr90dw20f120"], [0, 0, ".3500"],
    [27, 4, "r150w300"], [65535, 5, "r200dw210"], [0, 6, "r140.350a280f360"],
    [27, 0, "r50w350s150f650"], [65535, 2, "r50w3000"], [49, 3, "r4200"],
]) {
    const folder = mkdtempSync(join(tmpdir(), "apogee-"))
    try {
        savePair(folder, seed, job, script)
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
}
console.log("Twelve APG1 exchanges agree byte-for-byte, including scores, receipts, endings and rejected damage")

for (const seed of [0, 27, 65535]) {
    assert.equal(e.stations(seed, points, 24), 0)
    const pads = json("pads", seed, "--json").pads
    const out = new Float64Array(e.memory.buffer, points, 24)
    pads.forEach((p, i) => assert.deepEqual([...out.slice(i * 4, i * 4 + 3)], [p.x, p.y, p.z]))
    assert.equal(e.flight(seed, 0, tape, 0, first, 80), 0)
    for (const dest of [1, 3, 4, 5]) {
        const r = json("route", seed, 0, dest, "--json")
        const buffer = new Float64Array(e.memory.buffer, path, 270)
        assert.equal(e.flight_path(first, 80, dest, path, 270), 0)
        assert.equal(buffer[0], r.steps + 1)
        same(buffer[3], r.peak, "Highest ground")
        for (let i = 0; i <= r.steps; i++) {
            same(buffer[11 + i * 4], r.level[i], "Route altitude")
            same(buffer[13 + i * 4], r.floor[i], "Route floor")
        }
    }
    for (const query of [[0, 100, 0, 0, 0, 0], [-820, 360, -1320, 585, 430, -1560], [2400, 1180, 2400, -2400, 900, -2400]]) {
        const s = json("probe", seed, ...query)
        assert.equal(e.segment(seed, ...query, points, 12), 0)
        const list = [+s.hit, s.t, s.point.x, s.point.y, s.point.z, s.ground.height, s.ground.dx, s.ground.dz,
            s.nearest, s.clearance, +s.ground.water, s.pieces]
        list.forEach((x, i) => same(out[i], x, "Probe " + i))
    }
}
console.log("Routes, station positions, surface gradients and segment contacts agree on all three charts")

const twin = expand("r50w120")
bytes(tape, twin.length).set(twin)
assert.equal(e.flight(0, 0, tape, 0, first, 80), 0)
assert.equal(e.flight(65535, 3, tape, 0, second, 80), 0)
for (let i = 0; i < twin.length; i++) {
    assert.equal(e.advance_flight(first, 80, tape + i, 1), 0)
    if (i < 50) assert.equal(e.advance_flight(second, 80, tape + i, 1), 0)
}
compare(first, json("post", 0, 0, "r50w120", "--json"))
compare(second, json("post", 65535, 3, "r50", "--json"))
console.log("Interleaved flights retain independent cargo, clocks and inputs")

for (const [prefix, key] of [["r50w780", 1], ["r50w780s170f180", 34], ["r50w350s150f300", 32], ["r2500", 16]]) {
    const data = expand(prefix)
    bytes(tape, data.length).set(data)
    assert.equal(e.flight(27, 0, tape, data.length, first, 80), 0)
    const original = read(first).slice()
    assert.equal(e.forecast(first, 80, key, points, 20), 0)
    const scan = new Float64Array(e.memory.buffer, points, 20)
    assert.deepEqual(read(first), original)
    for (const [slot, mask] of [[1, key], [9, 2]]) {
        read(second).set(original)
        bytes(tape, scan[slot]).fill(mask)
        assert.equal(e.advance_flight(second, 80, tape, scan[slot]), 0)
        for (let i = 0; i < 3; i++) same(read(second)[10 + i], scan[slot + 1 + i], "Projection")
        same(read(second)[61], scan[slot + 4], "Projected speed")
    }
}
console.log("Holding controls and braking independently reproduce both forecasts")

read(first).fill(113)
assert.equal(e.flight(-1, 0, tape, 0, first, 80), 1)
assert.equal(e.flight(0, 0, tape, 0, first, 79), 2)
assert.equal(e.advance_flight(first, 80, tape, 0), 3)
bytes(tape, 2).set([1, 3])
assert.equal(e.flight(1, 0, tape, 2, first, 80), 516)
assert(read(first).every(v => v === 113))
assert.equal(e.flight(2, 1, tape, 0, first, 80), 0)
read(first)[11] = NaN
assert.equal(e.advance_flight(first, 80, tape, 0), 3)
assert.equal(e.segment(1, NaN, 0, 0, 0, 0, 0, points, 12), 1)
console.log("Invalid frames, coordinates, control combinations and short buffers rejected atomically")
