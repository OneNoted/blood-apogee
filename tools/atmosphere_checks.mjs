import { strict as assert } from "node:assert"
import { alloc, e, json, read, row, same } from "./engine.mjs"

const flight = row(), tape = alloc(18000), panel = alloc(41*8), gauge = alloc(12*8)
const lens = alloc(60*4), limit = e.storm_words(), drops = alloc((limit+1)*4)
const f = read(flight), sample = new Float64Array(e.memory.buffer, gauge, 12)
const weather = new Float64Array(e.memory.buffer,panel,41), camera = new Float32Array(e.memory.buffer,lens,60)
const mesh = new Float32Array(e.memory.buffer,drops,limit+1)
const board = json("bulletin")
let readings = 0, dropsChecked = 0, frames = 0, vanes = 0

function checkVane(seed, sky, i, {x,y,z}) {
    const k = 16 + 4*i
    assert.deepEqual([...weather.slice(k,k+2)],[x+35,z-49])
    assert.equal(e.sample_air(seed,sky,f[3],x+35,y+16.4,z-49,gauge,12),0)
    same(Math.hypot(weather[k+2],weather[k+3]),1,"fabric length")
    same(weather[k+2]*sample[3],sample[0],"vane east")
    same(weather[k+3]*sample[3],sample[2],"vane south")
    vanes++
}

function layer(sky, mode, aspect, yaw) {
    assert.equal(e.camera_rig(flight,80,mode,aspect,yaw,.05,1,lens,60),0)
    const seconds = f[3]/board.hz
    mesh[limit] = -83
    const paint = t => e.precipitation(flight,80,lens,60,t,drops,limit)
    const n = paint(seconds)
    if (sky<2) return assert.equal(n,0)
    assert.equal(mesh[limit],-83)
    assert(n%18===0 && n<=limit && n>100)
    const first = mesh.slice(0,n)
    assert(first.every(Number.isFinite))
    for (let k=0;k<n;k+=18) {
        const a = first.subarray(k,k+18)
        const centre = [0,1,2].map(i=> (a[i]+a[i+6]+2*a[i+12])/4-camera[i+12])
        const dot = offset => centre.reduce((v,axis,i)=>v+axis*camera[offset+i],0)
        const depth = -dot(8)
        assert(depth>1.99 && Math.hypot(...centre)<59.01)
        assert(Math.abs(dot(0)) < depth*camera[32]+1.01 && Math.abs(dot(4))<depth*camera[33]+1.01)
        assert(a[5]>=0 && a[5]<=1 && a[5]===a[11] && a[5]===a[17])
        assert.equal(a[4],sky===2 ? 9 : 10)
        const length = Math.hypot(...[0,1,2].map(i=> (a[i]+a[i+6])/2-a[i+12]))
        if (sky===2) assert(Math.abs(length-.12)<.001)
        else assert(length>.7 && length<1.6)
        dropsChecked++
    }
    assert(paint(seconds+.5)>0)
    assert.notDeepEqual(first,mesh.slice(0,n))
    assert.equal(paint(seconds),n)
    assert.deepEqual(first,mesh.slice(0,n))
    frames++
}
for (const seed of [0,27,65535]) {
    const { pads } = json("pads",seed,"--json")
    for (const [id,{sky}] of board.jobs.entries()) {
        assert.equal(e.flight(seed,id,tape,0,flight,80),0)
        const n = e.guide_flight(flight,80,5,tape,18000)
        assert(n>0)
        let at = 0
        for (let i=0;i<=12;i++) {
            const end = Math.floor(n*i/12)
            assert.equal(e.advance_flight(flight,80,tape+at,end-at),0)
            at = end
            weather[40] = -91
            assert.equal(e.atmosphere(flight,80,panel,40),0)
            assert.equal(weather[40],-91)
            assert.equal(e.sample_air(seed,sky,at,f[10],f[11],f[12],gauge,12),0)
            assert.deepEqual(weather.slice(0,12),sample)
            assert.equal(e.sample_air(seed,sky,at,f[10],Math.min(1100,f[11]+48),f[12],gauge,12),0)
            assert.deepEqual([...weather.slice(14,16)],[sample[3],sample[4]])
            pads.forEach((pad,i)=>checkVane(seed,sky,i,pad))
            if (f[55]<6) {
                const {x,z} = pads[f[55]]
                const wanted = Math.atan2(x-f[10],f[12]-z)
                const yaw = wanted+weather[12]*Math.PI/180
                const speed = 68-8*f[56]
                const vx = speed*Math.sin(yaw) + weather[0], vz = -speed*Math.cos(yaw)+weather[2]
                same(vx*Math.cos(wanted)+vz*Math.sin(wanted),0,"drift corrected ground track")
                assert.equal(weather[13],Math.round(yaw*180/Math.PI+360)%360)
            }
            readings++
            layer(sky,i%3,[.56,1.33,2.1][i%3],.24*i)
        }
    }
}
mesh.fill(32)
camera[12] = Number.NaN
assert.equal(e.precipitation(flight,80,lens,60,6,drops,limit),0)
camera[12] = 30
assert.equal(e.precipitation(flight,80,lens,60,NaN,drops,limit),0)
assert.equal(e.precipitation(flight,80,lens,60,6,drops,limit-1),0)
assert(mesh.every(x=>x===32))
console.log(`Verified ${readings} weather readings, ${vanes} windsocks and ${dropsChecked} drops in ${frames} reproducible views.`)
