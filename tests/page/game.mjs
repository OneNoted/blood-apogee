import { strict as assert } from "node:assert"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { inGame } from "./browser.mjs"

const native = (...args) => execFileSync("build/apogee", args.map(String), { encoding: "utf8" })

const saveShots = process.argv.includes("--shots")
const group = process.argv.find(arg => arg.startsWith("--group="))?.slice(8)
const cases = { layout, flight, archive, tour, weather, stamps, racing, raceLayout, sound }

for (const [name, run] of Object.entries(cases)) {
    if (group && name !== group) continue
    await inGame(async actions => {
        const { key, click, size, shot, command, evaluate } = actions
        const pulse = (ms = 0) => evaluate(`pulse(${ms})`)
        const draw = async (width, height) => {
            await size(width,height)
            await evaluate("window.dispatchEvent(new Event('resize')); pulse()")
        }
        const read = id => evaluate(`document.getElementById("${id}").innerText`)
        const open = async id => { await click("#"+id); await pulse() }
        const press = async letter => { await key(letter); await pulse() }
        const snap = async name => { if (saveShots) await shot(name) }
        const event = (key,type) => command("Input.dispatchKeyEvent", {
            type, key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0),
        })
        const ticks = async count => {
            const value = await evaluate(`(() => {
                let ms = ${count*20}
                while (ms > 0) {
                    const d = Math.min(250, ms)
                    if (pulse(d) !== 1) return false
                    ms -= d
                }
                return true
            })()`)
            assert(value)
        }
        const hold = async (keys,n) => {
            for (const k of keys) await event(k,"keyDown")
            await ticks(n)
            for (const k of keys) await event(k,"keyUp")
        }
        await run({ ...actions, pulse, draw, read, open, press, snap, event, ticks, hold })
        assert.equal(await evaluate("document.getElementById('sky').getContext('webgl2').getError()"), 0)
        assert.equal(await read("failure"), "")
    }, { manualClock: true })
}
if (group && !(group in cases)) throw Error("Unknown browser test group")

async function layout({ draw, read, open, press, snap, evaluate }) {
    const sizes = [[1440,900],[320,568],[360,640],[390,844],[768,1024],[1024,768],[1120,680],
        [1366,768],[480,380],[568,320],[640,360],[740,360],[844,390],[960,540],[1920,850]]
    const fit = (label, selector) => fitBoxes(evaluate,label,selector)
    await snap("dispatch")
    await press("ArrowLeft")
    assert.equal(await read("job-name"), "Last light")
    for (let i=0; i<3; i++) await press("ArrowLeft")
    assert.equal(await read("job-name"), "The bell circuit")
    await press("ArrowRight")
    assert.equal(await read("job-name"), "Paper kites")
    for (const [w,h] of sizes) {
        await draw(w,h)
        await fit("Dispatch "+w, ".mast, h1, .ticket, #continue")
        await fit("Navigation "+w, ".mast .brand,.mast nav button")
        if (w === 390 || w === 568) await snap("dispatch-"+w)
    }
    await open("chart")
    await evaluate("document.getElementById('seed').value = '65535'")
    await open("chart-form .primary")
    assert.equal(await read("chart-number"),"65535")
    await open("board-map")
    assert.equal(await evaluate("document.querySelectorAll('.pin').length"),6)
    await snap("map")
    await press("Escape")
    await open("guide-book")
    assert(await evaluate("document.getElementById('instructions').open"))
    await press("Escape")
    await open("start")
    for (const [w,h] of sizes) {
        await draw(w,h)
        await fit("Flight "+w, "#target,.top-tools,.compass,#coach,#gauges,#buttons button,.edge-tools,#beacon")
        if ([1440,390,568].includes(w)) await snap("flight-"+w)
    }
    await press("c")
    await snap("nose")
    await open("view")
    await snap("orbit")
    await press("q")
    assert.equal(await evaluate("document.getElementById('path').getAttribute('aria-pressed')"),"false")
    await press("m")
    await draw(390,844)
    await snap("map-390")
    await fit("Portrait map",".pin, #back-map, .map-header, .map-legend")
    console.log(`Job board and cockpit at ${sizes.length} sizes, chart selection, guide, cameras and route map.`)
}

