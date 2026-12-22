import { readFileSync, writeFileSync } from "node:fs"
import { json } from "./engine.mjs"

const read = path => readFileSync("web/" + path, "utf8")
const template = read("index.html")
const css = ["dispatch.css", "flight.css"].map(read).join("\n")
const scripts = ["renderer.js", "engine.js", "instruments.js", "radio.js", "game.js"].map(read).join("\n")
const assets = ["range.vert","range.frag","cloud.vert","cloud.frag","shadow.vert","shadow.frag"]
const shaders = Object.fromEntries(assets.map(name => [name, read(name)]))
const wasm = readFileSync("build/apogee.wasm").toString("base64")
const data = JSON.stringify([wasm, shaders, json("bulletin")]).replaceAll("<", "\\u003c")
const code = `(() => {
"use strict"
${scripts}
try {
    play(...${data})
} catch (error) {
    const failure = document.getElementById("failure")
    failure.textContent = error.message
    failure.hidden = false
    throw error
}
})()`
const html = template.replace("@@CSS@@", () => css).replace("@@GAME@@", () => code)
writeFileSync("build/apogee.html", html)
console.log(`build/apogee.html · ${Buffer.byteLength(html)} bytes · no external assets`)
