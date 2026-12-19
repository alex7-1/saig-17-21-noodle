// Product-local speech adapter. Only built-in noodle tips have audio references.
(() => {
  'use strict'
  window.NoodleTuntunReader = ({topics, base, notify}) => {
    const references = new Map()
    for (const [topic, row] of Object.entries(topics)) {
      if (!/^(17|18|19|20|21)$/.test(topic)) continue
      for (let variant = 0; variant < 2; variant++) {
        const body = row[2 + variant].replace(/[。！]$/, '')
        for (const [tone, text] of Object.entries({yuan:'来试试！'+body+'！', meng:'要不要试试呀？'+body+'～', qiao:'我有个小主意，'+body+'。', wen:body+'。'})) {
          references.set(text, topic+'-'+variant+'-'+tone)
        }
      }
    }
    const engine = window.speechSynthesis
    let context, current, sequence = 0
    function stop() {
      sequence++
      const previous = current
      current = null
      if (!previous) return
      clearTimeout(previous.timer)
      previous.abort.abort()
      if (previous.utterance) {
        previous.utterance.onstart = previous.utterance.onend = previous.utterance.onerror = null
        try { engine.cancel() } catch {}
      }
      if (previous.source) {
        previous.source.onended = null
        try { previous.source.stop(); previous.source.disconnect() } catch {}
      }
      previous.target?.removeAttribute('data-speaking')
    }
    function unlock() {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext
        if (AudioContext && (!context || context.state === 'closed')) context = new AudioContext()
        if (context?.state !== 'running') context?.resume().catch(() => {})
        if (context) {
          const silent = context.createBufferSource()
          silent.buffer = context.createBuffer(1, 1, context.sampleRate)
          silent.connect(context.destination)
          silent.onended = () => silent.disconnect()
          silent.start()
        }
      } catch {}
    }
    function speak(text, voice, target) {
      stop()
      const reference = references.get(text)
      if (!reference) return false
      // Unlock during the actual click, before any network or voice-list wait.
      unlock()
      const run = current = {id:sequence, target, abort:new AbortController()}
      const active = () => current === run && run.id === sequence
      const finish = message => {
        if (!active()) return
        stop()
        if (message) notify(message)
      }
      const [pitch, rate, index] = ({spark:[1.32,1.12,1], calm:[.88,.94,0], sweet:[1.24,.98,0], bright:[1.06,1.07,1]})[voice] || [1,1,0]
      async function fallback() {
        if (!active() || run.fallback) return
        run.fallback = true
        clearTimeout(run.timer)
        if (run.utterance) {
          run.utterance.onstart = run.utterance.onend = run.utterance.onerror = null
          try { engine.cancel() } catch {}
          run.utterance = null
        }
        if (!context) { finish('请换浏览器'); return }
        notify('正在准备')
        run.timer = setTimeout(() => finish('请稍后再听'), 30000)
        try {
          const response = await fetch(new URL(reference, base), {
            signal:run.abort.signal, credentials:'omit', cache:'no-store',
            redirect:'error', referrerPolicy:'no-referrer'
          })
          if (!active()) return
          if (!response.ok || !/^audio\/wav\b/i.test(response.headers.get('content-type') || '')) throw Error('audio')
          const bytes = await response.arrayBuffer()
          if (!active()) return
          const audio = await context.decodeAudioData(bytes)
          if (!active()) return
          if (context.state !== 'running') { finish('请再点朗读'); return }
          const source = run.source = context.createBufferSource()
          source.buffer = audio
          source.playbackRate.value = rate
          source.connect(context.destination)
          source.onended = () => finish()
          clearTimeout(run.timer)
          run.timer = setTimeout(() => finish('请再点朗读'), audio.duration / rate * 1000 + 2000)
          target?.setAttribute('data-speaking', '')
          source.start()
          notify('')
        } catch { if (active()) finish('暂时读不了') }
      }
      let voices = []
      try {
        voices = (engine?.getVoices() || []).filter(v => v.localService && /^(zh([_-](cn|hans|sg))?($|[-_])|cmn)/i.test(v.lang) && !/hk|tw|hant/i.test(v.lang))
      } catch {}
      if (!voices.length || !window.SpeechSynthesisUtterance || /MicroMessenger|QQBrowser/i.test(navigator.userAgent)) {
        fallback()
        return true
      }
      try {
        const utterance = run.utterance = new window.SpeechSynthesisUtterance(text)
        const pool = voices.filter(v => ['spark','calm'].includes(voice) === /Kangkang|Yunxi|男声|\bmale\b/i.test(v.name))
        const options = pool.length ? pool : voices
        utterance.voice = options[index % options.length]
        utterance.lang = utterance.voice.lang
        utterance.pitch = pitch
        utterance.rate = rate
        utterance.onstart = () => {
          if (!active() || run.fallback) return
          run.started = true
          clearTimeout(run.timer)
          target?.setAttribute('data-speaking', '')
          run.timer = setTimeout(fallback, 45000)
        }
        utterance.onend = () => {
          if (!active() || run.fallback) return
          if (run.started) finish()
          else fallback()
        }
        utterance.onerror = fallback
        run.timer = setTimeout(fallback, 1800)
        engine.speak(utterance)
      } catch { fallback() }
      return true
    }
    return {speak, stop}
  }
})()
