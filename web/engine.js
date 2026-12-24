function flightEngine(module) {
    const e = new WebAssembly.Instance(module).exports
    const text = new TextDecoder()
    let scratch = 0, capacity = 0
    function room(size) {
        if (size <= capacity) return scratch
        if (scratch) e.blood_free(scratch, capacity)
        scratch = e.blood_alloc(size, 16) >>> 0
        capacity = size
        return scratch
    }
    const view = (type, count) => new type(e.memory.buffer, scratch, count)
    const need = done => { if (!done) throw Error("The flight engine refused a call") }
    function json(write) {
        const size = write(room(65536), capacity)
        if (size > capacity) write(room(size), size)
        need(size)
        return JSON.parse(text.decode(view(Uint8Array, size)))
    }
    function log(write) {
        const size = write(room(book.max_file), capacity)
        return size ? view(Uint8Array, size).slice() : null
    }
    function lend(data) {
        room(data.length)
        view(Uint8Array, data.length).set(data)
        return [scratch, data.length]
    }

    function script(line) {
        const words = new TextEncoder().encode(line)
        const at = e.blood_alloc(words.length + 1, 1) >>> 0
        new Uint8Array(e.memory.buffer, at, words.length).set(words)
        const plan = json((ptr, size) => e.read_script(at, words.length, ptr, size))
        e.blood_free(at, words.length + 1)
        return plan
    }

    const book = json(e.handbook)
    const id = e.new_game()
    const last = book.rig.at(-1)
    const rig = new Float32Array(last.at + last.size)
    const parts = Object.fromEntries(book.rig.map(({ name, at, size }) => [name, rig.subarray(at, at + size)]))
    let now
    const read = () => { now = json((ptr, size) => e.report(id, ptr, size)) }

    function start(chart, job, rematch = false) {
        need(rematch ? e.restart(id) : e.take_off(id, chart, job))
        read()
    }
    function open(data, rival) {
        if (!data?.length || data.length > book.max_file || !e.open_log(id, ...lend(data))) return false
        if (rival?.length) e.open_rival(id, ...lend(rival))
        read()
        return true
    }
    function challenge() {
        const raced = e.challenge(id)
        read()
        return !!raced
    }
    function seek(tick, branch = false) {
        need(e.seek(id, tick))
        if (branch) need(e.take_over(id))
        read()
    }
    function guide(legs) {
        const planned = e.guide(id, legs)
        read()
        return !!planned
    }
    function release() {
        need(e.take_over(id))
        read()
    }
    function advance(ticks, buttons, replay) {
        need(replay ? e.replay(id, ticks) : e.fly(id, ticks, buttons))
        read()
    }
    function look(view, { aspect, yaw, tilt, zoom, inset }, seconds) {
        const size = e.look(id, book.views.indexOf(view), aspect, yaw, tilt, zoom, inset, seconds, room(rig.length * 4), rig.length)
        need(size === rig.length)
        rig.set(new Float32Array(e.memory.buffer, scratch, size))
    }
    function model(name, seconds) {
        const count = e.build(id, book.models.indexOf(name), seconds)
        if (count) need(e.vertices(id, room(count * 24), count))
        return view(Float32Array, count * 6)
    }
    function voice(number) {
        const count = e.voice(number, room(4), 0)
        e.voice(number, room(count * 4), count)
        return view(Float32Array, count).slice()
    }
    function listen(fast) {
        const count = 1 + 4 * 6
        need(e.listen(id, +fast, room(count * 8), count))
        const [call, ...mix] = view(Float64Array, count)
        const channels = Array.from({ length: 6 }, (_, i) => {
            const [voice, gain, rate, pan] = mix.slice(4 * i, 4 * i + 4)
            return { voice, gain, rate, pan }
        })
        return { call, channels }
    }
    return { book, parts, script, start, open, challenge, seek, guide, release, advance, look, model, voice, listen,
        tune: () => need(e.tune(id)),
        save: () => log((ptr, size) => e.save_log(id, ptr, size)),
        saveRival: () => log((ptr, size) => e.save_rival(id, ptr, size)),
        get now() { return now },
    }
}
