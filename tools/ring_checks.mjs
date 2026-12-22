import { strict as assert } from "node:assert"
import { alloc, e, json, row, read } from "./engine.mjs"

const flight = row(), count = e.stamp_words(), book = alloc(count*8), tape = alloc(18000)
const capacity = e.ring_words(), buffer = alloc((capacity+1)*4)
const mesh = new Float32Array(e.memory.buffer,buffer,capacity+1)
const f = read(flight), b = new Float64Array(e.memory.buffer,book,count)
const board = json("bulletin")
let checks = 0, bursts = 0, clean = 0, high = 0

function render() {
    mesh[capacity] = -31
    const n = e.ring_mesh(flight,80,book,count,buffer,capacity)
    assert.equal(mesh[capacity],-31)
    assert(n%18===0 && n<=capacity)
    high = Math.max(high,n)
    const seen = new Set()
    let burst = false
    for (let k=0;k<n;k+=6) {
        const [x,y,z,paint,material,index] = mesh.subarray(k,k+6)
        assert([x,y,z,paint,index].every(Number.isFinite))
        if (material===12) {
            assert(index>=0 && index<1)
            burst = true
            continue
        }
        assert.equal(material,11)
        assert(Number.isInteger(index) && index>=b[6] && index<3*(f[5]+1))
        const j = 20+10*index
        const [cx,cy,cz,dx,dz,r] = b.subarray(j,j+6)
        const along = (x-cx)*dx+(z-cz)*dz
        const side = (z-cz)*dx-(x-cx)*dz
        const distance = Math.hypot(side,y-cy)
        assert(Math.abs(along)<.851 && distance>r-.001 && distance<r+15)
        seen.add(index)
        checks++
    }
    const shown = b[10] ? 3*(f[5]+1)-b[6] : 0
    assert.equal(seen.size,shown)
    if (burst) {
        const age = f[3]-b[26+10*(b[6]-1)]
        assert(age>=0 && age<.65*50)
        bursts++
    }
    if (n===0) clean++
}

for(const seed of [0,27,65535]) {
    for(const [id,card] of board.jobs.entries()) {
        assert.equal(e.trial_flight(seed,id,tape,0,flight,80,book,count),0)
        const n = e.guide_flight(flight,80,5,tape,18000)
        assert(n>0)
        render()
        while(f[3]<n) {
            const size = Math.min(37,n-f[3])
            assert.equal(e.advance_trial(flight,80,book,count,tape+f[3],size),0)
            render()
        }
        assert.equal(f[5],card.legs.length)
        assert.equal(e.ring_mesh(flight,80,book,count,buffer,capacity),0)
    }
}
assert(bursts>90 && clean>200)
console.log(`Verified ${checks} ring vertices, ${bursts} pass effects and ${clean} empty approaches. Peak ${high}/${capacity} floats.`)
