function renderer(canvas, engine, shaders) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true })
    if (!gl) throw Error("Apogee needs WebGL 2. Try a browser with hardware acceleration enabled.")

    const { book, parts } = engine
    const materials = book.materials.map((name, i) => `const int ${name.toUpperCase()}=${i};`).join("")
    const named = source => source.replace("precision highp float;", "precision highp float;" + materials)

    function program(name) {
        const handle = gl.createProgram()
        for (const [suffix, type] of [["vert", gl.VERTEX_SHADER], ["frag", gl.FRAGMENT_SHADER]]) {
            const shader = gl.createShader(type)
            gl.shaderSource(shader, named(shaders[`${name}.${suffix}`]))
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

    const still = Object.fromEntries(["Landscape", "Towns", "Forest", "Clouds"].map(name => [name, mesh()]))
    const moving = Object.fromEntries(["Beacon", "Chevrons", "Rings", "Weather", "Courier", "Ghost"].map(name => [name, mesh()]))
    function build(obj, name, seconds, usage = gl.DYNAMIC_DRAW) {
        const vertices = engine.model(name, seconds)
        obj.count = vertices.length / 6
        if (!obj.count) return
        gl.bindBuffer(gl.ARRAY_BUFFER, obj.buffer)
        gl.bufferData(gl.ARRAY_BUFFER, vertices, usage)
    }

    function draw(obj) {
        if (!obj.count) return
        gl.bindVertexArray(obj.vao)
        gl.drawArrays(gl.TRIANGLES, 0, obj.count)
    }

    let chart
    function prepare() {
        if (engine.now.flight.chart === chart) return
        chart = engine.now.flight.chart
        for (const name in still) build(still[name], name, 0, gl.STATIC_DRAW)
        gl.bindFramebuffer(gl.FRAMEBUFFER, map)
        gl.viewport(0, 0, size, size)
        gl.enable(gl.DEPTH_TEST)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.useProgram(sun.handle)
        draw(still.Towns)
        draw(still.Forest)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }

    function paint(seconds, { view, yaw, tilt, zoom, path, inset, rival }) {
        prepare()
        const aspect = Math.min(6, Math.max(.2, canvas.width / canvas.height))
        engine.look(view, { aspect, yaw, tilt, zoom, inset }, seconds)
        const inFlight = view !== "Map" && view !== "Flyby"
        const shown = {
            Beacon: inFlight, Chevrons: inFlight && path, Rings: inFlight && path, Weather: view !== "Map",
            Courier: view !== "Nose" && view !== "Map",
            Ghost: inFlight && rival && engine.now.rival && parts.ghost_opacity[0] > 0,
        }
        for (const name in moving) {
            if (shown[name]) build(moving[name], name, seconds)
            else moving[name].count = 0
        }
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.disable(gl.DEPTH_TEST)
        gl.useProgram(sky.handle)
        gl.uniformMatrix4fv(sky.eye, false, parts.eye)
        gl.uniform4fv(sky.lens, parts.lens)
        gl.uniform4fv(sky.weather, parts.weather)
        gl.bindVertexArray(null)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.enable(gl.DEPTH_TEST)
        gl.useProgram(scene.handle)
        gl.uniformMatrix4fv(scene.eye, false, parts.eye)
        gl.uniform4fv(scene.lens, parts.lens)
        gl.uniform1f(scene.time, seconds)
        gl.uniform4fv(scene.weather, parts.weather)
        gl.uniform4fv(scene.socks, parts.socks)
        gl.uniform1i(scene.airframe, 0)
        gl.uniformMatrix4fv(scene.plane, false, parts.craft)
        gl.uniformMatrix4fv(scene.model, false, identity)
        draw(still.Landscape)
        draw(still.Towns)
        draw(still.Forest)
        if (view !== "Map") draw(still.Clouds)
        draw(moving.Beacon)
        draw(moving.Chevrons)
        draw(moving.Rings)
        gl.uniformMatrix4fv(scene.model, false, parts.craft)
        gl.uniform1i(scene.airframe, 1)
        draw(moving.Courier)
        if (moving.Ghost.count) drawGhost()
        if (moving.Weather.count) drawWeather()
        gl.bindVertexArray(null)
    }

    function drawGhost() {
        gl.uniformMatrix4fv(scene.model, false, parts.ghost)
        gl.uniform1f(scene.opacity, parts.ghost_opacity[0])
        gl.colorMask(false, false, false, false)
        draw(moving.Ghost)
        gl.colorMask(true, true, true, true)
        gl.depthFunc(gl.EQUAL)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        draw(moving.Ghost)
        gl.disable(gl.BLEND)
        gl.depthFunc(gl.LESS)
        gl.uniform1f(scene.opacity, 0)
    }

    function drawWeather() {
        gl.uniformMatrix4fv(scene.model, false, identity)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.depthMask(false)
        draw(moving.Weather)
        gl.depthMask(true)
        gl.disable(gl.BLEND)
    }
    return paint
}
