function flightRadio(engine, notify) {
    const switches = [el("sound"),el("log-sound")]
    const bank = new Map(), loops = [], calls = new Set()
    let context, output, enabled = false

    function display(value) {
        enabled = value
        for (const button of switches) {
            button.setAttribute("aria-pressed",String(enabled))
            button.title = enabled ? "Mute sound (V)" : "Turn sound on (V)"
            button.querySelector("use").setAttribute("href",enabled ? "#audible" : "#muted")
        }
        text("sound-label",enabled ? "Sound on" : "Sound off")
    }
    function source(voice) {
        if (!bank.has(voice)) {
            const samples = engine.pcm(voice)
            const buffer = context.createBuffer(1,samples.length,engine.sampleRate)
            buffer.copyToChannel(samples,0)
            bank.set(voice,buffer)
        }
        const player = context.createBufferSource()
        player.buffer = bank.get(voice)
        return player
    }
    function layer(voice) {
        const node = source(voice), volume = context.createGain()
        const stereo = context.createStereoPanner()
        node.loop = true
        volume.gain.value = 0
        node.connect(volume).connect(stereo).connect(output)
        node.start()
        return { node, volume, stereo }
    }
    function quiet(silenceCalls = true) {
        if (!context) return
        const now = context.currentTime
        for (const {node, volume} of loops.splice(0)) {
            volume.gain.setTargetAtTime(0,now,.012)
            node.stop(now+.08)
        }
        if (silenceCalls) {
            for (const node of calls) node.stop()
            calls.clear()
        }
    }
    function call(voice) {
        const node = source(voice), volume = context.createGain()
        node.connect(volume).connect(output)
        volume.gain.value = .39
        calls.add(node)
        node.onended = () => calls.delete(node)
        node.start()
    }
    function unavailable() {
        display(false)
        quiet()
        for (const button of switches) {
            button.disabled = true
            button.title = "Audio unavailable"
        }
        text("sound-label","No audio")
        notify("Sound unavailable. Flight controls are unchanged.")
    }
    function toggle() {
        if (switches[0].disabled) return
        if (enabled) {
            display(false)
            quiet()
            context.suspend().catch(unavailable)
            return
        }
        try {
            if (!context) {
                context = new AudioContext()
                output = context.createGain()
                output.gain.value = .68
                output.connect(context.destination)
            }
            display(true)
            context.resume().then(() => { if (enabled) call(17) }).catch(unavailable)
        } catch { unavailable() }
    }
    function update(since,mask,rate) {
        if (!enabled) return
        try {
            const panel = engine.audio(since,mask,rate)
            for (let i=0; i<panel[1]; i++) {
                const k = 2+4*i
                if (!loops[i]) loops[i] = layer(panel[k])
                const {node, volume, stereo} = loops[i]
                const now = context.currentTime
                volume.gain.setTargetAtTime(panel[k+1],now,.052)
                node.playbackRate.setTargetAtTime(panel[k+2],now,.068)
                stereo.pan.setTargetAtTime(panel[k+3],now,.08)
            }
            if (panel[0]) call(panel[0])
        } catch { unavailable() }
    }
    function settle(live,rate) {
        if (!enabled) return
        if (live && !loops.length) update(engine.frame[3],0,rate)
        if (!live && loops.length) quiet(false)
    }
    switches.forEach(button => button.addEventListener("click",toggle))
    return { toggle, update, settle, quiet }
}
