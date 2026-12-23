const el = id => document.getElementById(id)
const text = (id, value) => {
    const node = el(id)
    if (node.textContent !== String(value)) node.textContent = String(value)
}
const pad = (n, width = 2) => String(n).padStart(width,"0")
const clock = seconds => `${Math.floor(seconds / 60)}:${pad(Math.floor(seconds % 60))}`
const visible = (id, yes) => { el(id).hidden = !yes }
const show = id => document.querySelectorAll("body>section").forEach(s => { s.hidden = s.id !== id })

function offer(book, seed, job, best, carry, record) {
    const card = book.jobs[job]
    text("chart-number", pad(seed, 4))
    const [rank,score] = (record || "0/0").split("/").map(Number)
    const stamp = rank && book.badges[rank] ? `★ ${book.badges[rank]} ${score}` : card.grade
    text("rank", `Job ${pad(job+1)} / ${pad(book.jobs.length)} · ${stamp}`)
    text("job-name", card.name)
    text("notice", card.notice)
    text("stops", card.legs.length === 1 ? "1 stop" : `${card.legs.length} stops`)
    text("deadline", clock(card.deadline_seconds))
    text("best", best ? `Best ${best}` : `Par ${clock(card.par_seconds)}`)
    visible("continue", !!carry)
}

const named = (cards, id) => cards.find(card => card.id === id)?.name
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const angle = value => pad(Math.round(value), 3) + "°"
const rangeText = metres => metres > 1000 ? (metres / 1000).toFixed(2) + " km" : Math.round(metres) + " m"
const put = (node, x, y) => {
    node.style.left = x + "px"
    node.style.top = y + "px"
}
const buttons = [...document.querySelectorAll("[data-key]")]
function compass(heading, bearing) {
    const rose = el("rose")
    const first = Math.floor(heading / 15)
    const cardinals = ["N","NE","E","SE","S","SW","W","NW"]
    if (!rose.children.length) {
        for (let i = 0; i < 9; i++) rose.append(document.createElement("i"))
    }
    for (let i = 0; i < 9; i++) {
        const step = (first + i - 4) * 15
        const dial = (step + 360) % 360
        const node = rose.children[i]
        node.textContent = dial % 45 ? "" : cardinals[dial / 45]
        node.style.left = 50 + (step - heading) * 100 / 105 + "%"
    }
    el("needle").style.left = clamp(50 + bearing * 180 / Math.PI * 100 / 105, 3, 97) + "%"
    text("course", angle(heading))
}

function reticle(approach) {
    function dot(id, { right, back }) {
        const factor = 50 / Math.max(1, Math.hypot(right, back) / 1.34)
        el(id).setAttribute("transform", `translate(${right * factor} ${back * factor})`)
    }
    dot("plane-dot",approach.craft)
    dot("stop-dot",approach.stop)
    el("landing").classList.toggle("capture", approach.can_stop_inside)
    el("landing").classList.toggle("safe", approach.is_aligned)
    text("brake-info", approach.is_aligned ? "Lined up" : approach.can_stop_inside ? "Brake now" : "Stop in " + rangeText(approach.braking))
    text("limits", "Miss " + rangeText(approach.miss))
}

function beacon({ now, parts }) {
    const { ending, navigation } = now.flight
    const node = el("beacon")
    const [u, v, depth] = parts.beacon
    const end = ending || navigation.range < 215
    node.hidden = !!end
    if (end) return
    const ahead = depth > 0
    const side = !ahead || u < .06 || u > .94
    const left = ahead ? u < .5 : navigation.turn < 0
    const position = side ? (left ? .08 : .88) : u
    const y = side ? innerHeight * .42 : v * innerHeight - 14
    const label = rangeText(navigation.range)
    node.classList.toggle("out", side)
    text("beacon", side ? (left ? "‹ " + label : label + " ›") : label)
    const x = clamp(position * innerWidth,55,innerWidth - 113)
    const half = node.offsetWidth / 2
    let high = 55
    for (const instrument of el("target").parentElement.children) {
        const rect = instrument.getBoundingClientRect()
        if (x + half > rect.left && x - half < rect.right) high = Math.max(high, rect.bottom + node.offsetHeight + 6)
    }
    put(node,x,clamp(y,high,innerHeight * .58))
}

