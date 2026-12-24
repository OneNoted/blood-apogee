const BUTTONS = { w: 1, s: 2, a: 4, d: 8, r: 16, f: 32, x: 64 }
const RIVALS = [/[wsx]/g, /[ad]/g, /[rf]/g]
const LONGEST = 18000
const FULL = 190

let game, pilot

function readScript(line) {
    const tape = []
    let rest = line.toLowerCase().replaceAll(/\s+/g, ""), ticks = 0
    while (rest) {
        const [chord, keys, count] = /^([wsadrfx]{1,3}|\.)([1-9]\d{0,4})/.exec(rest) ?? []
        if (!chord) throw Error(`“${rest.slice(0, 8)}” does not start with a key and a number, like w780.`)
        if (RIVALS.some(rivals => keys.match(rivals)?.length > 1)) throw Error(`The keys in “${keys}” work against each other.`)
        const mask = [...keys].reduce((sum, key) => sum | (BUTTONS[key] ?? 0), 0)
        ticks += Number(count)
        tape.push({ keys: mask, ticks: Number(count), name: keys })
        rest = rest.slice(chord.length)
    }
    if (!ticks) throw Error("Write a key and a number, like r50.")
    if (ticks > LONGEST) throw Error("A flight lasts six minutes at most, 18000 ticks.")
    return tape
}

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
    return tape.map(({ keys, ticks, name }) => {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
        let line = `M${spot()}`
        for (let left = ticks; left > 0 && !pilot.now.flight.ending; left -= 10) {
            pilot.advance(Math.min(10, left), keys, false)
            line += `L${spot()}`
        }
        path.setAttribute("d", line)
        path.setAttribute("class", name)
        return path
    })
}

function rehearse() {
    const input = el("script")
    let tape
    try {
        tape = readScript(input.value)
        el("flown").replaceChildren(...trace(tape))
        text("verdict", describe(pilot.now.flight, pilot.book))
    } catch (error) {
        text("verdict", error.message)
    }
    input.setAttribute("aria-invalid", String(!tape))
    el("watch").disabled = !tape || !game
    return tape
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
