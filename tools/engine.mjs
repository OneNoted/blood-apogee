import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"

const module = new WebAssembly.Module(readFileSync("build/apogee.wasm"))
assert.deepEqual(WebAssembly.Module.imports(module), [])
export const e = new WebAssembly.Instance(module).exports
export const alloc = size => e.blood_alloc(size, 8)
export const row = () => alloc(e.frame_words() * 8)
export const read = address => new Float64Array(e.memory.buffer, address, e.frame_words())
export const bytes = (address, count) => new Uint8Array(e.memory.buffer, address, count)
export const native = (...args) => execFileSync("transfusion", ["run", "--", ...args.map(String)], {
    encoding: "utf8", maxBuffer: 8 * 1024 * 1024, timeout: 35000,
})
export const json = (...args) => JSON.parse(native(...args))

export function expand(script) {
    const tape = []
    let end = 0
    for (const match of script.matchAll(/([wasdrfx.]+)(\d+)/g)) {
        const [full, keys, count] = match
        assert.equal(match.index, end)
        let bits = 0
        for (const k of keys) {
            if (k !== ".") bits |= 1 << "wsadrfx".indexOf(k)
        }
        for (let i = 0; i < Number(count); i++) tape.push(bits)
        end += full.length
    }
    assert.equal(end, script.length)
    return Uint8Array.from(tape)
}

export function same(actual, expected, label) {
    const tolerance = 1e-8 * Math.max(Math.abs(expected), 1)
    assert(Math.abs(actual - expected) < tolerance, `${label} received ${actual}, expected ${expected}`)
}