function stampGauge({ now }, path) {
    const { clock: tick, ending, navigation, receipts, stamps } = now.flight
    const next = stamps.passes.length, start = receipts.length * 3
    const last = stamps.passes[next-1]
    const recent = next > start && tick - last.tick < 55
    const show = path && !ending && navigation.range >= 215 && (stamps.climb !== null || recent)
    visible("stamp-strip",!!show)
    if (!show) return
    const pips = el("ink").children
    for (let i=0;i<3;i++) {
        const id = start+i
        pips[i].className = id===next ? "due" : id>next ? "" : stamps.passes[id].points ? "taken" : "miss"
    }
    const dy = Math.round(stamps.climb ?? 0)
    const offset = Math.abs(dy)<2 ? "Level" : (dy>0 ? "↑ " : "↓ ")+Math.abs(dy)+" m"
    text("seal", recent ? (last.points ? `+${last.points} pts` : "Missed") : `Ring ${offset}`)
}

const raceTime = ms => (Math.abs(ms)/1000).toFixed(ms && Math.abs(ms)<10 ? 3 : 2)+" s"
const timeGap = ms => !ms ? "Level" : raceTime(ms) + (ms<0 ? " ahead" : " behind")

function raceClock({ now, parts }, enabled) {
    const { rival } = now
    visible("split-clock",!!rival)
    if (!rival) return
    const split = rival.splits.at(-1)
    const [distance, right, ahead] = parts.ghost_offset
    const label = !split ? "Ghost" : split.gate===4 ? "Pad "+split.leg : "Ring "+split.gate
    const arrow = "↑↗→↘↓↙←↖"[(8+Math.round(Math.atan2(right,ahead)*4/Math.PI))%8]
    const direction = Math.hypot(right,ahead) >= 1 ? arrow+" " : ""
    const place = rival.ghost_ending ? "Landed" : direction+rangeText(distance)
    el("split-clock").setAttribute("aria-pressed",String(enabled))
    el("split-gap").dataset.ahead = String(split ? Math.sign(split.gap_ms) : 0)
    text("rival-status",label+" · "+(enabled ? place : "Hidden"))
    text("split-gap",split ? timeGap(split.gap_ms) : "Target "+raceTime(rival.target_ms))
}

const standings = { Racing: "Racing", Won: "Race won", Lost: "Race lost", Tied: "Dead heat", DidNotFinish: "Did not finish" }

function raceSummary({ now }) {
    const { rival, flight } = now
    visible("race",flight.ending === "Delivered")
    visible("comparison",!!rival)
    el("comparison").open = false
    if (!rival) return
    const signed = (n,places) => (n<0 ? "−" : n>0 ? "+" : "") + Math.abs(n).toFixed(places)
    const target = "Target "+raceTime(rival.target_ms)
    const split = rival.splits.at(-1)
    text("race-title",standings[rival.standing])
    text("race-gap",split ? timeGap(split.gap_ms) : target)
    text("race-detail",`${target} · ${rival.target_score} delivery points · ${rival.target_stamps} stamp points. Negative times mean seconds gained.`)
    visible("race-table",!!split)
    el("splits").replaceChildren()
    for (const { leg, gate, gap_ms, sector_ms, stamps } of rival.splits) {
        const row = el("splits").insertRow()
        row.insertCell().textContent = gate===4 ? "Stop "+leg : "L"+leg+" R"+gate
        for (const [value, label, gain] of [
            [sector_ms, signed(sector_ms/1000,3), sector_ms<0], [gap_ms, signed(gap_ms/1000,3), gap_ms<0],
            [stamps, signed(stamps,0), stamps>0],
        ]) {
            const cell = row.insertCell()
            cell.textContent = label
            if (value) cell.className = gain ? "gain" : "loss"
        }
    }
}

function windGauge({ now }, windy) {
    visible("wind", windy)
    if (!windy) return
    const { breeze, flight } = now
    const dock = !!flight.craft.status.Docked
    const speed = dock ? breeze.aloft_speed : breeze.speed
    const heading = dock ? breeze.aloft_heading : breeze.heading
    el("flow").style.transform = `rotate(${heading-flight.navigation.heading}deg)`
    el("flow").style.opacity = speed >= .5 ? 1 : .35
    text("strength",Math.round(speed)+" m/s")
    const local = speed < .5 ? "Calm" : "Wind " + angle(heading)
    const target = flight.navigation.range < 120 ? local : "Aim " + angle(breeze.aim)
    text("steer",dock ? "Aloft " + angle(heading) : target)
}

