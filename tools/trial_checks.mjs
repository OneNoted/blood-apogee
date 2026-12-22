import { strict as assert } from "node:assert"
import { alloc, bytes, e, expand, json, native, row, read, same } from "./engine.mjs"

const width = e.stamp_words()
const board = json("bulletin")
const plane = row(), current = row(), origin = row()
const tape = alloc(18000), book = alloc((width+1)*8), fresh = alloc(width*8), probe = alloc(12*8)
const f = read(plane), now = read(current)
const data = new Float64Array(e.memory.buffer,book,width)
const replay = new Float64Array(e.memory.buffer,fresh,width)
const guard = new Float64Array(e.memory.buffer,book+width*8,1)
const hit = new Float64Array(e.memory.buffer,probe,12)
guard[0] = 715
let journeys = 0, checks = 0, ticks = 0, stamps = 0, rims = 0

function checkRing(gate) {
    const [x,y,z,dx,dz,r] = gate
    same(Math.hypot(dx,dz),1,"ring axis")
    for (let i=0;i<24;i++) {
        const a = i*Math.PI/12
        const east = x-dz*Math.sin(a)*r, south = z+dx*Math.sin(a)*r
        const height = y+Math.cos(a)*r
        assert.equal(e.segment(now[1],east,height,south,east,0,south,probe,12),0)
        assert(hit[0] && height-hit[3]>=9.9999)
        rims++
    }
}

function inspect(seed,id,count,directed = false) {
    assert.equal(e.flight(seed,id,tape,0,plane,80),0)
    assert.equal(e.trial_flight(seed,id,tape,0,current,80,book,width),0)
    const rings = Array.from({length:3*board.jobs[id].legs.length},(_,i)=>data.slice(20+i*10,26+i*10))
    rings.forEach(checkRing)
    let start = 0, next = 0, hits = 0, score = 0
    const cuts = []
    while (start<count) {
        const n = Math.min(count-start, 1 + (seed+73*start)%127)
        for(let i=0;i<n;i++) {
            const [x,y,z] = f.subarray(10,13)
            const leg = f[5]
            assert.equal(e.advance_flight(plane,80,tape+start+i,1),0)
            ticks++
            if (next>=rings.length || Math.floor(next/3)!==leg) continue
            const [gx,gy,gz,dx,dz,radius] = rings[next]
            const planeOffset = dx*(gx-x)+dz*(gz-z)
            const speed = dx*(f[10]-x)+dz*(f[12]-z)
            if (planeOffset<=0 || speed<planeOffset) continue
            const t = planeOffset/speed
            const px = x+t*(f[10]-x)-gx, pz = z+t*(f[12]-z)-gz
            const h = y+t*(f[11]-y)-gy
            const distance = Math.hypot(px,h,pz)
            const value = distance>radius ? 0 : Math.round(100-80*(distance/radius)**2)
            cuts.push([start+i+t,dx*pz-dz*px,h,value])
            score += value
            hits += Number(value>0)
            next++
            stamps++
        }
        assert.equal(e.advance_trial(current,80,book,width,tape+start,n),0)
        assert.deepEqual(now,f)
        assert.deepEqual([...data.slice(5,9)],[rings.length,next,hits,score])
        if (next) cuts[next-1].forEach((value,i)=>same(data[26+(next-1)*10+i],value,"ring cut"))
        if (data[10]) {
            const [gx,gy,gz,dx,dz] = rings[next]
            same(data[11],Math.hypot(gx-now[10],gz-now[12]),"horizontal range")
            same(data[13],gy-now[11],"elevation difference")
            same(data[15],(gx-now[10])*dx+(gz-now[12])*dz,"distance to plane")
        }
        start += n
        checks++
    }
    const medal = f[4]!==1 ? 0 : hits===rings.length && score>=rings.length*90 ? 3 :
        score>=rings.length*65 ? 2 : hits*2>=rings.length ? 1 : 0
    assert.equal(data[9],medal)
    assert.equal(e.trial_flight(seed,id,tape,count,origin,80,fresh,width),0)
    assert.deepEqual(data,replay)
    assert.deepEqual(read(origin),f)
    if (seed===27 && directed) {
        const keys = native("director",seed,id,"--tape").trim()
        assert.deepEqual(expand(keys),bytes(tape,count))
        const report = json("stamps",seed,id,keys,"--json")
        assert.deepEqual([report.next,report.hits,report.points,report.badge],[next,hits,score,medal])
        for (const [i,{cut}] of report.entries.entries()) {
            const expected = [cut.tick,cut.side,cut.high,cut.points]
            expected.forEach((value,j)=>same(value,cuts[i][j],"native split"))
        }
    }
    journeys++
}

for(const seed of [0,27,65535,311,550,1822,4339,10200,18848,22381,33797,61127]) {
    for(let id=0;id<board.jobs.length;id++) {
        assert.equal(e.flight(seed,id,tape,0,origin,80),0)
        const n = e.guide_flight(origin,80,5,tape,18000)
        assert(n>0)
        inspect(seed,id,n,true)
    }
}
for(const [id,script] of [[0,"r75w780s170f320"],[0,"r50w350s150f650"],[1,"r120w400"],[4,"r80w430"],[6,"r130a10"]]) {
    const raw = expand(script)
    bytes(tape,raw.length).set(raw)
    inspect(27,id,raw.length)
}

assert.equal(guard[0],715)
const saved = data.slice(), frame = now.slice()
for (const [index,value] of [[0,0],[1,1],[3,0],[6,9],[7,10],[9,1],[10,0],[16,8],[23,4],[25,-1],[27,NaN],[33,Infinity]]) {
    data[index] = value
    const copy = data.slice()
    assert.equal(e.advance_trial(current,80,book,width,tape,10),3)
    assert.deepEqual(data,copy)
    assert.deepEqual(now,frame)
    data.set(saved)
}
bytes(tape,2).set([16,3])
assert.equal(e.advance_trial(current,80,book,width,tape,2),516)
assert.deepEqual(saved,data)
assert.deepEqual(now,frame)
console.log(`Verified ${journeys} flights, ${rims} ring rim heights, ${stamps} passes and ${checks} batches across ${ticks} ticks.`)