async function flight({ draw, read, open, press, snap, hold, ticks, evaluate }) {
    await draw(568,360)
    await press("Enter")
    assert.equal(await read("next-field"),"Lark Island")
    await ticks(35)
    assert.equal(await read("clock"),"1:10")
    await hold("r",50)
    await hold("w",780)
    assert.equal(await read("callout"),"Brake for the pad")
    assert.equal(await read("limits"),"Miss 2 m")
    await snap("braking")
    await hold("s",170)
    assert.equal(await read("brake-info"),"Lined up")
    await snap("descent")
    await hold("f",260)
    assert.equal(await read("log-title"),"Delivered")
    assert.match(await read("summary"),/^526 points/)
    assert.equal(await read("stamp-score"),"Silver · 225 pts")
    assert.match(await read("summary-metrics"),/24\.64 s/)
    await snap("delivered")
    await open("replay-start")
    await open("replay-rate")
    await ticks(25)
    assert.equal(await evaluate("Number(document.getElementById('seek').value)"),100)
    await evaluate("const slider=document.getElementById('seek'); slider.value=830; slider.dispatchEvent(new Event('input')); pulse()")
    assert.equal(await read("limits"),"Miss 2 m")
    await snap("replay")
    await open("takeover")
    await press("Escape")
    assert.match(await read("summary-metrics"),/16\.60 s/)
    await open("back")
    await open("pause")
    assert.match(await read("summary-metrics"),/11\.60 s/)
    await open("return")
    assert.equal(await read("best"),"Best 526")
    assert.match(await read("rank"),/SILVER 225/)
    await open("start")
    await evaluate("document.getElementById('log').dispatchEvent(new Event('close'))")
    await hold("wr",10)
    assert.notEqual(await read("vertical"),"0 m/s")
    await hold("wf",160)
    assert.equal(await read("log-title"),"Hard landing")
    await snap("hard-landing")
    await open("again")
    assert.equal(await read("charge"),"100%")
    console.log("Manual ferry in 24.64 s, 526 points, instant replay, branch, rewind, hard landing and restart.")
}

async function archive({ draw, read, open, press, snap, command, evaluate, folder, ticks, navigate, pulse }) {
    await draw(540,370)
    await open("start")
    const point = await evaluate("document.querySelector('[data-key=\"16\"]').getBoundingClientRect().toJSON()")
    const pos = { x: point.x + point.width*.5, y: point.y + point.height*.5 }
    await command("Input.dispatchMouseEvent", { type:"mousePressed", ...pos, button:"left", clickCount:1 })
    await ticks(50)
    await command("Input.dispatchMouseEvent", { type:"mouseReleased", ...pos, button:"left", clickCount:1 })
    await press("Escape")
    assert.match(await read("summary-metrics"),/1\.00 s/)
    await snap("pause")
    await command("Browser.setDownloadBehavior",{ behavior:"allow", downloadPath:folder })
    await open("download")
    const file = join(folder,"apogee-27-0-50.apg")
    for (let i=0; i<60 && !existsSync(file); i++) await new Promise(resolve=>setTimeout(resolve,25))
    assert(existsSync(file))
    assert.equal(native("load",file,"--script").trim(),"r50")
    await navigate()
    await open("continue")
    assert.equal(await read("log-title"),"Flight paused")
    assert.match(await read("summary-metrics"),/1\.00 s/)
    await open("return")
    const load = path => importLog(command,evaluate,pulse,path)
    const invalid = join(folder,"broken.apg")
    writeFileSync(invalid,readFileSync(file).subarray(1))
    await load(invalid)
    assert.match(await read("toast"),/valid Apogee/)
    await evaluate("document.getElementById('toast').hidden=true")
    const win = join(folder,"signed.apg")
    native("save",win,"signed-and-sealed","r50w780s170f260rd50d51s40w780s170f260")
    await load(win)
    assert.match(await read("summary"),/^891 points/)
    await open("return")
    await open("previous")
    await open("demo")
    await open("rate")
    await press("t")
    assert.equal(await read("rate"),"12×")
    await ticks(140)
    assert.equal(await read("log-title"),"Delivered")
    await snap("guided")
    await open("return")
    assert.doesNotMatch(await read("best"),/Best/)
    console.log("Mouse flight, native log interchange, corrupt log rejection, reload and guided delivery.")
}

