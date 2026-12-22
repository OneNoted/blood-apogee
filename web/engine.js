function flightEngine(canvas, wasm, shaders, board) {
    const source = Uint8Array.from(atob(wasm), c => c.charCodeAt(0))
    const e = new WebAssembly.Instance(new WebAssembly.Module(source)).exports
    const alloc = bytes => e.blood_alloc(bytes, 8)
    const row = alloc(e.frame_words() * 8), panel = alloc(24 * 8), fields = alloc(24 * 8)
    const tape = alloc(board.ticks), plan = alloc(board.ticks), file = alloc(board.file)
    const air = alloc(40 * 8), book = alloc(e.stamp_words() * 8)
    const paint = renderer(canvas, e, shaders)
    const doubles = (ptr, n) => new Float64Array(e.memory.buffer, ptr, n)
    const bytes = (ptr, n) => new Uint8Array(e.memory.buffer, ptr, n)
    const frame = doubles(row, e.frame_words()), deck = doubles(panel, 24), pads = doubles(fields, 24)
    const weather = doubles(air, 40), stamps = doubles(book, e.stamp_words())
    const keys = bytes(tape, board.ticks), packet = bytes(file, board.file)
    let guidedUntil = 0, length = 0
    const check = value => { if (value) throw Error(`Flight input error (${value})`) }
    const sample = mask => check(e.deck(row, frame.length, mask, panel, deck.length))
    const manual = buttons => e.hand_controls(buttons)
    function draw(t, options) {
        check(e.atmosphere(row, frame.length, air, weather.length))
        return paint(row, frame[1], t, options, weather, book)
    }

    function survey() {
        guidedUntil = 0
        length = frame[3]
        check(e.stations(frame[1], fields, pads.length))
        sample(0)
    }
    function rebuild(seed, job, count) {
        check(e.trial_flight(seed, job, tape, count, row, frame.length, book, stamps.length))
    }
    function start(seed, job) {
        rebuild(seed, job, 0)
        survey()
    }
    function open(data) {
        if (!data || !data.length || data.length > packet.length) return false
        packet.set(data)
        if (e.import_flight(file, data.length, tape, keys.length, row, frame.length)) return false
        rebuild(frame[1],frame[2],frame[3])
        survey()
        return true
    }
    function save() {
        const n = e.export_flight(frame[1], frame[2], tape, length, file, packet.length)
        if (!n) throw Error("Could not encode flight")
        return packet.slice(0, n)
    }
    function seek(tick, branch = false) {
        if (!Number.isInteger(tick) || tick < 0 || tick > length) return
        rebuild(frame[1],frame[2],tick)
        if (branch) length = frame[3]
        guidedUntil = 0
        sample(0)
    }
    function guide(legs) {
        const count = e.guide_flight(row, frame.length, legs, plan, board.ticks)
        if (count === 0) return false
        keys.set(bytes(plan, count), frame[3])
        guidedUntil = frame[3] + count
        return true
    }
    function release() { guidedUntil = 0 }
    function advance(ticks, mask, replay) {
        const from = frame[3]
        let end = Math.min(from + ticks, board.ticks)
        if (replay) end = Math.min(end, length)
        else if (guidedUntil) end = Math.min(end, guidedUntil)
        else keys.fill(mask, from, end)
        check(e.advance_trial(row, frame.length, book, stamps.length, tape + from, end - from))
        if (!replay) length = frame[3]
        if (guidedUntil && frame[3] >= guidedUntil) release()
        return frame[3] > from ? keys[frame[3] - 1] : mask
    }
    return { start, advance, manual, sample, guide, release, save, open, seek, draw, frame, deck, pads, weather, stamps,
        get guided() { return guidedUntil > frame[3] },
        get length() { return length },
    }
}
