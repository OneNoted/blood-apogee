import { strict as assert } from "node:assert"
import { alloc, bytes, e, expand, json, native, row, read, same } from "./engine.mjs"

const flight = row(), book = alloc(170*8), tape = alloc(18000), panel = alloc(27*8)
const deck = alloc(24*8), dial = alloc(9*8), guidance = alloc(26*8)
const display = new Float64Array(e.memory.buffer,deck,24)
const memory = new Float64Array(e.memory.buffer,dial,9)
const cockpit = new Float64Array(e.memory.buffer,guidance,26)
const f = read(flight), sound = new Float64Array(e.memory.buffer,panel,27)
const width = e.sound_words()
assert.equal(width,26)
sound[26] = 71
let batches = 0, calls = 0, power = 0, wet = 0, readings = 0, peaks = 0
const all = new Set(), alerts = new Set()

function inspect(mask) {
    const [left,right,rush,wash,rain,charge] = Array.from({length:6},(_,i) => {
        const [voice,gain,rate,pan] = sound.slice(2+4*i,6+4*i)
        assert(gain>=0 && gain<=.35 && rate>.5 && rate<1.6 && Math.abs(pan)<1)
        return { voice,gain,rate,pan }
    })
    assert.deepEqual([left,right,rush,wash,rain,charge].map(x=>x.voice), [1,1,2,3,4,5])
    assert.equal(sound[1],6)
    assert.equal(sound[26],71)
    const running = f[7]===1 && f[21]>0 && f[4]===0
    assert.equal(left.gain>0,running)
    assert.equal(right.gain>0,running)
    assert(left.pan<0 && right.pan>0)
    if (running) {
        power++
        if(Math.abs(f[18])>.001) assert.equal(Math.sign(left.gain-right.gain),Math.sign(f[18]))
        assert.equal(wash.gain>0,f[60]<33)
    }
    const charging = f[7]===0 && !f[4] && f[21]<180 && [0,2,5].includes(f[8]) && (mask&18)===2
    assert.equal(charge.gain>0,charging)
    if (charging) readings++
    if (rain.gain) wet++
    assert.equal(rain.gain>0,f[2]===6 && !f[4])
    peaks = Math.max(peaks,left.gain+right.gain+rush.gain+wash.gain+rain.gain+charge.gain)
}

function flightCheck(id,script) {
    const report = json("radio",27,id,script,"--json")
    const keys = expand(script)
    bytes(tape,keys.length).set(keys)
    assert.equal(e.trial_flight(27,id,tape,0,flight,80,book,170),0)
    let next = 0, lastAlert = 0, leg = 0
    const blockedUntil = new Map()
    memory.fill(0)
    while(!f[4] && f[3]<keys.length) {
        const start = f[3]
        const length = Math.min(keys.length-start,1+(batches*13)%26)
        assert.equal(e.advance_trial(flight,80,book,170,tape+start,length),0)
        const mask = keys[f[3]-1]
        assert.equal(e.sound_panel(flight,80,book,170,start,mask,panel,width),0)
        inspect(mask)
        assert.equal(e.deck(flight,80,mask,deck,24),0)
        assert.equal(e.flight_audio(flight,80,book,170,deck,24,start,mask,1,dial,9,guidance,26),0)
        assert.deepEqual(cockpit.slice(1),sound.slice(1,26))
        const alert = f[4] || f[7] !== 1 ? 0 : display[23] ? 20 : display[12] ? 19 : display[11] ? 18 : 0
        if(leg!==f[5]) blockedUntil.clear()
        const speak = alert && start && leg===f[5] && lastAlert!==alert && (blockedUntil.get(alert)??0)<=f[3]
        if(speak) blockedUntil.set(alert,f[3]+100)
        assert.equal(cockpit[0],sound[0] || (speak ? alert : 0))
        if(cockpit[0] >= 18) alerts.add(cockpit[0])
        lastAlert = alert
        leg = f[5]
        const expected = report.events[next]
        if (expected && expected.tick<=f[3]) {
            assert(expected.tick>start)
            assert.equal(sound[0],expected.voice)
            next++
            calls++
            all.add(expected.voice)
        } else assert.equal(sound[0],0)
        assert.equal(e.sound_panel(flight,80,book,170,f[3],mask,panel,width),0)
        assert.equal(sound[0],0)
        batches++
    }
    assert.equal(next,report.events.length)
    assert.equal(f[3],report.elapsed)
    for (const [i,key] of ["left","right","rush","wash","rain","charger"].entries()) {
        for (const [j,knob] of ["voice","gain","rate","pan"].entries()) {
            same(sound[2+4*i+j],report.mix[key][knob],key+" "+knob)
        }
    }
}

for (const id of [0,1,2,3,4,5,6]) flightCheck(id,native("director",27,id,"--tape").trim())
for (const script of ["r75w780s170f320","r140w780s170f470","r50w350s150f650",".3500","r65w258"]) flightCheck(0,script)
flightCheck(6,"r105w140")
const before = sound.slice()
for (const [since,mask,count] of [[0,0,25],[f[3]+1,0,26],[0,9+4,26],[0,130,26]]) {
    assert.notEqual(e.sound_panel(flight,80,book,170,since,mask,panel,count),0)
    assert.deepEqual(sound,before)
}
assert.deepEqual([...alerts].sort(),[18,19,20])
assert(peaks<1 && power>1000 && wet && readings)
assert.deepEqual([...all].sort((a,b)=>a-b),[6,7,8,9,10,11,12,13,15,16])
console.log(`${calls} radio events, ${alerts.size} approach calls, ${batches} batches, ${wet} rain readings and ${readings} charging frames. Peak summed gain ${peaks.toFixed(3)}.`)