async function tour({ draw, read, open, press, snap, command, evaluate, ticks, pulse }) {
    await draw(390,844)
    await open("start")
    await command("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:3})
    const points = await evaluate(`[16,1].map((key,id)=>{
        const b = document.querySelector('[data-key="'+key+'"]').getBoundingClientRect()
        return {id:id+1,x:b.x+b.width/2,y:b.y+b.height/2}
    })`)
    await command("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points})
    await ticks(50)
    assert.equal(await evaluate("document.querySelectorAll('[data-key].active').length"),2)
    assert.notEqual(await read("speed"),"0 m/s")
    assert.notEqual(await read("clearance"),"0 m")
    await command("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]})
    await pulse()
    assert.equal(await evaluate("document.querySelectorAll('[data-key].active').length"),0)
    await command("Emulation.setTouchEmulationEnabled",{enabled:false})
    await press("Escape")
    await open("return")
    for (let i=0; i<3; i++) await open("next")
    await draw(568,360)
    await open("demo")
    await press("t")
    await press("t")
    await ticks(215)
    assert.equal(await read("next-field"),"Old Chime")
    await press("m")
    await snap("tour-map")
    await press("m")
    await ticks(640)
    assert.equal(await read("log-title"),"Delivered")
    assert.match(await read("summary-metrics"),/194\.46 s/)
    assert.match(await read("summary"),/^1993 points/)
    assert.equal(await evaluate("document.getElementById('receipts').children.length"),5)
    await snap("bell-circuit")
    console.log("Simultaneous touch controls and a five-stop guided circuit in 194.46 s for 1993 points.")
}

async function weather({ draw, read, open, press, snap, ticks, evaluate }) {
    const sample = async () => evaluate(`(() => {
        window.dispatchEvent(new Event('resize')); pulse()
        const gl = document.getElementById("sky").getContext("webgl2")
        const pixels = new Uint8Array(128*48*4)
        const x = Math.floor(gl.drawingBufferWidth/2)-64
        gl.readPixels(x, gl.drawingBufferHeight-52, 128,48,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        const rgb = [0,0,0]
        for (let i=0;i<pixels.length;i+=4) for(let j=0;j<3;j++) rgb[j]+=pixels[i+j]
        return rgb.map(v=>Math.round(v/(128*48)))
    })()`)
    const show = async value => {
        await evaluate(`(() => {
            const slider=document.getElementById("seek")
            slider.value=${value}
            slider.dispatchEvent(new Event("input"))
            pulse()
        })()`)
        return sample()
    }
    await draw(800,450)
    await open("previous")
    assert.equal(await read("job-name"),"Last light")
    await snap("squall-card")
    await open("demo")
    assert.match(await read("steer"),/^Aloft /)
    await press("t")
    await press("t")
    await ticks(90)
    const early = await sample()
    assert(early[0]>early[2], "expected a warm sunset, got "+early)
    assert.match(await read("steer"),/^Aim /)
    await snap("squall-wind")
    await draw(568,320)
    await ticks(420)
    const late = await sample()
    assert(late[2]>late[0] && late[0]<early[0]*.63, "dusk too bright "+late)
    await snap("squall-night")
    await ticks(290)
    assert.equal(await read("log-title"),"Delivered")
    assert.match(await read("summary-metrics"),/188\.34 s/)
    assert.match(await read("summary"),/^1551 points/)
    await open("replay-start")
    const first = await show(6120)
    const vane = await read("steer")
    await show(7000)
    assert.deepEqual(await show(6120),first)
    assert.equal(await read("steer"),vane)
    await open("exit-replay")
    await open("return")
    await open("previous")
    assert.equal(await read("job-name"),"Frost line")
    await snap("snow-card")
    await draw(390,844)
    await open("demo")
    assert.match(await read("steer"),/^Aloft /)
    await press("t")
    await press("t")
    await ticks(99)
    const snow = await sample()
    assert(snow[2]>snow[0] && snow[2]>late[2]+65,"expected a snow front, got "+snow)
    assert.match(await read("steer"),/^Aim /)
    await snap("flurries")
    await draw(960,540)
    await snap("snow-approach")
    console.log("Squall delivery, drift instrument, dusk replay and flurries verified.",early,late,snow)
}

async function stamps({ draw, open, read, press, hold, snap, evaluate, navigate, pulse }) {
    await draw(568,320)
    await open("start")
    assert.equal(await read("seal"),"Ring ↑ 34 m")
    await press("q")
    assert(await evaluate("document.getElementById('stamp-strip').hidden"))
    await press("q")
    await hold("r",75)
    await hold("w",212)
    assert.equal(await read("seal"),"Ring Level")
    await draw(960,545)
    await snap("first-ring")
    await draw(568,320)
    await hold("w",112)
    assert.equal(await read("seal"),"+100 pts")
    assert.equal(await evaluate("document.querySelectorAll('#ink .taken').length"),1)
    await snap("postmark")
    await hold("w",456)
    await hold("s",170)
    await hold("f",320)
    assert.equal(await read("log-title"),"Delivered")
    assert.match(await read("summary"),/^523 points/)
    assert.equal(await read("stamp-count"),"Sky stamps · 3/3")
    assert.equal(await read("stamp-score"),"Gold · 300 pts")
    await snap("gold")
    await open("replay-start")
    const seek = async mark => evaluate(`(() => {
        const node = document.getElementById("seek")
        node.value=${mark}
        node.dispatchEvent(new Event("input"))
        pulse()
        return document.querySelectorAll("#ink .taken").length
    })()`)
    assert.equal(await seek(620),2)
    assert.equal(await seek(120),0)
    assert.equal(await seek(410),1)
    await open("takeover")
    await press("Escape")
    assert.equal(await read("stamp-count"),"Sky stamps · 1/3")
    await open("return")
    await navigate()
    await pulse()
    assert.match(await read("rank"),/GOLD 300/)
    assert.equal(await read("best"),"Best 523")
    await open("continue")
    assert.equal(await read("stamp-count"),"Sky stamps · 1/3")
    console.log("Three manual stamps earned Gold. Replay rewind, takeover and reload retained the right attempts.")
}

async function importLog(command,evaluate,pulse,path) {
    const {root} = await command("DOM.getDocument")
    const {nodeId} = await command("DOM.querySelector",{nodeId:root.nodeId,selector:"#file"})
    await command("DOM.setFileInputFiles",{nodeId,files:[path]})
    for (let i=0; i<50; i++) {
        if (await evaluate("document.querySelector('dialog[open]')!==null || !document.getElementById('toast').hidden")) break
        await new Promise(resolve => setTimeout(resolve,20))
    }
    await pulse()
}

async function racing({ draw, open, read, press, hold, snap, command, folder, evaluate, pulse, navigate }) {
    const path = join(folder,"first.apg")
    native("save",path,"first-ferry","r75w780s170f320")
    const original = readFileSync(path)
    await draw(568,360)
    await importLog(command,evaluate,pulse,path)
    assert.equal(await read("log-title"),"Delivered")
    await open("race")
    assert.equal(await read("split-gap"),"Target 26.08 s")
    await hold("r",50)
    await hold("w",380)
    assert.equal(await read("split-gap"),"0.50 s ahead")
    await draw(390,844)
    assert.match(await read("rival-status"),/↓ 34 m/)
    await snap("race-phone")
    await press("g")
    assert.equal(await evaluate("document.getElementById('split-clock').getAttribute('aria-pressed')"),"false")
    await open("split-clock")
    assert.equal(await evaluate("document.getElementById('split-clock').getAttribute('aria-pressed')"),"true")
    await press("m")
    assert(await evaluate("!!document.getElementById('ghost-pin')"))
    await snap("race-map")
    await press("m")
    await draw(568,360)
    await pulse()
    await hold("w",400)
    await hold("s",170)
    await hold("f",260)
    assert.equal(await read("log-title"),"Delivered")
    assert.equal(await read("race-title"),"Race won")
    assert.equal(await read("race-gap"),"1.44 s ahead")
    await draw(900,760)
    await open("comparison summary")
    assert.equal(await evaluate("document.querySelectorAll('#splits tr').length"),4)
    assert.match(await read("splits"),/−0.940\s+−1.440\s+−75/)
    await snap("race-result")
    await open("replay-start")
    const seek = async mark => evaluate(`(() => {
        const node = document.getElementById("seek")
        node.value=${mark}
        node.dispatchEvent(new Event("input"))
        pulse()
        return document.getElementById("split-gap").innerText
    })()`)
    assert.equal(await seek(880),"0.50 s ahead")
    assert.equal(await seek(42),"Target 26.08 s")
    assert.equal(await seek(410),"0.50 s ahead")
    await open("exit-replay")
    assert.equal(await read("race-title"),"Race won")
    await open("race")
    assert.equal(await read("split-gap"),"Target 24.64 s")
    await draw(568,360)
    await hold("r",75)
    await hold("w",340)
    assert.equal(await read("split-gap"),"0.50 s behind")
    await press("c")
    await press("c")
    await draw(1152,648)
    await snap("ghost")
    const changed = await evaluate(`(() => {
        const gl = document.getElementById("sky").getContext("webgl2")
        const {drawingBufferWidth:w,drawingBufferHeight:h} = gl
        const sample = () => {
            document.getElementById("split-clock").click()
            pulse()
            const data = new Uint8Array(w*h*4)
            gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
            return data
        }
        const off = sample(), on = sample()
        let pixels = 0
        for(let i=0;i<off.length;i+=4) if (Math.abs(off[i+2]-on[i+2])>10) pixels++
        return pixels
    })()`)
    assert(changed>80 && changed<1152*648*.1, "ghost changed "+changed+" pixels")
    await press("g")
    await snap("ghost-hidden")
    await press("Escape")
    assert.equal(await read("race-title"),"Racing")
    await open("return")
    assert.equal(await read("best"),"Best 526")
    await draw(568,360)
    await navigate()
    await open("continue")
    assert.equal(await read("race-title"),"Racing")
    assert.equal(await read("race-gap"),"0.50 s behind")
    await open("resume")
    assert.equal(await read("split-gap"),"0.50 s behind")
    await press("Escape")
    await open("return")
    await evaluate(`localStorage.setItem("apogee.live",localStorage.getItem("apogee.live").split(".")[0]+".damaged!")`)
    await navigate()
    await open("continue")
    assert(await evaluate("document.getElementById('comparison').hidden"))
    assert.match(await read("summary"),/Rival unavailable/)
    assert.match(await read("summary-metrics"),/8\.30 s/)
    assert.deepEqual(readFileSync(path),original)
    console.log("Imported Gold log, manual win, four splits, visible ghost, rewind, rematch and checkpoint recovery.")
}

async function fitBoxes(evaluate, label, selector) {
    const problems = await evaluate(`(() => {
        const boxes = [], errors = []
        for (const node of document.querySelectorAll(${JSON.stringify(selector)})) {
            const b = node.getBoundingClientRect()
            if (!b.width || !b.height) continue
            const name = node.id || node.dataset.key || node.className
            if (b.bottom > innerHeight + 1 || b.right > innerWidth + 1 || b.x < -1 || b.y < -1) errors.push([name,"outside"])
            for (const [id,p] of boxes) {
                if (Math.min(b.right,p.right) > Math.max(b.x,p.x)+1 && Math.min(b.bottom,p.bottom) > Math.max(b.y,p.y)+1) {
                    errors.push([id,name])
                }
            }
            boxes.push([name,b])
        }
        return errors
    })()`)
    assert.deepEqual(problems, [], label)
}

async function raceLayout({ draw, open, read, press, snap, command, folder, evaluate, pulse, ticks }) {
    const path = join(folder,"sunset.apg")
    native("save",path,"last-light",native("director","last-light","--script").trim())
    await importLog(command,evaluate,pulse,path)
    await open("race")
    const sizes = [[1440,900],[320,568],[390,844],[480,380],[568,320],[640,360],[844,390],[960,540]]
    for (const [w,h] of sizes) {
        await draw(w,h)
        await fitBoxes(evaluate,"Racing "+w,"#target,.top-tools,.compass,#coach,#gauges,#buttons button,.edge-tools,#beacon,#split-clock")
        if (w===320 || w===568) await snap("squall-race-"+w)
    }
    await draw(568,360)
    await open("pilot")
    await press("t")
    await press("t")
    await ticks(250)
    await press("Escape")
    assert.equal(await read("race-title"),"Racing")
    assert.equal(await read("race-gap"),"Level")
    await open("comparison summary")
    assert(await evaluate("document.querySelectorAll('#splits tr').length>=4"))
    await open("back")
    await press("Escape")
    assert.equal(await read("race-title"),"Racing")
    await open("return")
    assert.doesNotMatch(await read("best"),/Best/)
    console.log("Squall race in "+sizes.length+" sizes with tied assisted splits and a mid-flight branch.")
}

async function sound({ draw, open, read, press, hold, snap, evaluate, navigate, ticks }) {
    const { exports: e } = new WebAssembly.Instance(new WebAssembly.Module(readFileSync("build/apogee.wasm")))
    const ptr = e.blood_alloc(65536*4,16)
    const book = JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer,ptr,e.handbook(ptr,65536))))
    function fingerprint(samples) {
        let v = 0
        for (let i=0;i<samples.length;i+=113) v += Math.sin(i+3)*samples[i]
        return v.toFixed(5)
    }
    const names = {}
    for (const [number, voice] of book.voices.entries()) {
        const key = fingerprint(new Float32Array(e.memory.buffer,ptr,e.voice(number,ptr,65536)))
        assert.equal(names[key],undefined)
        names[key]=voice
    }
    await draw(568,360)
    await evaluate(`(() => {
        const names = ${JSON.stringify(names)}
        const fingerprint = ${fingerprint.toString()}
        const probe = window.probe = { live:0, played:[], loops:[] }
        const start = AudioBufferSourceNode.prototype.start
        const stop = AudioBufferSourceNode.prototype.stop
        const connect = GainNode.prototype.connect
        GainNode.prototype.connect = function(node,...args) {
            if (node instanceof AudioDestinationNode) {
                probe.tap = this.context.createAnalyser()
                probe.tap.fftSize = 32768
                connect.call(this,probe.tap)
                return probe.tap.connect(node,...args)
            }
            return connect.call(this,node,...args)
        }
        probe.measure = async () => {
            const samples = new Float32Array(probe.tap.fftSize)
            let peak = 0
            for (let i=0;i<120;i++) {
                await new Promise(resolve=>setTimeout(resolve,16))
                probe.tap.getFloatTimeDomainData(samples)
                for (const sample of samples) peak = Math.max(peak,Math.abs(sample))
                if (peak>.01) break
            }
            return peak
        }
        AudioBufferSourceNode.prototype.start = function(...args) {
            const id = names[fingerprint(this.buffer.getChannelData(0))]
            if (this.loop) { probe.live++; probe.loops.push(id) }
            else probe.played.push(id)
            if (id==="Ready") probe.greeting = probe.measure()
            return start.apply(this,args)
        }
        AudioBufferSourceNode.prototype.stop = function(...args) {
            if(this.loop) probe.live--
            return stop.apply(this,args)
        }
    })()`)
    const calls = () => evaluate("probe.played")
    assert.equal(await evaluate("document.getElementById('sound').getAttribute('aria-pressed')"),"false")
    assert.deepEqual(await calls(),[])
    await open("sound")
    const ready = await evaluate(`(async () => {
        for(let i=0;i<120 && !probe.greeting;i++) await new Promise(resolve=>setTimeout(resolve,16))
        return probe.greeting
    })()`)
    assert.deepEqual(await calls(),["Ready"])
    assert(ready>.001 && ready<.9,"expected audible radio handshake, got "+ready)
    await snap("speaker")
    await open("start")
    assert.deepEqual(await evaluate("probe.loops"),["Fan","Fan","Air","Wash","Shower","Charger"])
    await hold("r",50)
    await hold("w",780)
    const cruise = await evaluate("probe.measure()")
    assert(cruise>.01 && cruise<.9,"missing flight mix, peak "+cruise)
    const first = await calls()
    assert.deepEqual(first,["Ready","Airborne","Stamp","Stamp","Stamp","BrakeNow"])
    await hold("s",170)
    assert.equal((await calls()).filter(name=>name==="LinedUp").length,1)
    await press("Escape")
    assert.equal(await evaluate("probe.live"),0)
    assert.equal(await evaluate("document.getElementById('log-sound').getAttribute('aria-pressed')"),"true")
    assert.equal(await evaluate("document.activeElement.id"),"resume")
    await open("resume")
    assert.equal(await evaluate("probe.live"),6)
    await hold("f",260)
    assert.equal(await read("log-title"),"Delivered")
    assert.equal((await calls()).at(-1),"Complete")
    assert.equal(await evaluate("probe.live"),0)
    await open("replay-start")
    const offset = (await calls()).length
    await press("t")
    await press("t")
    await ticks(34)
    await open("playback")
    assert.equal(await evaluate("probe.live"),0)
    await evaluate("const slider=document.getElementById('seek'); slider.value=410; slider.dispatchEvent(new Event('input')); pulse()")
    await open("playback")
    await ticks(86)
    assert.deepEqual((await calls()).slice(offset),["Complete"])
    await open("exit-replay")
    await open("log-sound")
    assert.equal(await evaluate("document.getElementById('log-sound').getAttribute('aria-pressed')"),"false")
    await open("return")
    assert.equal(await read("best"),"Best 526")
    await navigate()
    await evaluate("window.AudioContext=undefined")
    await press("v")
    assert.match(await read("toast"),/Sound unavailable/)
    await open("start")
    await hold("r",15)
    await press("Escape")
    assert.match(await read("summary-metrics"),/0\.30 s/)
    console.log("Opt-in Web Audio, six layers, three stamps, brake, alignment, landing, fast replay, mute and silent fallback.",first,ready,cruise)
}
