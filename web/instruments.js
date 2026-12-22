const el = id => document.getElementById(id)
const text = (id, value) => {
    const node = el(id)
    if (node.textContent !== String(value)) node.textContent = String(value)
}
const pad = (n, width = 2) => String(n).padStart(width,"0")
const clock = seconds => `${Math.floor(seconds / 60)}:${pad(Math.floor(seconds % 60))}`
const visible = (id, yes) => { el(id).hidden = !yes }
const show = id => document.querySelectorAll("body>section").forEach(s => { s.hidden = s.id !== id })

function offer(board, seed, job, best, carry, record) {
    const card = board.jobs[job]
    text("chart-number", pad(seed, 4))
    const [rank,score] = (record || "0/0").split("/").map(Number)
    const stamp = board.badges[rank] && rank ? `★ ${board.badges[rank]} ${score}` : card.level
    text("rank", `Job ${pad(job+1)} / ${pad(board.jobs.length)} · ${stamp}`)
    text("job-name", card.name)
    text("notice", card.notice)
    text("stops", card.legs.length === 1 ? "1 stop" : `${card.legs.length} stops`)
    text("deadline", clock(card.deadline))
    text("best", best ? `Best ${best}` : `Par ${clock(card.par)}`)
    visible("continue", !!carry)
}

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

function reticle(deck) {
    function dot(id, x, z) {
        const factor = 50 / Math.max(1, Math.hypot(x, z) / 1.34)
        el(id).setAttribute("transform", `translate(${x * factor} ${z * factor})`)
    }
    dot("plane-dot",deck[1],deck[2])
    dot("stop-dot",deck[3],deck[4])
    el("landing").classList.toggle("capture", !!deck[11])
    el("landing").classList.toggle("safe", !!deck[12])
    text("brake-info", deck[12] ? "Lined up" : deck[11] ? "Brake now" : "Stop in " + rangeText(deck[8]))
    text("limits", "Miss " + rangeText(deck[9]))
}

