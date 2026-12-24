function play(module, shaders) {
    const canvas = el("sky")
    const engine = flightEngine(module)
    const { book } = engine
    const hz = book.ticks_per_second
    const paint = renderer(canvas, engine, shaders)
    const flight = () => engine.now.flight
    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    const state = { replay: false, running: false, mask: 0 }
    const camera = { view: "Chase", yaw: 0, tilt: 0, zoom: 1, path: true, rival: true }
    const rates = [1, 4, 12]
    const held = new Map()
    let view = "home", beforeMap = "home", seed = 27, job = 0
    let preview = 60, rate = 1, fraction = 0, last = 0, animation = 0
    let dirty = true, stored = 0, logKind = 0, ownsCheckpoint = false
    let drag, notice, shownShare = 1
    const on = (id, fn) => el(id).addEventListener("click", fn)
    const modal = () => document.querySelector("dialog[open]")
    const bestKey = () => `apogee.best.${seed}.${job}`
    const stampKey = () => `apogee.stamps.${seed}.${job}`
    const store = (key, value) => {
        try {
            if (value == null) localStorage.removeItem(key)
            else localStorage.setItem(key, value)
            return true
        } catch { return false }
    }
    const recall = key => {
        try { return localStorage.getItem(key) } catch { return null }
    }
    const encode = data => btoa(String.fromCharCode(...data))
    const decode = base64 => Uint8Array.from(atob(base64), c => c.charCodeAt(0))
    let carry = recall("apogee.live")
    function toast(message) {
        clearTimeout(notice)
        text("toast",message)
        visible("toast",true)
        notice = setTimeout(() => visible("toast",false), 2700)
    }
    const radio = flightRadio(engine,toast)
    function clear() {
        held.clear()
        drag = undefined
        state.mask = 0
    }
    function resetClock() {
        last = 0
        fraction = 0
        dirty = true
    }
    function switchView(next) {
        radio.quiet()
        clear()
        resetClock()
        view = next
        const pane = next === "home" ? "home" : next === "map" ? "atlas" : "instruments"
        show(pane)
        document.body.dataset.view = next
        resize()
        visible("replay",state.replay)
        visible("buttons",!state.replay)
        visible("pause",!state.replay)
        visible("toast",false)
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    }
    function checkpoint() {
        const { clock, ending } = flight()
        if (state.replay || !clock || (stored === clock && !ending)) return
        stored = clock
        if (ending) {
            if (!ownsCheckpoint) return
            ownsCheckpoint = false
            carry = null
            store("apogee.live",null)
            return
        }
        ownsCheckpoint = true
        const pilot = String(logKind) + encode(engine.save())
        const rival = engine.saveRival()
        carry = rival ? pilot+"."+encode(rival) : pilot
        if (!store("apogee.live",carry) && rival) store("apogee.live",pilot)
    }
    function choose(index) {
        job = (index + book.jobs.length) % book.jobs.length
        engine.start(seed, job)
        offer(book, seed, job, Number(recall(bestKey())), carry, recall(stampKey()))
        document.dispatchEvent(new CustomEvent("job", { detail: job }))
        dirty = true
    }
    function home() {
        if (view === "flight") checkpoint()
        if (view !== "home") scrollTo(0, 0)
        el("log").close()
        state.replay = false
        state.running = false
        switchView("home")
        choose(job)
    }
    function pace(value) {
        rate = value
        text("rate",value+"×")
        text("replay-rate",value+"×")
    }
    function faster() {
        if (engine.now.is_guided || state.replay) pace(rates[(rates.indexOf(rate)+1)%rates.length])
    }
    function viewFrom(view) {
        camera.view = view
        camera.yaw = view === "Orbit" ? .98 : 0
        camera.tilt = 0
        camera.zoom = 1
        dirty = true
    }
    const views = { Chase: "Chase view", Nose: "Nose view", Orbit: "Orbit · Drag to look around" }
    function cycle() {
        const names = Object.keys(views)
        viewFrom(names[(names.indexOf(camera.view)+1)%names.length])
        toast(views[camera.view])
    }
    function route() {
        camera.path = !camera.path
        el("path").setAttribute("aria-pressed",String(camera.path))
        toast(camera.path ? "Rings and route marks on" : "Rings and route marks off")
        dirty = true
    }
    function toggleRival() {
        if (!engine.now.rival) return
        camera.rival = !camera.rival
        dirty = true
    }
    function inspect() {
        if (view === "map") { switchView(beforeMap); return }
        beforeMap = view
        switchView("map")
    }
    function begin() {
        el("log").close()
        state.replay = false
        state.running = true
        stored = flight().clock
        viewFrom("Chase")
        pace(1)
        switchView("flight")
    }
    function direct(legs = 1) {
        if (engine.now.is_guided) {
            engine.release()
            pace(1)
            toast("Manual controls")
        } else if (engine.guide(legs)) {
            logKind = 1
            clear()
            toast(legs === 1 ? "Assist flying this leg" : "Flying the route · Use any control to take over")
        } else {
            toast("No safe line found. Brake, gain height and try again.")
        }
        dirty = true
    }
    function depart() {
        logKind = 0
        ownsCheckpoint = false
        camera.rival = true
        begin()
    }
    function start(demo, rematch = false) {
        engine.start(seed,job,rematch)
        depart()
        if (demo) direct(book.jobs[job].legs.length)
    }
    function showLog() {
        radio.quiet(!flight().ending)
        if (state.replay) {
            state.running = false
            dirty = true
            return
        }
        if (el("log").open) return
        clear()
        resetClock()
        checkpoint()
        summary(engine,logKind)
        el("log").showModal()
    }
    function resume() {
        if (flight().ending) return
        el("log").close()
        clear()
        resetClock()
    }
    function finish() {
        const { ending, score, stamps } = flight()
        if (ending === "Delivered" && !logKind) {
            if (score > Number(recall(bestKey()))) store(bestKey(),score)
            const [rank,points] = (recall(stampKey()) || "0/0").split("/").map(Number)
            const medal = book.badges.indexOf(stamps.badge)
            if (medal > rank || (medal === rank && stamps.points > points)) store(stampKey(),medal+"/"+stamps.points)
        }
        showLog()
    }
    function returnToFlight(tick) {
        engine.seek(tick,true)
        logKind = 2
        begin()
        stored = 0
        if (tick) checkpoint()
        toast("Manual controls")
    }
    function replay() {
        el("log").close()
        engine.seek(0)
        state.replay = true
        state.running = true
        pace(1)
        viewFrom("Chase")
        switchView("flight")
    }
    function perform(tape) {
        seed = 27
        choose(0)
        for (const { buttons, ticks } of tape) engine.advance(ticks,buttons,false)
        logKind = 2
        ownsCheckpoint = false
        replay()
    }
    function stopReplay() {
        engine.seek(engine.now.recorded)
        begin()
        showLog()
    }
    function playback() {
        if (!state.running && flight().clock === engine.now.recorded) engine.seek(0)
        state.running = !state.running
        if (!state.running) radio.quiet()
        resetClock()
    }
    function download() {
        const file = new Blob([engine.save()], {type:"application/octet-stream"})
        const url = URL.createObjectURL(file)
        const link = document.createElement("a")
        link.download = `apogee-${seed}-${job}-${engine.now.recorded}.apg`
        link.href = url
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
    }
    function load(data, kind, continuing = false, rival = null) {
        if (!engine.open(data,rival)) return false
        seed = flight().chart
        job = book.jobs.indexOf(jobCard(book, flight().job))
        logKind = kind
        ownsCheckpoint = continuing
        camera.rival = true
        begin()
        showLog()
        if (rival && !engine.now.rival) text("summary",el("summary").textContent+" Rival unavailable. Your controls are intact.")
        return true
    }
    function restore() {
        try {
            if (carry && /^[0-3]/.test(carry)) {
                const [pilot,opponent] = carry.slice(1).split(".")
                let rival = null
                if (opponent) {
                    try { rival = decode(opponent) } catch { rival = new Uint8Array() }
                }
                if (load(decode(pilot),Number(carry[0]),true,rival)) return
            }
        } catch {}
        carry = null
        store("apogee.live",null)
        visible("continue",false)
        toast("No readable flight in this browser.")
    }
    async function importFile() {
        const file = el("file").files[0]
        if (!file) return
        el("file").value = ""
        if (file.size > book.max_file) { toast("That file is too large for a flight log."); return }
        try {
            const data = new Uint8Array(await file.arrayBuffer())
            if (view !== "home" || modal()) return
            if (load(data,3)) return
        } catch {}
        toast("Choose a valid Apogee .apg flight log.")
    }
    function input(id, bit) {
        if (view !== "flight" || modal() || state.replay || flight().ending) return
        if (engine.now.is_guided) direct()
        held.set(id,bit)
        state.mask = chord()
        dirty = true
    }
    function chord() {
        let mask = 0
        for (const bit of held.values()) mask |= bit
        return mask
    }
    function up(id) {
        if (!held.delete(id)) return
        state.mask = chord()
        dirty = true
    }
    for (const key of buttons) {
        key.addEventListener("pointerdown",event => {
            if (event.button !== 0) return
            event.preventDefault()
            key.setPointerCapture(event.pointerId)
            input(event.pointerId,+key.dataset.key)
        })
        key.addEventListener("lostpointercapture", event => up(event.pointerId))
        key.addEventListener("keydown",event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault()
                input(event.key.toLowerCase(),+key.dataset.key)
            }
        })
    }
    const codes = { w:1, s:2, a:4, d:8, r:16, f:32, x:64, arrowup:1, arrowdown:2,
        arrowleft:4, arrowright:8, " ":16, shift:32 }
    addEventListener("keyup", event => up(event.key.toLowerCase()))
    addEventListener("keydown", event => {
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
        if (view === "home" && !modal() && (shownShare < .5 || event.target.closest("main"))) return
        const key = event.key.toLowerCase()
        if (modal()) {
            if (modal() === el("log") && key === "v" && !event.repeat) radio.toggle()
            return
        }
        if ((key === "enter" || key === " ") && event.target instanceof HTMLButtonElement) return
        if (event.target instanceof HTMLInputElement && key !== "escape") return
        if (view === "flight" && !state.replay && codes[key]) {
            event.preventDefault()
            if (!event.repeat) input(key,codes[key])
            return
        }
        if (event.repeat) return
        if (key === "v") radio.toggle()
        else if (key === "m" || (key === "escape" && view === "map")) inspect()
        else if (key === "?" || key === "h") { radio.quiet(); clear(); el("instructions").showModal() }
        else if (view === "home") {
            if (key === "enter") start(false)
            else if (key === "arrowright") choose(job+1)
            else if (key === "arrowleft") choose(job-1)
            else return
        } else if (view === "flight") {
            if (key === "escape") { if (state.replay) stopReplay(); else showLog() }
            else if (key === "c") cycle()
            else if (key === "q") route()
            else if (key === "g" && engine.now.rival) toggleRival()
            else if (key === "t") faster()
            else if (key === "e" && !state.replay) direct()
            else if (key === " " && state.replay) playback()
            else return
        } else return
        event.preventDefault()
    })
    canvas.addEventListener("pointerdown", event => {
        if (view !== "flight" || event.button !== 0 || drag) return
        canvas.setPointerCapture(event.pointerId)
        drag = {x:event.clientX,y:event.clientY,yaw:camera.yaw,tilt:camera.tilt,id:event.pointerId}
    })
    canvas.addEventListener("pointermove",event=>{
        if (!drag || drag.id !== event.pointerId) return
        camera.yaw = drag.yaw - (event.clientX - drag.x) / innerWidth * Math.PI * 2
        camera.tilt = clamp(drag.tilt + (event.clientY - drag.y) / innerHeight * 1.7,-.34,1.08)
        dirty = true
    })
    canvas.addEventListener("lostpointercapture",()=>{
        drag = undefined
        if (camera.view !== "Orbit") { camera.yaw = 0; camera.tilt = 0; dirty = true }
    })
    canvas.addEventListener("wheel",event=>{
        if (view !== "flight") return
        camera.zoom = clamp(camera.zoom * Math.exp(-event.deltaY * .001),.5,2)
        dirty = true
    }, {passive:true})
    function blur() {
        radio.quiet()
        clear()
        if (view === "flight" && !modal()) showLog()
    }
    window.addEventListener("blur",blur)
    document.addEventListener("visibilitychange",() => { if (document.hidden) blur(); resetClock() })
    window.addEventListener("pagehide",() => { if (view === "flight") checkpoint() })
    canvas.addEventListener("webglcontextlost",event => {
        event.preventDefault()
        blur()
        visible("failure",true)
        text("failure","Graphics stopped. Reload this file and choose Continue flight if a local save is available.")
    })
    on("chart",() => { el("seed").value = seed; el("chart-popup").showModal() })
    on("shuffle",() => { el("seed").value = Math.floor(Math.random()*65536) })
    el("chart-form").addEventListener("submit",event => {
        event.preventDefault()
        seed = Number(el("seed").value)
        el("chart-popup").close()
        choose(job)
    })
    for (const btn of document.querySelectorAll(".close")) btn.addEventListener("click",() => {
        btn.closest("dialog").close()
        resetClock()
    })
    el("instructions").addEventListener("cancel",resetClock)
    el("log").addEventListener("cancel",event => {
        event.preventDefault()
        if (flight().ending) home()
        else resume()
    })
    on("guide-book",() => el("instructions").showModal())
    on("help",() => el("instructions").showModal())
    on("next",() => choose(job+1))
    on("previous",() => choose(job-1))
    on("start",() => start(false))
    on("demo",() => start(true))
    on("continue",restore)
    on("import",() => el("file").click())
    el("file").addEventListener("change",importFile)
    for (const id of ["flight-map","board-map","back-map"]) on(id,inspect)
    on("view",cycle)
    on("path",route)
    on("pilot",() => direct())
    on("rate",faster)
    on("pause",showLog)
    on("resume",resume)
    on("return",home)
    on("again",() => start(false,!!engine.now.rival))
    on("race",() => { if (engine.challenge()) depart() })
    on("split-clock",toggleRival)
    on("download",download)
    on("back",() => returnToFlight(Math.max(0,engine.now.recorded-5*hz)))
    on("replay-start",replay)
    on("replay-rate",faster)
    on("playback",playback)
    on("takeover",() => returnToFlight(flight().clock))
    on("exit-replay",stopReplay)
    el("seek").addEventListener("input",() => {
        radio.quiet()
        state.running = false
        engine.seek(Number(el("seek").value))
        resetClock()
    })
    function step(seconds) {
        const { clock, ending, receipts } = flight()
        if (!state.running || ending || (state.replay && clock >= engine.now.recorded)) return
        const mask = chord()
        if (!state.replay && !engine.now.is_guided && !clock && !(mask & 16)) return
        fraction += seconds * hz * rate
        const ticks = Math.floor(fraction)
        if (ticks <= 0) return
        fraction -= ticks
        engine.advance(ticks,mask,state.replay)
        state.mask = engine.now.held
        radio.update(rate)
        const after = flight()
        if (state.replay) {
            if (after.clock >= engine.now.recorded) state.running = false
        } else {
            if (after.ending) { finish(); return }
            if (!engine.now.is_guided && rate !== 1) pace(1)
            const receipt = after.receipts[receipts.length]
            if (receipt) toast(`Delivered · ${named(book.fields, receipt.pad)} · ${receipt.quality}/100`)
            if (after.clock - stored >= 3*hz || receipt) checkpoint()
        }
        dirty = true
    }
    function resize() {
        const { clientWidth, clientHeight } = canvas
        const scale = Math.min(devicePixelRatio,1.8,Math.sqrt(2350000/(clientWidth*clientHeight)))
        const width = Math.max(1,Math.round(clientWidth*scale)), height = Math.max(1,Math.round(clientHeight*scale))
        if (width !== canvas.width) canvas.width = width
        if (height !== canvas.height) canvas.height = height
        dirty = true
    }
    function draw() {
        const shown = view === "home" ? "Flyby" : view === "map" ? "Map" : camera.view
        const t = shown === "Flyby" ? preview : flight().clock / hz
        const bottom = el("coach").getBoundingClientRect().top
        const inset = shown === "Chase" ? clamp(1 - bottom / innerHeight, 0, .5) : 0
        paint(t,{ ...camera, view: shown, inset })
        if (view === "flight") instruments(engine,state,camera)
        else if (view === "map") atlas(engine)
        dirty = false
    }
    function loop(now) {
        const seconds = last ? Math.min((now-last)/1000,.25) : 0
        last = now
        if (!document.hidden && !modal()) {
            if (view === "flight") step(seconds)
            if (view === "home" && shownShare && !reduced.matches && now-animation > 1000/30) {
                preview += Math.min(.25,(now-animation)/1000)
                animation = now
                dirty = true
            }
        }
        const audible = !document.hidden && view === "flight" && state.running && !modal() && !flight().ending
        radio.settle(audible,rate)
        if (dirty && !document.hidden) draw()
        requestAnimationFrame(loop)
    }
    window.addEventListener("resize",resize)
    new IntersectionObserver(([stage]) => { shownShare = stage.intersectionRatio },{threshold:[0,.5]}).observe(canvas)
    home()
    draw()
    requestAnimationFrame(loop)
    document.body.dataset.ready = "1"
    return {
        perform,
        choose(index) { seed = 27; choose(index) },
        start(index) { seed = 27; choose(index); start(false) },
    }
}
