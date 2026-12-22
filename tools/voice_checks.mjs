import { strict as assert } from "node:assert"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import { alloc, e, native } from "./engine.mjs"

const rate = e.sample_rate(), capacity = rate*2
assert.equal(rate,24000)
const slot = alloc((capacity+2)*4)
const work = new Float32Array(e.memory.buffer,slot,capacity+2)
const bank = new Map()
const scratch = mkdtempSync("build/voice-")
let frames = 0, compared = 0, largest = 0

function render(id) {
    const n = e.voice_frames(id)
    assert(n>0 && n<=capacity)
    work.fill(91)
    assert.equal(e.voice_pcm(id,0,slot+4,n),0)
    assert.equal(work[0],91)
    assert.equal(work[n+1],91)
    const v = work.slice(1,n+1)
    let sum = 0, square = 0, peak = 0, step = 0
    for (let i=0;i<n;i++) {
        assert(Number.isFinite(v[i]))
        sum += v[i]
        square += v[i]**2
        peak = Math.max(peak,Math.abs(v[i]))
        if (i) step = Math.max(step,Math.abs(v[i]-v[i-1]))
    }
    assert(Math.abs(sum/n)<.01)
    assert(peak<.85 && Math.sqrt(square/n)>.065)
    largest = Math.max(peak,largest)
    if (id<=5) assert(Math.abs(v[0]-v[n-1])<=step*1.01)
    else assert(Math.abs(v[0])+Math.abs(v[n-1])<.000001)
    work.fill(7)
    for (let pos=0;pos<n;) {
        const size = Math.min(1+(pos*13+id)%509,n-pos)
        assert.equal(e.voice_pcm(id,pos,slot+pos*4,size),0)
        pos += size
    }
    assert.deepEqual(work.slice(0,n),v)
    assert.equal(work[n],7)
    assert.equal(e.voice_pcm(id,n-1,slot,2),2)
    assert.equal(e.voice_pcm(id,n+1,slot,1),1)
    assert.deepEqual(work.slice(0,n),v)
    frames += n
    bank.set(id,v)
}

function checkWave(id) {
    const path = join(scratch,id+".wav")
    const v = bank.get(id)
    native("voice",id,path)
    const data = readFileSync(path)
    assert.equal(data.toString("ascii",0,4),"RIFF")
    assert.equal(data.readUInt32LE(4),data.length-8)
    assert.equal(data.toString("ascii",8,16),"WAVEfmt ")
    assert.equal(data.readUInt32LE(16),16)
    assert.equal(data.readUInt16LE(20),1)
    assert.equal(data.readUInt16LE(22),1)
    assert.equal(data.readUInt32LE(24),rate)
    assert.equal(data.readUInt32LE(28),rate*2)
    assert.equal(data.readUInt16LE(32),2)
    assert.equal(data.readUInt16LE(34),16)
    assert.equal(data.toString("ascii",36,40),"data")
    assert.equal(data.readUInt32LE(40),v.length*2)
    assert.equal(data.length,v.length*2+44)
    for (let k=0;k<v.length;k++) {
        const sample = data.readInt16LE(44+2*k)
        assert(Math.abs(sample-v[k]*32767)<.501, `Voice ${id}, sample ${k} does not match ${v[k]}`)
        compared++
    }
    if (id===8) {
        const retry = spawnSync("transfusion",["run","--","voice",String(id),path],{encoding:"utf8",timeout:18000})
        assert.equal(retry.status,1)
        assert.match(retry.stderr,/Exists/)
        assert.deepEqual(data,readFileSync(path))
    }
}

function tone(id,hz) {
    const v = bank.get(id)
    let real = 0, imag = 0
    for (const [k,s] of v.entries()) {
        const t = 2*Math.PI*hz*k/rate
        real += Math.cos(t)*s
        imag += Math.sin(t)*s
    }
    return Math.hypot(real,imag)/v.length*2
}

try {
    for(let id=1;id<=20;id++) render(id)
    assert(tone(1,84)>.22 && tone(1,168)>.10 && tone(1,84)>tone(1,80)*20)
    assert(tone(5,120)>.2 && tone(5,240)>.07)
    assert(tone(8,987.767)>tone(7,987.767)*25)
    assert(tone(12,1174.66)>tone(11,1174.66)*25)
    for(const id of [1,2,4,8,12,14,18,19,20]) checkWave(id)
    console.log(`${frames} samples across 20 voices, peak ${largest.toFixed(3)}, ${compared} native WAV samples verified.`)
} finally {
    rmSync(scratch,{recursive:true,force:true})
}
