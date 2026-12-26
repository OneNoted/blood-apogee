import { strict as assert } from "node:assert"
import { once } from "node:events"
import { existsSync, readFileSync, statSync } from "node:fs"
import { createServer } from "node:http"
import { extname, join } from "node:path"
import { inGame } from "./browser.mjs"

const types = {
    ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".wasm": "application/wasm", ".svg": "image/svg+xml",
    ".png": "image/png", ".jpg": "image/jpeg", ".avif": "image/avif", ".woff2": "font/woff2",
}
const server = createServer((request, response) => {
    const asked = join("build/site", new URL(request.url, "http://site").pathname.replace(/^\/blood-apogee\//, "/"))
    const path = existsSync(asked) && statSync(asked).isDirectory() ? join(asked, "index.html") : asked
    response.writeHead(existsSync(path) ? 200 : 404, { "content-type": types[extname(path)] ?? "text/plain" })
    response.end(existsSync(path) ? readFileSync(path) : "")
}).listen(0, "127.0.0.1")
await once(server, "listening")
const url = `http://127.0.0.1:${server.address().port}/blood-apogee/`

const tools = ({ evaluate, command }) => ({
    read: selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).innerText.trim()`),
    view: () => evaluate("document.body.dataset.view"),
    write: async line => {
        await evaluate("document.getElementById('script').focus(); document.getElementById('script').select()")
        if (!line) await command("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", windowsVirtualKeyCode: 8 })
        for (const letter of line) await command("Input.insertText", { text: letter })
    },
    settle: () => evaluate("new Promise(done => setTimeout(done, 300))"),
    wide: () => evaluate("document.documentElement.scrollWidth <= innerWidth"),
    box: selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().toJSON()`),
})

async function flies(page) {
    const { size, click, key, evaluate } = page
    const { read, view, write, settle, wide, box } = tools(page)
    for (const [width, height] of [[1920, 1080], [1280, 800], [768, 1024], [390, 844], [360, 640]]) {
        await size(width, height)
        await settle()
        assert(await wide(), `the page is wider than ${width} px`)
        const [ticket, strip] = [await box(".ticket"), await box(".strip")]
        assert(ticket.bottom < strip.top && strip.bottom <= height + 1, `the first screen does not fit ${width} x ${height}`)
    }
    await size(844, 390)
    await settle()
    assert((await box("#start")).bottom <= 390, "the start button is below the edge of a phone held sideways")
    await size(1280, 800)
    await key("Enter")
    assert.equal(await view(), "flight")
    assert.deepEqual([(await box(".game")).height, (await box("#sky")).height], [800, 800])
    await key("Escape")
    await click("#return")
    assert.equal(await view(), "home")

    await click("label[for=job-5]")
    assert.equal(await read("#job-name"), "Frost line")
    assert.equal(await read("#fly"), "Fly Frost line")
    await key("ArrowDown")
    assert.equal(await read("#job-name"), "Last light")
    await key("m")
    assert.equal(await view(), "home", "a key pressed below the game reaches it")
    await click("#fly")
    assert.equal(await view(), "flight")
    assert.equal(await read("#next-field"), "Rookstead")
    await key("Escape")
    await click("#return")
    await settle()
    assert.equal(await evaluate("scrollY"), 0)
    await click("#next")
    assert(await evaluate("document.getElementById('job-0').checked"))

    await write("r75w780s170f320")
    assert.equal(await read("#verdict"), "Delivered after 26.08 s, 2 m from the centre. 523 points and gold stamps.")
    await click("#watch")
    assert.equal(await view(), "flight")
    await settle()
    assert.equal(await evaluate("document.getElementById('seek').max"), "1304")
    await click("#exit-replay")
    assert.equal(await read("#log-title"), "Delivered")
    await click("#return")
}

async function plans(page) {
    const { read, view, write } = tools(page)
    assert.equal(await view(), "still")
    assert.match(await read("#still"), /needs WebGL 2/)
    await write("r50w780s170f260")
    assert.equal(await read("#verdict"), "Delivered after 24.64 s, 2 m from the centre. 526 points and silver stamps.")
    for (const [line, verdict] of [
        ["r50 w780", /^After 16\.60 s you are 102 m from Lark Island at 68 m\/s/], ["r50w900s170f260", /^Terrain strike after/],
        ["", /^Write a key/], ["rf20", /^Unknown or conflicting control at character 2\.$/], ["w99999", /^A flight has at most 18000 ticks/],
        ["r50w", /^Expected a number of ticks after the controls at character 4/], ["R50 W780", /^After 16\.60 s/],
    ]) {
        await write(line)
        assert.match(await read("#verdict"), verdict)
    }
}

await inGame(flies, { url })
await inGame(plans, { url, flags: ["--disable-3d-apis"] })
server.close()
console.log("Landing page at five sizes, first screen, jobs, flight script, and the planner without WebGL.")
