const FULL = 190

let game, pilot

function describe({ ending, clock, receipts, score, stamps, navigation, craft }, { losses }) {
    const seconds = (clock / 50).toFixed(2)
    if (ending === "Delivered") {
        const medal = stamps.badge === "Unranked" ? "no stamps" : `${stamps.badge.toLowerCase()} stamps`
        return `Delivered after ${seconds} s, ${Math.round(receipts[0].offset)} m from the centre. ${score} points and ${medal}.`
    }
    if (ending === "Wrecked") return `${named(losses, craft.status.Lost.cause)} after ${seconds} s, ${rangeText(navigation.range)} from Lark Island. The mail is late.`
    if (ending) return `Out of time after ${seconds} s, ${rangeText(navigation.range)} from Lark Island.`
    return `After ${seconds} s you are ${rangeText(navigation.range)} from Lark Island at ${Math.round(navigation.speed)} m/s. Add more keys.`
}

function trace(tape) {
    pilot.start(27, 0)
    const quay = pilot.now.flight.craft.position
    const spot = () => {
        const { x, y, z } = pilot.now.flight.craft.position
        return `${(quay.z - z).toFixed(1)} ${(FULL - y).toFixed(1)}`
    }
    return tape.map(({ keys, buttons, ticks }) => {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
        let line = `M${spot()}`
        for (let left = ticks; left > 0 && !pilot.now.flight.ending; left -= 10) {
            pilot.advance(Math.min(10, left), buttons, false)
            line += `L${spot()}`
        }
        path.setAttribute("d", line)
        path.setAttribute("class", keys)
        return path
    })
}

function explain({ runs, problem }) {
    if (problem) return `${problem[0].toUpperCase()}${problem.slice(1)}.`
    if (!runs.length) return "Write a key and a number, like r50."
}

function rehearse() {
    const plan = pilot.script(el("script").value.toLowerCase())
    const complaint = explain(plan)
    if (!complaint) el("flown").replaceChildren(...trace(plan.runs))
    text("verdict", complaint ?? describe(pilot.now.flight, pilot.book))
    el("script").setAttribute("aria-invalid", String(!!complaint))
    el("watch").disabled = !!complaint || !game
    return complaint ? null : plan.runs
}

function followJob(index) {
    el(`job-${index}`).checked = true
    text("fly", `Fly ${document.querySelector(`[for=job-${index}] strong`).textContent}`)
}

function stand(message) {
    document.body.dataset.view = "still"
    text("still", message)
    visible("still", true)
    visible("fly", false)
    visible("watch", false)
}

document.addEventListener("job", event => followJob(event.detail))

try {
    const module = await WebAssembly.compileStreaming(fetch("apogee.wasm"))
    pilot = flightEngine(module)
    el("script").addEventListener("input", rehearse)
    for (const example of document.querySelectorAll("[data-script]")) example.addEventListener("click", () => {
        el("script").value = example.dataset.script
        rehearse()
    })
    el("script-line").addEventListener("submit", event => {
        event.preventDefault()
        const tape = rehearse()
        if (tape) game?.perform(tape)
    })
    try {
        game = play(module, SHADERS)
        for (const choice of document.getElementsByName("job")) choice.addEventListener("change", () => game.choose(Number(choice.value)))
        el("fly").addEventListener("click", () => game.start(Number(document.querySelector("[name=job]:checked").value)))
    } catch (error) {
        stand("The game needs WebGL 2, and this browser does not offer it. Try a current Firefox, Chrome or Safari with hardware acceleration on. The picture shows the game, and you can still plan a flight below.")
    }
} catch {
    stand("The game could not be loaded. Check your connection and reload the page.")
}