function coach({ book, now }, state) {
    const { approach, flight } = now
    const keys = buttons.filter(key => now.suggested & +key.dataset.key).map(key => key.querySelector("kbd").textContent)
    let message = book.advice.find(({ id }) => id === approach.advice).call
    let suggestion = keys.join(" + ")
    if (approach.advice === "Charge") message = `Charge ${Math.ceil(approach.charge_seconds)} s`
    if (approach.has_no_power) { message = "Power lost"; suggestion = "" }
    if (flight.ending) { message = named(book.endings, flight.ending); suggestion = "" }
    if (now.is_guided) {
        message = now.can_charge && now.held === 2 ? "Director · Charging" : "Director flying"
        suggestion = "E to take over"
    } else if (state.replay) {
        message = state.running ? "Replay" : "Replay paused"
        suggestion = ""
    }
    text("callout",message)
    text("suggest",suggestion)
    el("coach").classList.toggle("danger",now.is_urgent && !now.is_guided)
    el("coach").classList.toggle("okay",approach.is_aligned && !now.is_guided)
}

function instruments(engine, state, camera) {
    const { book, now } = engine
    const { flight } = now
    const { craft, ending, navigation } = flight
    const job = jobCard(book, flight.job)
    const stops = flight.receipts.length
    const target = navigation.destination ?? craft.status.Docked?.pad ?? navigation.nearest
    text("leg", `${state.replay ? "Replay" : "Stop"} ${Math.min(stops + 1, job.legs.length)} / ${job.legs.length} · ${Math.round(flight.load*100)}% load`)
    text("next-field",named(book.fields, target))
    text("range",ending ? named(book.endings, ending) : `${rangeText(navigation.range)} · ${angle(navigation.bearing)} · ${navigation.altitude} m`)
    text("clock",clock(Math.ceil(flight.seconds_left)))
    const charge = craft.charge / 1.8
    text("charge",Math.ceil(charge) + "%")
    el("charge").classList.toggle("warn",charge < 14)
    el("clock").classList.toggle("warn",flight.seconds_left <= 20)
    const climb = craft.velocity.y
    text("speed",Math.round(navigation.speed) + " m/s")
    text("clearance",Math.round(navigation.clearance) + " m")
    text("elevation",Math.round(craft.position.y) + " m")
    text("vertical",(climb > .05 ? "+" : "") + (Math.abs(climb) < .05 ? "0" : climb.toFixed(1)) + " m/s")
    compass(navigation.heading,navigation.turn)
    windGauge(engine,job.sky !== "Clear" && !ending)
    stampGauge(engine,camera.path)
    raceClock(engine,camera.rival)
    beacon(engine)
    visible("landing",!ending && craft.status === "Flying" && navigation.range < 215)
    if (!el("landing").hidden) reticle(now.approach)
    coach(engine,state)
    el("pilot").setAttribute("aria-pressed", String(now.is_guided))
    el("pilot").querySelector("span").textContent = now.is_guided ? "Cancel" : "Assist"
    visible("rate", now.is_guided)
    for (const key of buttons) key.classList.toggle("active", !!(state.mask & +key.dataset.key))
    if (state.replay) {
        el("seek").max = now.recorded
        el("seek").value = flight.clock
        text("stamp",clock(flight.clock / book.ticks_per_second) + " / " + clock(now.recorded / book.ticks_per_second))
        text("playback",state.running ? "Hold" : "Play")
        el("takeover").disabled = !!ending
    }
}

const jobCard = (book, id) => book.jobs.find(job => job.id === id)