function beacon(frame, rig) {
    const node = el("beacon")
    const ahead = rig[59] > 0
    const u = rig[57], v = rig[58]
    const end = frame[4] || frame[63] < 215
    node.hidden = !!end
    if (end) return
    const side = !ahead || u < .06 || u > .94
    const left = ahead ? u < .5 : frame[64] < 0
    const position = side ? (left ? .08 : .88) : u
    const y = side ? innerHeight * .42 : v * innerHeight - 14
    const label = rangeText(frame[63])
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

function stampGauge(engine, path) {
    const { frame, stamps } = engine
    const next = stamps[6], start = frame[5]*3
    const k = 26+10*(next-1)
    const recent = next > start && frame[3]-stamps[k] < 55
    const show = path && !frame[4] && frame[63] >= 215 && (stamps[10] || recent)
    visible("stamp-strip",!!show)
    if (!show) return
    const pips = el("ink").children
    for (let i=0;i<3;i++) {
        const id = start+i
        pips[i].className = id===next ? "due" : id>next ? "" : stamps[29+10*id] ? "taken" : "miss"
    }
    const dy = Math.round(stamps[13])
    const offset = Math.abs(dy)<2 ? "Level" : (dy>0 ? "↑ " : "↓ ")+Math.abs(dy)+" m"
    const points = stamps[k+3]
    text("seal", recent ? (points ? `+${points} pts` : "Missed") : `Ring ${offset}`)
}

const raceTime = ms => (Math.abs(ms)/1000).toFixed(ms && Math.abs(ms)<10 ? 3 : 2)+" s"
const timeGap = ms => !ms ? "Level" : raceTime(ms) + (ms<0 ? " ahead" : " behind")
const splitOffset = card => 8+(card[1]-1)*7

function raceClock(engine, enabled) {
    visible("split-clock",engine.racing)
    if (!engine.racing) return
    const { card, moving, model } = engine
    const k = splitOffset(card)
    const gap = card[1] ? timeGap(card[k+4]) : "Target "+raceTime(card[2])
    const label = !card[1] ? "Ghost" : card[k+1]===4 ? "Pad "+card[k] : "Ring "+card[k+1]
    const angle = Math.atan2(model[20],model[22])
    const arrow = "↑↗→↘↓↙←↖"[(8+Math.round(angle*4/Math.PI))%8]
    const direction = Math.hypot(model[20],model[22]) >= 1 ? arrow+" " : ""
    const distance = moving[4] ? "Landed" : direction+rangeText(model[19])
    el("split-clock").setAttribute("aria-pressed",String(enabled))
    el("split-gap").dataset.ahead = String(card[1] && Math.sign(card[k+4]))
    text("rival-status",label+" · "+(enabled ? distance : "Hidden"))
    text("split-gap",gap)
}

function raceSummary(engine) {
    const { racing, card, frame } = engine
    visible("race",frame[4] === 1)
    visible("comparison",racing)
    el("comparison").open = false
    if (!racing) return
    const signed = (n,places) => (n<0 ? "−" : n>0 ? "+" : "") + Math.abs(n).toFixed(places)
    const status = ["Racing","Race won","Race lost","Dead heat","Did not finish"][card[0]]
    const target = "Target "+raceTime(card[2])
    text("race-title",status)
    text("race-gap",card[1] ? timeGap(card[splitOffset(card)+4]) : target)
    text("race-detail",`${target} · ${card[3]} delivery points · ${card[4]} stamp points. Negative times mean seconds gained.`)
    visible("race-table",!!card[1])
    el("splits").replaceChildren()
    for (let i=0; i<card[1]; i++) {
        const k = 8+7*i
        const title = card[k+1]===4 ? "Stop "+card[k] : "L"+card[k]+" R"+card[k+1]
        const row = el("splits").insertRow()
        row.insertCell().textContent = title
        for (const column of [5,4,6]) {
            const cell = row.insertCell()
            const value = card[k+column]
            cell.textContent = column===6 ? signed(value,0) : signed(value/1000,3)
            if (value) cell.className = (column===6 ? value>0 : value<0) ? "gain" : "loss"
        }
    }
}

function instruments(engine, board, rig, state, camera) {
    const { frame, deck } = engine
    const current = board.fields[frame[55]]
    const complete = frame[4] !== 0
    const target = current || board.fields[frame[8]] || board.fields[frame[62]]
    const leg = Math.min(frame[5] + 1, frame[75])
    text("leg", `${state.replay ? "Replay" : "Stop"} ${leg} / ${frame[75]} · ${Math.round(frame[56]*100)}% load`)
    text("next-field",target.name)
    text("range",complete ? board.results[frame[4]] : `${rangeText(frame[63])} · ${angle(frame[66])} · ${frame[67]} m`)
    text("clock",clock(Math.ceil(frame[79])))
    text("charge",Math.ceil(frame[78]) + "%")
    el("charge").classList.toggle("warn",frame[78] < 14)
    el("clock").classList.toggle("warn",frame[79] <= 20)
    text("speed",Math.round(frame[61]) + " m/s")
    text("clearance",Math.round(frame[60]) + " m")
    text("elevation",Math.round(frame[11]) + " m")
    text("vertical",(frame[14] > .05 ? "+" : "") + (Math.abs(frame[14]) < .05 ? "0" : frame[14].toFixed(1)) + " m/s")
    compass(frame[65],frame[64])
    const windy = board.jobs[frame[2]].sky > 0 && !complete
    visible("wind", windy)
    if (windy) {
        const { weather } = engine
        const dock = frame[7] === 0
        const speed = weather[dock ? 14 : 3]
        const heading = weather[dock ? 15 : 4]
        el("flow").style.transform = `rotate(${heading-frame[65]}deg)`
        el("flow").style.opacity = speed >= .5 ? 1 : .35
        text("strength",Math.round(speed)+" m/s")
        const local = speed < .5 ? "Calm" : "Wind " + angle(heading)
        const target = frame[63] < 120 ? local : "Aim " + angle(weather[13])
        text("steer",dock ? "Aloft " + angle(heading) : target)
    }
    stampGauge(engine,camera.path)
    raceClock(engine,camera.rival)
    beacon(frame,rig)
    visible("landing",!complete && frame[7] === 1 && frame[63] < 215)
    if (!el("landing").hidden) reticle(deck)
    let message = board.calls[deck[0]]
    let suggestion = buttons.filter(key => deck[22] & +key.dataset.key).map(key => key.querySelector("kbd").textContent).join(" + ")
    if (deck[0] === 2) message = `Charge ${Math.ceil(deck[15])} s`
    if (deck[13]) { message = "Power lost"; suggestion = "" }
    if (complete) { message = board.results[frame[4]]; suggestion = "" }
    if (engine.guided) {
        message = frame[77] && state.mask === 2 ? "Director · Charging" : "Director flying"
        suggestion = "E to take over"
    } else if (state.replay) {
        message = state.running ? "Replay" : "Replay paused"
        suggestion = ""
    }
    text("callout",message)
    text("suggest",suggestion)
    el("coach").classList.toggle("danger",!!deck[23] && !engine.guided)
    el("coach").classList.toggle("okay",!!deck[12] && !engine.guided)
    el("pilot").setAttribute("aria-pressed", String(engine.guided))
    el("pilot").querySelector("span").textContent = engine.guided ? "Cancel" : "Assist"
    visible("rate", engine.guided)
    for (const key of buttons) key.classList.toggle("active", !!(state.mask & +key.dataset.key))
    if (state.replay) {
        el("seek").max = engine.length
        el("seek").value = frame[3]
        text("stamp",clock(frame[3] / board.hz) + " / " + clock(engine.length / board.hz))
        text("playback",state.running ? "Hold" : "Play")
        el("takeover").disabled = !!frame[4]
    }
}

function atlas(engine, board, rig) {
    const {frame,pads} = engine
    const job = board.jobs[frame[2]]
    const x = i => rig[36 + i * 3] * innerWidth
    const y = i => rig[37 + i * 3] * innerHeight
    const pins = el("pins")
    pins.replaceChildren()
    const svg = el("map-line")
    svg.replaceChildren()
    let last = 0
    for (const [stop, id] of job.legs.entries()) {
        const path = document.createElementNS("http://www.w3.org/2000/svg","line")
        const tone = stop < frame[5] ? "#8dffd0" : stop === frame[5] ? "#ffb542" : "#fff3c9"
        const attrs = { x1:x(last), y1:y(last), x2:x(id), y2:y(id), stroke:tone,
            "stroke-width":3, "stroke-dasharray":stop === frame[5] ? "none" : "6 7" }
        for(const [name,value] of Object.entries(attrs))path.setAttribute(name,value)
        svg.append(path)
        last = id
    }
    for (const [i, field] of board.fields.entries()) {
        const label = document.createElement("span")
        label.className = "pin" + (frame[55] === i ? " current" : "")
        label.textContent = field.name
        const sub = document.createElement("small")
        sub.textContent = `${pads[i*4+1]} m${field.charge ? " ϟ" : ""}`
        label.append(sub)
        put(label,x(i),y(i))
        pins.append(label)
    }
    if (engine.racing) {
        const marker = document.createElement("span")
        marker.id = "ghost-pin"
        marker.title = "Replay · "+rangeText(engine.model[19])
        put(marker,engine.model[16]*innerWidth + (engine.moving[7]===0 ? 52 : 0),engine.model[17]*innerHeight)
        pins.append(marker)
    }
    const here = document.createElementNS("http://www.w3.org/2000/svg","svg")
    here.id = "location"
    const arrow = document.createElementNS(here.namespaceURI,"use")
    arrow.setAttribute("href","#auto")
    here.append(arrow)
    here.style.transform = `translate(-50%,-50%) rotate(${frame[16]}rad)`
    put(here,rig[54]*innerWidth + (frame[7]===0 ? -52 : 0),rig[55]*innerHeight)
    pins.append(here)
    text("map-id",`Chart ${pad(frame[1],4)} · 4.8 km`)
    text("map-name",job.name)
    text("map-hint",frame[4] ? board.results[frame[4]] : `Next · ${board.fields[frame[55]].name}`)
}

function summary(engine, board, logKind) {
    const {frame} = engine
    const result = frame[4], job = board.jobs[frame[2]]
    const done = !!result
    const reason = board.conditions[frame[7]]
    text("log-label",`${job.name} · ${pad(frame[1],4)}${[""," · Assisted"," · Practice"," · Imported"][logKind]}`)
    text("log-title",done ? (result === 2 ? reason : board.results[result]) : "Flight paused")
    const next = board.fields[frame[55]]
    let sub = next ? `Next stop · ${next.name}, ${rangeText(frame[63])} away. ${clock(Math.ceil(frame[79]))} left.` : ""
    if (result === 1) sub = `${frame[59]} points. ${frame[3] <= frame[57] ? "Includes a 100-point time bonus." : "Finish by " + clock(job.par) + " for 100 extra points."}`
    if (result === 2) sub = [
        "", "", "Land inside a marked circle. Climb early to clear the slopes.",
        "Brake to 10 m/s or less and level the wings before lowering. Keep sink below 4.5 m/s.",
        "The lake is too deep for a landing. Rise early and hold your altitude.",
        "Stay within the chart and below the 1,100 m ceiling.",
    ][frame[7]]
    if (result === 3) sub = "The bag missed its connection. Try braking later or flying a tighter line."
    if (result === 4) sub = "Recharge at Spar Quay, Rookstead or Blueglass before heading out again."
    text("summary",sub)
    const box = el("summary-metrics")
    box.replaceChildren()
    for (const [label,value] of [["Stops",frame[5]+" / "+frame[75]],["Elapsed",(frame[3]/board.hz).toFixed(2)+" s"],["Distance",rangeText(frame[22])]]) {
        const field = document.createElement("span")
        field.textContent = label
        const amount = document.createElement("b")
        amount.textContent = value
        field.append(amount)
        box.append(field)
    }
    const { stamps } = engine
    visible("stamps", !!stamps[6])
    text("stamp-count",`Sky stamps · ${stamps[7]}/${stamps[5]}`)
    text("stamp-score",(stamps[9] ? board.badges[stamps[9]]+" · " : "")+stamps[8]+" pts")
    el("stamps").dataset.medal = stamps[9]
    el("receipts").replaceChildren()
    for (let i = 0; i < frame[5]; i++) {
        const k = 25 + i * 6
        const line = document.createElement("div")
        line.textContent = board.fields[frame[k]].name
        const score = document.createElement("b")
        score.textContent = `${frame[k+2].toFixed(1)} m · ${frame[k+5]}/100`
        line.append(score)
        el("receipts").append(line)
    }
    visible("resume",!done)
    visible("again",done)
    text("again",engine.racing ? "Rematch" : result === 1 ? "Fly again" : "Try again")
    raceSummary(engine)
    for (const id of ["back","replay-start","download"]) el(id).disabled = !frame[3]
}
