function renderer(canvas, e, shaders) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true })
    if (!gl) throw Error("Apogee needs WebGL 2. Try a browser with hardware acceleration enabled.")

    function program(name) {
        const handle = gl.createProgram()
        for (const [suffix, type] of [["vert", gl.VERTEX_SHADER], ["frag", gl.FRAGMENT_SHADER]]) {
            const shader = gl.createShader(type)
            gl.shaderSource(shader, shaders[`${name}.${suffix}`])
            gl.compileShader(shader)
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
            gl.attachShader(handle, shader)
            gl.deleteShader(shader)
        }
        gl.linkProgram(handle)
        if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(handle))
        const get = key => gl.getUniformLocation(handle, key)
        return { handle, eye: get("eye"), lens: get("lens"), model: get("model"), plane: get("plane"), time: get("time"),
            weather: get("weather"), socks: get("socks[0]"), airframe: get("airframe"), opacity: get("opacity") }
    }

    const sky = program("cloud"), scene = program("range"), sun = program("shadow")
    const shadow = gl.createTexture(), map = gl.createFramebuffer()
    const size = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 3072)
    gl.bindTexture(gl.TEXTURE_2D, shadow)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, size, size)
    for (const setting of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, setting, gl.LINEAR)
    for (const setting of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, setting, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, map)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error("Shadow buffer unavailable")
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    const camera = e.blood_alloc(60 * 4, 8)
    const capacity = Math.max(e.landscape_words(), e.forest_words(), e.settlement_words(),
        e.cloud_words(), e.courier_words(), e.mark_words(), e.storm_words(), e.ring_words())
    const scratch = e.blood_alloc(capacity * 4, 8)
    const rig = new Float32Array(e.memory.buffer, camera, 60)
    const skyData = new Float32Array(40)
    const identity = new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])

    function mesh() {
        const vao = gl.createVertexArray()
        const buffer = gl.createBuffer()
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        for (let i = 0; i < 2; i++) {
            gl.enableVertexAttribArray(i)
            gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12)
        }
        gl.bindVertexArray(null)
        return { vao, buffer, count: 0 }
    }

    const rain = mesh(), rings = mesh(), ghost = mesh()
    const range = mesh(), villages = mesh(), woods = mesh(), cloud = mesh(), marks = mesh(), craft = mesh()
    function upload(obj, n, dynamic = false) {
        if (!n || n > capacity || n % 18) throw Error("Incomplete triangle data")
        obj.count = n / 6
        gl.bindBuffer(gl.ARRAY_BUFFER, obj.buffer)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(e.memory.buffer, scratch, n),
            dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW)
    }

    function draw(obj) {
        gl.bindVertexArray(obj.vao)
        gl.drawArrays(gl.TRIANGLES, 0, obj.count)
    }

    let chart = -1
    function prepare(seed) {
        if (seed === chart) return
        upload(range, e.landscape(seed, scratch, capacity))
        upload(villages, e.settlements(seed, scratch, capacity))
        upload(woods, e.forest(seed, scratch, capacity))
        upload(cloud, e.clouds(seed, scratch, capacity))
        gl.bindFramebuffer(gl.FRAMEBUFFER, map)
        gl.viewport(0, 0, size, size)
        gl.enable(gl.DEPTH_TEST)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.useProgram(sun.handle)
        draw(villages)
        draw(woods)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        chart = seed
    }

    function paint(frame, seed, time, { mode, yaw, tilt, zoom, path, inset, rival }, weather, book, peer) {
        skyData.set(weather)
        if (mode === 3) skyData.fill(0,7,11)
        prepare(seed)
        const ratio = Math.min(6, Math.max(.2, canvas.width / canvas.height))
        const error = mode === 4 ? e.postcard(seed, time, ratio, camera, 60)
            : e.pilot_rig(frame, 80, mode, ratio, yaw, tilt, zoom, inset, camera, 60)
        if (error) throw Error("Cannot place camera")
        if (peer && e.ghost_pose(frame,80,peer.ghost,80,camera,60,peer.pose,24)) throw Error("Rival out of sync")
        const showGhost = peer && rival && mode < 3 && peer.model[23] > 0
        if (showGhost) upload(ghost,e.courier(peer.ghost,80,time,scratch,capacity),true)
        const n = mode < 3 ? e.waymarks(frame, 80, time, +path, scratch, capacity) : 0
        if (n) upload(marks, n, true)
        const count = mode < 3 && path ? e.ring_mesh(frame, 80, book, e.stamp_words(), scratch, capacity) : 0
        if (count) upload(rings, count, true)
        const drops = mode === 3 ? 0 : e.precipitation(frame, 80, camera, 60, time, scratch, capacity)
        if (drops) upload(rain, drops, true)
        const visible = mode !== 1 && mode !== 3
        if (visible) upload(craft, e.courier(frame, 80, time, scratch, capacity), true)
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.disable(gl.DEPTH_TEST)
        gl.useProgram(sky.handle)
        gl.uniformMatrix4fv(sky.eye, false, rig, 0, 16)
        gl.uniform4fv(sky.lens, rig, 32, 4)
        gl.uniform4fv(sky.weather, skyData, 7, 4)
        gl.bindVertexArray(null)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.enable(gl.DEPTH_TEST)
        gl.useProgram(scene.handle)
        gl.uniformMatrix4fv(scene.eye, false, rig, 0, 16)
        gl.uniform4fv(scene.lens, rig, 32, 4)
        gl.uniform1f(scene.time, time)
        gl.uniform4fv(scene.weather, skyData, 7, 4)
        gl.uniform4fv(scene.socks, skyData, 16, 24)
        gl.uniform1i(scene.airframe, 0)
        gl.uniformMatrix4fv(scene.plane, false, rig, 16, 16)
        gl.uniformMatrix4fv(scene.model, false, identity)
        draw(range)
        draw(villages)
        draw(woods)
        if (mode !== 3) draw(cloud)
        if (n) draw(marks)
        if (count) draw(rings)
        if (visible) {
            gl.uniformMatrix4fv(scene.model, false, rig, 16, 16)
            gl.uniform1i(scene.airframe, 1)
            draw(craft)
        }
        if (showGhost) {
            gl.uniformMatrix4fv(scene.model,false,peer.model,0,16)
            gl.uniform1f(scene.opacity,peer.model[23])
            gl.colorMask(false,false,false,false)
            draw(ghost)
            gl.colorMask(true,true,true,true)
            gl.depthFunc(gl.EQUAL)
            gl.enable(gl.BLEND)
            gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
            draw(ghost)
            gl.disable(gl.BLEND)
            gl.depthFunc(gl.LESS)
            gl.uniform1f(scene.opacity,0)
        }
        if (drops) {
            gl.uniformMatrix4fv(scene.model, false, identity)
            gl.enable(gl.BLEND)
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
            gl.depthMask(false)
            draw(rain)
            gl.depthMask(true)
            gl.disable(gl.BLEND)
        }
        gl.bindVertexArray(null)
        return rig
    }
    return paint
}
