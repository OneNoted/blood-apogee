import { strict as assert } from "node:assert"
import { alloc, e, json, same } from "./engine.mjs"

const air = alloc(12 * 8)
const wind = new Float64Array(e.memory.buffer,air,12)
let count = 0

for (const [seed,job,script,delay] of [
    [27,0,"",0], [65535,1,"r50w780s170f260",20],
    [0,4,"",0], [0,4,"",15], [27,5,"r80w120",0], [65535,6,"r140",0],
]) {
    const {post} = json("post",seed,job,script,"--json")
    const {pads} = json("pads",seed,"--json")
    const plan = json("brief",seed,job,script,delay,"--json")
    const id = post.job.route[post.delivered]
    const p = post.craft.position
    const q = pads[id]
    const dx = q.x-p.x, dz = q.z-p.z, length = Math.hypot(dx,dz)
    const airspeed = 68-8*post.job.load[post.delivered]
    const start = post.elapsed+delay*50
    assert.equal(plan.departure,start)
    assert.equal(plan.destination,id)
    same(plan.distance,length,"track length")
    assert.equal(plan.marks.length,5)
    let seconds = 0
    for (const [i,mark] of plan.marks.entries()) {
        const {x,y,z} = mark.position
        const elapsed = start+Math.round(seconds*50)
        assert.equal(mark.tick,elapsed)
        same(x,p.x+dx*i/4,"mark x")
        same(z,p.z+dz*i/4,"mark z")
        assert.equal(e.sample_air(seed,post.job.sky,elapsed,x,y,z,air,12),0)
        assert(y>=wind[11]+42-.00001)
        same(mark.vertical,wind[1],"vertical current")
        same(mark.across,(wind[2]*dx-wind[0]*dz)/length,"crosswind")
        same(mark.tail,(wind[0]*dx+wind[2]*dz)/length,"tailwind")
        const east = dx*mark.speed/length-wind[0]
        const south = dz*mark.speed/length-wind[2]
        same(Math.hypot(east,south),airspeed,"compensated airspeed")
        assert.equal(mark.heading,Math.round(360+Math.atan2(east,-south)*180/Math.PI)%360)
        if (i<4) seconds += length/(4*mark.speed)
        count++
    }
    same(plan.duration,seconds,"crossing seconds")
}
console.log(`Verified ${count} route marks against live air samples, cruise speed and passage time.`)