function atlas({ book, now, parts }) {
    const { flight, rival } = now
    const { craft, ending, navigation } = flight
    const job = jobCard(book, flight.job)
    const place = id => {
        const i = 3 * book.fields.findIndex(field => field.id === id)
        return [parts.pads[i] * innerWidth, parts.pads[i + 1] * innerHeight]
    }
    const pins = el("pins")
    pins.replaceChildren()
    const svg = el("map-line")
    svg.replaceChildren()
    let last = "SparQuay"
    for (const [stop, id] of job.legs.entries()) {
        const path = document.createElementNS("http://www.w3.org/2000/svg","line")
        const done = flight.receipts.length
        const tone = stop < done ? "#8dffd0" : stop === done ? "#ffb542" : "#fff3c9"
        const [x1, y1] = place(last), [x2, y2] = place(id)
        const attrs = { x1, y1, x2, y2, stroke:tone, "stroke-width":3, "stroke-dasharray":stop === done ? "none" : "6 7" }
        for(const [name,value] of Object.entries(attrs))path.setAttribute(name,value)
        svg.append(path)
        last = id
    }
    for (const field of book.fields) {
        const label = document.createElement("span")
        label.className = "pin" + (navigation.destination === field.id ? " current" : "")
        label.textContent = field.name
        const sub = document.createElement("small")
        sub.textContent = `${now.pad_altitudes[book.fields.indexOf(field)]} m${field.has_charger ? " ϟ" : ""}`
        label.append(sub)
        put(label,...place(field.id))
        pins.append(label)
    }
    if (rival) {
        const marker = document.createElement("span")
        marker.id = "ghost-pin"
        marker.title = "Replay · "+rangeText(parts.ghost_offset[0])
        put(marker,parts.ghost_mark[0]*innerWidth + (rival.ghost_status.Docked ? 52 : 0),parts.ghost_mark[1]*innerHeight)
        pins.append(marker)
    }
    const here = document.createElementNS("http://www.w3.org/2000/svg","svg")
    here.id = "location"
    const arrow = document.createElementNS(here.namespaceURI,"use")
    arrow.setAttribute("href","#auto")
    here.append(arrow)
    here.style.transform = `translate(-50%,-50%) rotate(${craft.heading}rad)`
    put(here,parts.courier[0]*innerWidth + (craft.status.Docked ? -52 : 0),parts.courier[1]*innerHeight)
    pins.append(here)
    text("map-id",`Chart ${pad(flight.chart,4)} · 4.8 km`)
    text("map-name",job.name)
    text("map-hint",ending ? named(book.endings, ending) : `Next · ${named(book.fields, navigation.destination)}`)
}

const lossAdvice = {
    Terrain: "Land inside a marked circle. Climb early to clear the slopes.",
    HardLanding: "Brake to 10 m/s or less and level the wings before lowering. Keep sink below 4.5 m/s.",
    Water: "The lake is too deep for a landing. Rise early and hold your altitude.",
    OffChart: "Stay within the chart and below the 1,100 m ceiling.",
}

function closing({ book, now }) {
    const { clock: tick, craft, ending, navigation, score, seconds_left } = now.flight
    const par = jobCard(book, now.flight.job).par_seconds
    switch (ending) {
        case "Delivered": return `${score} points. ${tick <= par * book.ticks_per_second ? "Includes a 100-point time bonus." : "Finish by " + clock(par) + " for 100 extra points."}`
        case "Wrecked": return lossAdvice[craft.status.Lost.cause]
        case "Late": return "The bag missed its connection. Try braking later or flying a tighter line."
        case "Stranded": return "Recharge at Spar Quay, Rookstead or Blueglass before heading out again."
    }
    const next = named(book.fields, navigation.destination)
    return `Next stop · ${next}, ${rangeText(navigation.range)} away. ${clock(Math.ceil(seconds_left))} left.`
}

function summary(engine, logKind) {
    const { book, now } = engine
    const { chart, clock: tick, craft, ending, receipts, stamps } = now.flight
    const job = jobCard(book, now.flight.job)
    const title = ending === "Wrecked" ? named(book.losses, craft.status.Lost.cause) : named(book.endings, ending)
    text("log-label",`${job.name} · ${pad(chart,4)}${[""," · Assisted"," · Practice"," · Imported"][logKind]}`)
    text("log-title",ending ? title : "Flight paused")
    text("summary",closing(engine))
    const box = el("summary-metrics")
    box.replaceChildren()
    for (const [label,value] of [["Stops",receipts.length+" / "+job.legs.length],
        ["Elapsed",(tick/book.ticks_per_second).toFixed(2)+" s"],["Distance",rangeText(craft.metres)]]) {
        const field = document.createElement("span")
        field.textContent = label
        const amount = document.createElement("b")
        amount.textContent = value
        field.append(amount)
        box.append(field)
    }
    const medal = book.badges.indexOf(stamps.badge)
    visible("stamps", !!stamps.passes.length)
    text("stamp-count",`Sky stamps · ${stamps.hits}/${stamps.rings}`)
    text("stamp-score",(medal ? stamps.badge+" · " : "")+stamps.points+" pts")
    el("stamps").dataset.medal = medal
    el("receipts").replaceChildren()
    for (const { pad: field, offset, quality } of receipts) {
        const line = document.createElement("div")
        line.textContent = named(book.fields, field)
        const score = document.createElement("b")
        score.textContent = `${offset.toFixed(1)} m · ${quality}/100`
        line.append(score)
        el("receipts").append(line)
    }
    visible("resume",!ending)
    visible("again",!!ending)
    text("again",now.rival ? "Rematch" : ending === "Delivered" ? "Fly again" : "Try again")
    raceSummary(engine)
    for (const id of ["back","replay-start","download"]) el(id).disabled = !tick
}
