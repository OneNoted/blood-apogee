import { strict as assert } from "node:assert"
import { alloc, bytes, e, expand, json, native, row, read } from "./engine.mjs"

const width = e.race_words()
assert.equal(width, 148)
const player = row(), target = row(), ghost = row(), fresh = row()
const tape = alloc(18000), recording = alloc(18000)
const first = alloc(170*8), second = alloc(170*8)
const panel = alloc((width+1)*8), view = alloc(60*4), model = alloc(25*4)
const card = new Float64Array(e.memory.buffer, panel, width+1)
const rig = new Float32Array(e.memory.buffer, view, 60), plane = new Float32Array(e.memory.buffer, model, 25)
const p = read(player), g = read(ghost), r = read(target)
let pairs = 0, samples = 0, visible = 0, marks = 0
card[width] = plane[24] = 1808
const close = (x,y) => assert(Math.abs(x-y)<0.00004*Math.max(1,Math.abs(y)),`${x} != ${y}`)

function project() {
    const mode = samples % 4
    const yaw = 0.3*Math.sin(samples)
    assert.equal(e.pilot_rig(player,80,mode,1.68,yaw,.12,.9,.13,view,60),0)
    assert.equal(e.ghost_pose(player,80,ghost,80,view,60,model,24),0)
    const v = [g[10]-rig[12],g[11]+2-rig[13],g[12]-rig[14]]
    const dot = i => v[0]*rig[i]+v[1]*rig[i+1]+v[2]*rig[i+2]
    const scale = 2*Math.max(.0001,Math.abs(dot(8)))
    close(plane[16],.5+dot(0)/(rig[32]*scale))
    close(plane[17],.5-dot(4)/(rig[33]*scale))
    close(plane[18],-dot(8))
    const dx = g[10]-p[10], dy = g[11]-p[11], dz = g[12]-p[12]
    const distance = Math.hypot(dx,dy,dz)
    close(plane[19],distance)
    close(plane[20],dx*Math.cos(p[16])+dz*Math.sin(p[16]))
    close(plane[21],dy)
    close(plane[22],dx*Math.sin(p[16])-dz*Math.cos(p[16]))
    if (g[4] || distance<=4 || Math.hypot(...v)<=8) assert.equal(plane[23],0)
    if (plane[23]) visible++
    assert(plane[23]>=0 && plane[23]<1)
    assert.equal(plane[24],1808)
    assert.equal(e.camera_rig(ghost,80,0,1.68,0,0,1,view,60),0)
    assert.deepEqual(plane.slice(0,16),rig.slice(16,32))
}

function compare(report) {
    assert.equal(e.race_card(player,80,first,170,target,80,second,170,panel,width),0)
    const tick = p[3]
    assert.equal(card[0],p[4] ? report.verdict : 0)
    assert.equal(card[2],r[3]*20)
    assert.equal(card[3],report.rival_score)
    const passed = report.marks.filter(m=>m.pilot_ms<=20*tick)
    assert.equal(card[1],passed.length)
    const at = report.marks[passed.length]
    if (at && !p[4]) assert.deepEqual([...card.slice(5,8)],[at.leg,at.gate,at.rival_ms-20*tick])
    if (p[4]) assert.deepEqual([...card.slice(5,8)],[0,0,0])
    for(const [i,m] of passed.entries()) {
        const k = 8+i*7
        assert.deepEqual([...card.slice(k,k+7)],[m.leg,m.gate,m.pilot_ms,m.rival_ms,m.gap_ms,m.sector_ms,m.stamps])
    }
    assert(card.subarray(8+7*passed.length,width).every(x=>x===0))
    assert.equal(card[width],1808)
    project()
    samples++
}

function race(seed,id,script,rival) {
    const pilotKeys = expand(script), rivalKeys = expand(rival)
    bytes(tape,pilotKeys.length).set(pilotKeys)
    bytes(recording,rivalKeys.length).set(rivalKeys)
    const report = json("race",seed,id,script,rival,"--json")
    assert.equal(e.trial_flight(seed,id,recording,rivalKeys.length,target,80,second,170),0)
    assert.equal(e.trial_flight(seed,id,tape,0,player,80,first,170),0)
    assert.equal(e.flight(seed,id,recording,0,ghost,80),0)
    assert.equal(r[4],1)
    const saved = r.slice()
    compare(report)
    while (p[3] < pilotKeys.length && !p[4]) {
        const step = Math.min(1 + (p[3]*37 + samples)%116,pilotKeys.length-p[3])
        assert.equal(e.advance_trial(player,80,first,170,tape+p[3],step),0)
        const n = Math.min(p[3],r[3])-g[3]
        assert.equal(e.advance_flight(ghost,80,recording+g[3],n),0)
        compare(report)
    }
    assert.equal(p[3],report.elapsed)
    assert.equal(p[59],report.score)
    assert.equal(card[0],report.verdict)
    marks += report.marks.length
    const end = p[3], complete = card.slice()
    for (const tick of [Math.floor(end*.8),Math.floor(end*.2),0,end]) {
        assert.equal(e.trial_flight(seed,id,tape,tick,player,80,first,170),0)
        assert.equal(e.flight(seed,id,recording,Math.min(tick,r[3]),fresh,80),0)
        g.set(read(fresh))
        compare(report)
    }
    assert.deepEqual(card,complete)
    assert.deepEqual(r,saved)
    pairs++
}

const fast = "r50w780s170f260", high = "r75w780s170f320"
for (const pilot of [fast, high, "r50w350s150f650", "r140w780s170f470", "r75w351", ".3500"]) race(27,0,pilot,high)
for (const id of [0,1,2,3,4,5,6]) {
    const seed = [27,501,699,65535,0,2337,263][id]
    const script = native("director",seed,id,"--tape").trim()
    race(seed,id,".37"+script,script)
}

const last = card.slice(), modelData = plane.slice()
for (const i of [0,1,2,3,7,17,25]) {
    const value = r[i]
    r[i] = NaN
    assert.equal(e.race_card(player,80,first,170,target,80,second,170,panel,width),3)
    r[i] = value
}
for (const i of [0,4,8,12,32,33]) {
    const value = rig[i]
    rig[i] = Infinity
    assert.equal(e.ghost_pose(player,80,ghost,80,view,60,model,24),3)
    rig[i] = value
}
assert.deepEqual(card,last)
assert.deepEqual(plane,modelData)
assert(visible>samples/4)
console.log(`Verified ${pairs} native races, ${marks} splits, ${samples} camera projections, ${visible} visible ghosts and rewind.`)
