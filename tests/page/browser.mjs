import { spawn } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { once } from "node:events"
import { strict as assert } from "node:assert"

const OFFLINE = pathToFileURL(resolve("build/apogee.html")).href

export async function inGame(check, { manualClock = false, url = OFFLINE, flags = [] } = {}) {
    const folder = mkdtempSync(join(process.env.RUNNER_TEMP ?? join(homedir(), ".cache"), "apogee-"))
    const chrome = spawn(process.env.CHROMIUM || "chromium", [
        "--headless=new", "--no-first-run", "--no-default-browser-check",
        "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
        "--disable-extensions", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-sync", "--no-pings",
        "--disable-background-networking", "--disable-component-update",
        "--disable-domain-reliability", "--disable-client-side-phishing-detection",
        "--disable-features=OptimizationHints,MediaRouter,OptimizationGuideModelDownloading",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--mute-audio", "--disable-default-apps", ...flags,
        "--user-data-dir=" + join(folder, "profile"), "--remote-debugging-pipe", "about:blank",
    ], {
        stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"],
        env: { ...process.env, TMPDIR: folder, XDG_CONFIG_HOME: folder, CHROMIUM_USER_FLAGS: "" },
    })
    let index = 0, packet = "", diagnostic = ""
    const waiting = new Map(), failures = []
    const deadline = setTimeout(() => chrome.kill("SIGKILL"), 90000)
    chrome.stderr.on("data", text => { diagnostic = (diagnostic + text).slice(-2000) })
    chrome.stdio[4].setEncoding("utf8").on("data", part => {
        packet += part
        const batch = packet.split("\0")
        packet = batch.pop()
        for (const text of batch) {
            const event = JSON.parse(text)
            if (event.method === "Runtime.exceptionThrown") failures.push(event.params.exceptionDetails)
            const asked = event.method === "Network.requestWillBeSent" && event.params.request.url
            if (/^https?:/.test(asked) && !asked.startsWith(url)) failures.push("Asked another host for " + asked)
            if (event.method === "Log.entryAdded" && event.params.entry.level === "error") failures.push(event.params.entry.text)
            const promise = waiting.get(event.id)
            if (!promise) continue
            waiting.delete(event.id)
            if (event.error) promise.reject(Error(event.error.message))
            else promise.resolve(event.result)
        }
    })
    const terminate = error => {
        for (const task of waiting.values()) task.reject(error)
        waiting.clear()
    }
    chrome.once("exit", () => terminate(Error("Chromium exited: " + diagnostic)))
    chrome.once("error", terminate)
    function send(method, params = {}, sessionId) {
        const id = ++index
        return new Promise((resolve, reject) => {
            waiting.set(id, { resolve, reject })
            chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0")
        })
    }
    try {
        const { targetId } = await send("Target.createTarget", { url: "about:blank" })
        const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true })
        const command = (method, params) => send(method, params, sessionId)
        await command("Page.enable")
        if (manualClock) await command("Page.addScriptToEvaluateOnNewDocument", { source: `
            let now = 1000, waiting = []
            window.requestAnimationFrame = fn => waiting.push(fn)
            window.pulse = (delta = 0) => {
                now += delta
                const next = waiting
                waiting = []
                for (const fn of next) fn(now)
                return next.length
            }
        ` })
        await command("Runtime.enable")
        await command("Network.enable")
        await command("Log.enable")
        await command("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] })
        const size = (width, height) => command("Emulation.setDeviceMetricsOverride", {
            width, height, mobile: false, deviceScaleFactor: 1,
        })
        await size(1440, 900)
        const evaluate = async expression => {
            const item = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
            if (item.exceptionDetails) throw Error(item.exceptionDetails.exception?.description || item.exceptionDetails.text)
            return item.result.value
        }
        const navigate = async () => {
            await command("Page.navigate", { url })
            for (let i = 0; i < 80; i++) {
                if (await evaluate("!!document.body?.dataset.ready || document.body?.dataset.view === 'still'")) return
                await new Promise(resolve => setTimeout(resolve, 25))
            }
            throw Error("Game never appeared: " + JSON.stringify(failures))
        }
        const click = async selector => {
            const where = await evaluate(`(() => {
                const node = document.querySelector(${JSON.stringify(selector)})
                if (!node || node.disabled) return null
                node.scrollIntoView({ block: "nearest" })
                const r = node.getBoundingClientRect()
                return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
            })()`)
            assert(where, "Cannot click " + selector)
            for (const type of ["mousePressed", "mouseReleased"]) {
                await command("Input.dispatchMouseEvent", { type, ...where, button: "left", clickCount: 1 })
            }
        }
        const key = async key => {
            const keyCode = key === "Enter" ? 13 : key === "Escape" ? 27 : key.toUpperCase().charCodeAt(0)
            for (const type of ["keyDown", "keyUp"]) {
                await command("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode: keyCode })
            }
        }
        const shot = async name => {
            mkdirSync("build/screens", { recursive: true })
            const { data } = await command("Page.captureScreenshot", { format: "png" })
            writeFileSync("build/screens/" + name + ".png", Buffer.from(data, "base64"))
        }
        await navigate()
        await check({ command, size, evaluate, click, key, shot, navigate, folder })
        assert.deepEqual(failures, [])
    } finally {
        if (chrome.exitCode === null && chrome.signalCode === null && chrome.pid) {
            const closed = once(chrome, "exit")
            await send("Browser.close").catch(() => {})
            await closed
        }
        clearTimeout(deadline)
        rmSync(folder, { recursive: true, force: true, maxRetries: 3 })
    }
}
