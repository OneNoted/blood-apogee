import { strict as assert } from "node:assert"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const charts = Number(process.argv[2] ?? 48)
const module = new WebAssembly.Module(readFileSync("build/apogee.wasm"))
assert.deepEqual(WebAssembly.Module.imports(module), [])
const { exports: e } = new WebAssembly.Instance(module)
const size = 1 << 20
const buffer = e.blood_alloc(size, 16)
const bytes = count => Buffer.from(new Uint8Array(e.memory.buffer, buffer, count))
const report = game => JSON.parse(bytes(e.report(game, buffer, size)).toString())
const program = (...args) => execFileSync("build/apogee", args.map(String), { encoding: "utf8" })
const { jobs } = JSON.parse(bytes(e.handbook(buffer, size)).toString())

const [game, other] = [e.new_game(), e.new_game()]
const folder = mkdtempSync(join(tmpdir(), "apogee-"))
try {
    for (const chart of [0, 27, 65535]) {
        for (const job of jobs.keys()) {
            assert(e.take_off(game, chart, job) && e.take_off(other, 65535 - chart, 0) && e.guide(game, 5))
            for (let ticks = 1; report(game).is_guided; ticks = 1 + ticks * 7 % 113) {
                assert(e.fly(game, ticks, 0) && e.fly(other, 1, 16))
            }
            const { flight } = report(game)
            assert.deepEqual(flight, JSON.parse(program("director", job, "--chart", chart, "--json")))
            const file = join(folder, `${chart}-${job}.apg`)
            program("save", file, job, program("director", job, "--chart", chart, "--script").trim(), "--chart", chart)
            assert.deepEqual(bytes(e.save_log(game, buffer, size)), readFileSync(file))
        }
    }
} finally {
    rmSync(folder, { recursive: true, force: true })
}
console.log(`${3 * jobs.length} guided flights end with the same bits and the same log as in the native program`)

let deliveries = 0
for (let i = 0; i < charts; i++) {
    const chart = (i * 13337 + 371) % 65536
    for (const [job, { legs }] of jobs.entries()) {
        assert(e.take_off(game, chart, job) && e.guide(game, 5), `chart ${chart}, ${jobs[job].name}: no plan`)
        e.fly(game, 18000, 0)
        const { flight } = report(game)
        assert.equal(flight.ending, "Delivered")
        assert.equal(flight.receipts.length, legs.length)
        deliveries += legs.length
    }
}
console.log(`The director made all ${deliveries} deliveries on ${charts} charts`)

e.take_off(game, 27, 0)
const before = report(game)
for (const refused of [
    e.take_off(game, 65536, 0), e.take_off(game, 1, jobs.length), e.open_log(game, buffer, 9), e.challenge(game),
    e.open_rival(game, buffer, 9), e.save_rival(game, buffer, size),
    e.look(game, 5, 1, 0, 0, 1, 0, 0, buffer, 64), e.look(game, 0, NaN, 0, 0, 1, 0, 0, buffer, 64),
    e.build(game, 99, 0), e.voice(20, buffer, 8), e.fly(12345n, 1, 0), e.report(0n, buffer, size),
]) assert.equal(refused, 0)
assert.deepEqual(report(game), before)
assert.equal(e.end_game(other), 1)
assert.equal(e.end_game(other), 0)
assert.equal(e.fly(other, 1, 0), 0)
console.log("Impossible requests and ended games are refused, and the flight stays as it was")
