import { strict as assert } from "node:assert"
import { alloc, e, json, native, same } from "./engine.mjs"

const ptr = alloc(12 * 8), hit = alloc(12 * 8)
const wind = new Float64Array(e.memory.buffer, ptr, 12)
const sample = (seed, sky, tick, x, y, z) => {
    assert.equal(e.sample_air(seed, sky, tick, x, y, z, ptr, 12),0)
    assert(wind.every(Number.isFinite))
    same(Math.hypot(wind[0], wind[2]), wind[3], "vector length")
    const direction = wind[3] ? Math.round(Math.atan2(wind[0], -wind[2]) * 180 / Math.PI + 360) % 360 : 0
    assert.equal(wind[4],direction)
    for (const x of wind.subarray(5,11)) assert(x >= 0 && x <= 1)
    assert(wind[11] <= y + 1e-8)
}

let count = 0, contacts = 0
for (const seed of [0,27,65535]) {
    const { pads } = json("pads",seed,"--json")
    for (let sky=0; sky<=3; sky++) {
        const id = (sky + seed) % 6
        const {x,y,z} = pads[id]
        const data = json("wind",seed,sky,id,120,90,"--json")
        sample(seed,sky,6000,x,y+90,z)
        const values = [data.flow.x, data.flow.y, data.flow.z, data.speed, data.bearing,
            data.strength, data.exposure, data.haze, data.snow, data.rain, data.dusk, data.floor]
        values.forEach((v,i)=>same(v,wind[i],"wind "+i))
        const csv = native("practice",seed,sky,"r180.70dw85w160s130","--csv").trim().split("\n")
        const names = csv.shift().split(",")
        let prior
        for (const line of csv) {
            const values = line.split(",").map(Number)
            const f = Object.fromEntries(names.map((name,i)=>[name,values[i]]))
            if (!prior) { prior = f; continue }
            sample(seed,sky,prior.frame,prior.x,prior.y,prior.z)
            same(f.wind_x,wind[0],"wind east")
            same(f.wind_y,wind[1],"vertical wind")
            same(f.wind_z,wind[2],"wind south")
            const sx = Math.sin(f.heading), cz = Math.cos(f.heading)
            const vx = prior.vx - f.wind_x, vz = prior.vz - f.wind_z
            const forward = vx*sx - vz*cz
            const drag = f.input & 2 ? 0 : forward*(.092+.0025*Math.abs(forward))
            const vertical = prior.vy - f.wind_y
            const resistance = vertical*(.032+.003*Math.abs(vertical))
            if (f.state === 2) {
                const push = 42*Math.sin(f.pitch)-drag
                const turn = 48*Math.sin(f.roll)
                const lift = f.collective-9.81-resistance+.52*f.wind_y
                const end = [
                    prior.x + prior.vx/50 + (push*sx + turn*cz)/5000,
                    prior.y + prior.vy/50 + lift/5000,
                    prior.z + prior.vz/50 + (turn*sx - push*cz)/5000,
                ]
                assert.equal(e.segment(seed,prior.x,prior.y,prior.z,...end,hit,12),0)
                const point = new Float64Array(e.memory.buffer,hit,12)
                assert(point[0] && !point[10])
                same(f.x,point[2],"impact x")
                same(f.y,point[3],"impact y")
                same(f.z,point[4],"impact z")
                assert.equal(f.frame, csv.length-1)
                contacts++
                break
            }
            assert.equal(f.state,1)
            const dx = (f.vx-prior.vx)*50, dz = (f.vz-prior.vz)*50
            same(dx*sx-dz*cz+drag,42*Math.sin(f.pitch),"thrust after air drag")
            same(dx*cz+dz*sx,48*Math.sin(f.roll),"lateral thrust")
            same((f.vy-prior.vy)*50+resistance+9.81-.52*f.wind_y,f.collective,"lift in moving air")
            const side = vx*cz + vz*sx
            const target = f.input & 2 ? -2*(prior.vx*cz+prior.vz*sx) : forward*f.yaw_rate-1.8*side
            const limit = f.input & 2 ? 32 : 39
            const turn = Math.asin(Math.min(limit,Math.max(-limit,target))/48)
            same(f.roll, .88*prior.roll + .12*turn, "bank response")
            prior = f
            count++
        }
    }
}
const values = wind.slice()
for (const args of [[65536,1,1,0,500,0],[1,1,18001,0,500,0],[0,2,100,0,119,1440],[0,3,200,0,NaN,0]]) {
    assert.equal(e.sample_air(...args,ptr,12),1)
    assert.deepEqual(wind, values)
}
assert.equal(contacts,7)
console.log(`Verified ${count} samples and ${contacts} impacts against native airflow, bank, thrust, drag and climb.`)
