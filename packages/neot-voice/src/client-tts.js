(() => {
  if (window.__DSH_LOCAL_VOICE_INIT__) return;
  window.__DSH_LOCAL_VOICE_INIT__ = true;

  const STORAGE_KEY = "dsh_local_voice_prefs_v3";
  const DEFAULT_PREFS = { voice: "qwen:vivian", speed: 1.0, language: "auto", bargeIn: true };
  const SPEEDS = [0.9, 1.0, 1.15, 1.3];

  const VOICE_META = {
    "qwen:vivian":   { short: "Vivian",   desc: "亲切自然 · 女声" },
    "qwen:serena":   { short: "Serena",   desc: "温柔知性 · 女声" },
    "qwen:uncle_fu": { short: "Uncle Fu", desc: "沉稳磁性 · 男声" },
    "qwen:ryan":     { short: "Ryan",     desc: "阳光清晰 · 双语" },
    "qwen:dylan":    { short: "Dylan",    desc: "地道自然 · 北京话" },
    "qwen:eric":     { short: "Eric",     desc: "轻松幽默 · 四川话" },
    "qwen:aiden":    { short: "Aiden",    desc: "清晰自然 · 英文" },
    "qwen:ono_anna": { short: "Anna",     desc: "自然 · 日语" },
    "qwen:sohee":    { short: "Sohee",    desc: "自然 · 韩语" },
  };

  function getVoiceDisplay(id) {
    if (VOICE_META[id]) return VOICE_META[id];
    const found = voices.find((v) => v.id === id);
    if (found) {
      const parts = (found.label || id).split(/[·(]/);
      return { short: parts[0].trim(), desc: (parts[1] || "").replace(/\).*/, "").trim() };
    }
    return { short: id.replace(/^qwen:/, ""), desc: "" };
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      const merged = { ...DEFAULT_PREFS, ...saved };
      if (!merged.voice || merged.voice.startsWith("kokoro:")) merged.voice = DEFAULT_PREFS.voice;
      return merged;
    } catch { return { ...DEFAULT_PREFS }; }
  }
  function savePrefs(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch {}
  }

  let prefs = loadPrefs();
  let voices = Object.entries(VOICE_META).map(([id, m]) => ({ id, label: `${m.short} · ${m.desc}` }));

  function getApiBase() {
    const baseEl = document.querySelector("base");
    if (baseEl && baseEl.getAttribute("href")) {
      return new URL("api/local-voice", baseEl.href).pathname.replace(/\/$/, "");
    }
    if (location.pathname === "/ai" || location.pathname.startsWith("/ai/")) {
      return "/ai/api/local-voice";
    }
    return "/api/local-voice";
  }

  const ICON_SPEAK = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  const ICON_STOP = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor"/></svg>';
  const ICON_SPIN = '<svg class="dsh-lv-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9" stroke-opacity="0.22"/><path d="M21 12a9 9 0 0 0-9-9" stroke-linecap="round"/></svg>';
  const ICON_CALL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M4 10v4"/><path d="M8 7v10"/><path d="M12 4v16"/><path d="M16 7v10"/><path d="M20 10v4"/></svg>';
  const ICON_CHEVRON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  const ICON_CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  const ICON_CLOSE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  const style = document.createElement("style");
  style.textContent = `
    @keyframes dsh-lv-rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @keyframes dsh-lv-breathe {
      0%, 100% { transform: scale(0.88); opacity: 0.68; }
      50% { transform: scale(1.12); opacity: 1; }
    }
    @keyframes dsh-lv-enter {
      from { opacity: 0; transform: translateY(6px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes dsh-lv-pop-in {
      from { opacity: 0; transform: translateY(4px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes dsh-lv-speakbar {
      0%, 100% { height: 5px; }
      50% { height: 15px; }
    }

    .dsh-lv-spin { animation: dsh-lv-rotate 0.8s linear infinite; }

    /* Native composer call trigger right beside microphone */
    .dsh-lv-call-trigger {
      display: inline-flex; align-items: center; justify-content: center;
      width: 28px; height: 28px; padding: 0; border: none;
      border-radius: var(--dsw-radius-sm, 8px);
      background: transparent;
      color: var(--dsw-alias-label-secondary, currentColor);
      cursor: pointer; flex: none;
      transition: background 140ms ease, color 140ms ease, transform 120ms ease;
    }
    .dsh-lv-call-trigger:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.05));
      color: var(--dsw-alias-label-primary, currentColor);
    }
    .dsh-lv-call-trigger[data-calling="1"] {
      color: #d97757;
      background: rgba(217, 119, 87, 0.11);
    }

    .dsh-lv-msg-btn svg { pointer-events: none; }
    .dsh-lv-msg-btn[data-active="1"] {
      color: #d97757 !important;
      background: rgba(217, 119, 87, 0.11) !important;
    }

    /* Claude x Apple Dynamic Capsule — sits cleanly ABOVE composer card, NEVER overlaps input */
    .dsh-lv-callbar {
      box-sizing: border-box;
      width: 100%;
      max-width: min(520px, var(--dsh-composer-card-max-width, 760px));
      margin: 0 auto 10px auto;
      padding: 7px 9px 7px 14px;
      border-radius: 999px;
      border: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.09));
      background: var(--dsw-specific-input-major, #ffffff);
      box-shadow: var(--dsw-elevation-soft, 0 6px 24px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04));
      color: var(--dsw-alias-label-primary, #1a1a18);
      display: flex; align-items: center; gap: 10px;
      min-height: 44px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
      -webkit-font-smoothing: antialiased;
      animation: dsh-lv-enter 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    /* Organic living status indicator */
    .dsh-lv-visual {
      display: inline-flex; align-items: center; justify-content: center;
      width: 24px; height: 24px; flex: none;
    }
    .dsh-lv-orb {
      width: 10px; height: 10px; border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.14);
      animation: dsh-lv-breathe 2.1s ease-in-out infinite;
    }
    .dsh-lv-orb[data-phase="thinking"],
    .dsh-lv-orb[data-phase="transcribing"] {
      background: #d97757;
      box-shadow: 0 0 0 4px rgba(217, 119, 87, 0.15);
      animation-duration: 1.3s;
    }
    .dsh-lv-orb[data-phase="error"] {
      background: #dc2626;
      box-shadow: 0 0 0 4px rgba(220, 38, 38, 0.14);
      animation: none;
    }
    .dsh-lv-orb[data-phase="paused"] {
      background: var(--dsw-alias-label-tertiary, #8c8a83);
      box-shadow: 0 0 0 4px rgba(140, 138, 131, 0.14);
      animation: none;
    }

    .dsh-lv-bars {
      display: inline-flex; align-items: center; justify-content: center;
      gap: 2.5px; height: 18px; width: 24px; flex: none;
    }
    .dsh-lv-bars span {
      display: block; width: 2.5px; height: 5px; border-radius: 99px;
      background: #10b981;
      transition: height 55ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .dsh-lv-bars[data-mode="speaking"] span {
      background: #d97757;
      animation: dsh-lv-speakbar 0.72s ease-in-out infinite;
    }
    .dsh-lv-bars[data-mode="speaking"] span:nth-child(2) { animation-delay: 0.12s; }
    .dsh-lv-bars[data-mode="speaking"] span:nth-child(3) { animation-delay: 0.24s; }
    .dsh-lv-bars[data-mode="speaking"] span:nth-child(4) { animation-delay: 0.36s; }
    .dsh-lv-bars[data-mode="speaking"] span:nth-child(5) { animation-delay: 0.18s; }

    /* Calm status text */
    .dsh-lv-copy {
      flex: 1; min-width: 0;
      display: flex; align-items: baseline; gap: 8px;
      overflow: hidden;
    }
    .dsh-lv-title {
      font-size: 13px; font-weight: 500; letter-spacing: -0.01em;
      color: var(--dsw-alias-label-primary, #1a1a18);
      white-space: nowrap; flex: none;
    }
    .dsh-lv-caption {
      font-size: 12px; font-weight: 400;
      color: var(--dsw-alias-label-tertiary, #8c8a83);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      min-width: 0;
    }

    /* Ghost pills — whisper-quiet Apple chrome */
    .dsh-lv-controls {
      display: inline-flex; align-items: center; gap: 4px; flex: none;
    }
    .dsh-lv-ghost-btn {
      display: inline-flex; align-items: center; gap: 4px;
      height: 28px; padding: 0 9px; border: none; border-radius: 999px;
      background: transparent;
      color: var(--dsw-alias-label-secondary, #5c5b56);
      font-size: 12px; font-weight: 500; letter-spacing: -0.01em;
      cursor: pointer; white-space: nowrap;
      transition: background 140ms ease, color 140ms ease;
    }
    .dsh-lv-ghost-btn:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
      color: var(--dsw-alias-label-primary, #1a1a18);
    }

    .dsh-lv-action-pill {
      display: inline-flex; align-items: center; justify-content: center;
      height: 28px; padding: 0 11px; border: none; border-radius: 999px;
      background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
      color: var(--dsw-alias-label-primary, #1a1a18);
      font-size: 12px; font-weight: 500; letter-spacing: -0.01em;
      cursor: pointer; white-space: nowrap;
      transition: background 140ms ease, transform 100ms ease;
    }
    .dsh-lv-action-pill:hover {
      background: var(--dsw-alias-interactive-bg-hover-solid, rgba(0, 0, 0, 0.10));
    }
    .dsh-lv-action-pill:active { transform: scale(0.97); }

    .dsh-lv-end-btn {
      display: inline-flex; align-items: center; justify-content: center;
      width: 28px; height: 28px; padding: 0; border: none; border-radius: 50%;
      background: rgba(220, 38, 38, 0.10);
      color: #dc2626;
      cursor: pointer; flex: none;
      transition: background 150ms ease, color 150ms ease, transform 120ms ease;
    }
    .dsh-lv-end-btn:hover {
      background: #dc2626; color: #ffffff;
    }
    .dsh-lv-end-btn:active { transform: scale(0.94); }

    /* Apple macOS-style Frosted Popover Menu */
    .dsh-lv-popover {
      position: fixed; z-index: 9995; width: 248px; padding: 6px;
      border-radius: 14px;
      border: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.10));
      background: var(--dsw-specific-input-major, #ffffff);
      color: var(--dsw-alias-label-primary, #1a1a18);
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.05);
      backdrop-filter: blur(20px) saturate(180%); -webkit-backdrop-filter: blur(20px) saturate(180%);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
      animation: dsh-lv-pop-in 150ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .dsh-lv-pop-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 6px 8px 4px 8px;
    }
    .dsh-lv-pop-label {
      font-size: 11px; font-weight: 600; letter-spacing: 0.02em;
      color: var(--dsw-alias-label-tertiary, #8c8a83);
    }
    .dsh-lv-pop-list {
      max-height: 220px; overflow-y: auto;
      display: flex; flex-direction: column; gap: 1px;
    }
    .dsh-lv-pop-item {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      width: 100%; padding: 7px 8px; border: none; border-radius: 8px;
      background: transparent; color: inherit; cursor: pointer; text-align: left;
      transition: background 100ms ease;
    }
    .dsh-lv-pop-item:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
    }
    .dsh-lv-pop-item-text { display: flex; flex-direction: column; min-width: 0; }
    .dsh-lv-pop-item-name { font-size: 13px; font-weight: 500; line-height: 17px; }
    .dsh-lv-pop-item-desc { font-size: 11px; color: var(--dsw-alias-label-tertiary, #8c8a83); line-height: 15px; }
    .dsh-lv-pop-check { color: #d97757; flex: none; display: inline-flex; }

    .dsh-lv-pop-sep {
      height: 0.5px; margin: 6px 4px;
      background: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
    }
    .dsh-lv-seg {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px;
      padding: 2px; border-radius: 8px;
      background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
      margin: 4px 4px 2px 4px;
    }
    .dsh-lv-seg button {
      height: 24px; border: none; border-radius: 6px;
      background: transparent; color: var(--dsw-alias-label-secondary, #5c5b56);
      font-size: 11px; font-weight: 500; cursor: pointer;
      transition: background 120ms ease, color 120ms ease, box-shadow 120ms ease;
    }
    .dsh-lv-seg button[data-selected="1"] {
      background: var(--dsw-specific-input-major, #ffffff);
      color: var(--dsw-alias-label-primary, #1a1a18);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.10);
    }
    .dsh-lv-toggle-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 6px 8px 4px 8px; cursor: pointer;
    }
    .dsh-lv-switch {
      position: relative; width: 30px; height: 17px; border-radius: 999px; flex: none;
      background: var(--dsw-alias-border-l2, rgba(0,0,0,0.18));
      transition: background 150ms ease;
    }
    .dsh-lv-switch[data-on="1"] { background: #10b981; }
    .dsh-lv-switch::after {
      content: ""; position: absolute; top: 2px; left: 2px;
      width: 13px; height: 13px; border-radius: 50%; background: #ffffff;
      box-shadow: 0 1px 2px rgba(0,0,0,0.18);
      transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .dsh-lv-switch[data-on="1"]::after { transform: translateX(13px); }
  `;
  document.head.appendChild(style);

  // ======================== WAV Encoder (16kHz Mono PCM16) ========================
  function downsampleTo16k(float32, inRate) {
    if (inRate === 16000) return float32;
    const ratio = inRate / 16000;
    const outLen = Math.max(1, Math.round(float32.length / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(float32.length, Math.floor((i + 1) * ratio));
      let sum = 0, cnt = 0;
      for (let j = start; j < end; j++) { sum += float32[j]; cnt++; }
      out[i] = cnt > 0 ? sum / cnt : float32[start] || 0;
    }
    return out;
  }

  function encodeWav16k(chunks, sampleRate) {
    let totalLen = 0;
    for (const c of chunks) totalLen += c.length;
    const merged = new Float32Array(totalLen);
    let off = 0;
    for (const c of chunks) { merged.set(c, off); off += c.length; }
    const pcm = downsampleTo16k(merged, sampleRate);
    const buf = new ArrayBuffer(44 + pcm.length * 2);
    const v = new DataView(buf);
    const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    writeStr(0, "RIFF");
    v.setUint32(4, 36 + pcm.length * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true);
    v.setUint32(28, 16000 * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    writeStr(36, "data");
    v.setUint32(40, pcm.length * 2, true);
    let idx = 44;
    for (let i = 0; i < pcm.length; i++) {
      const s = Math.max(-1, Math.min(1, pcm[i]));
      v.setInt16(idx, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      idx += 2;
    }
    return new Blob([buf], { type: "audio/wav" });
  }

  // ======================== Web Audio PCM16 Streaming TTS Player ========================
  let playCtx = null;
  let masterGain = null;
  let playSessionId = 0;
  let activeTurn = null;
  let activeStatus = "idle";
  let activeAbort = null;
  let scheduledSources = [];
  let nextPlayTime = 0;
  let sentenceQueue = [];
  let queueRunning = false;
  let onQueueDrain = null;
  let recentSpokenText = "";

  function ensurePlayCtx() {
    if (!playCtx || playCtx.state === "closed") {
      const AC = window.AudioContext || window.webkitAudioContext;
      playCtx = new AC({ sampleRate: 24000 });
      masterGain = null;
    }
    if (!masterGain) {
      masterGain = playCtx.createGain();
      masterGain.gain.value = 1.0;
      masterGain.connect(playCtx.destination);
    }
    if (playCtx.state === "suspended") playCtx.resume().catch(() => {});
    return playCtx;
  }

  function updateMessageButtons() {
    document.querySelectorAll(".dsh-lv-msg-btn").forEach((btn) => {
      const t = btn.getAttribute("data-turn");
      const isMatch = activeTurn !== null && String(t) === String(activeTurn);
      const nextState = isMatch ? (activeStatus === "loading" ? "loading" : "playing") : "idle";
      if (btn.getAttribute("data-lv-state") === nextState) return;
      btn.setAttribute("data-lv-state", nextState);
      if (nextState !== "idle") {
        btn.setAttribute("data-active", "1");
        btn.innerHTML = nextState === "loading" ? ICON_SPIN : ICON_STOP;
        btn.title = nextState === "loading" ? "正在合成语音…（点击停止）" : "停止朗读";
        btn.setAttribute("aria-label", "停止朗读");
      } else {
        btn.removeAttribute("data-active");
        btn.innerHTML = ICON_SPEAK;
        btn.title = "朗读此条回复";
        btn.setAttribute("aria-label", "朗读回复");
      }
    });
  }

  function duckPlayback(ducked) {
    if (!masterGain || !playCtx) return;
    try {
      const now = playCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(ducked ? 0.16 : 1.0, now, 0.04);
    } catch {}
  }

  function stopPlayback() {
    playSessionId++;
    sentenceQueue = [];
    queueRunning = false;
    onQueueDrain = null;
    if (activeAbort) { try { activeAbort.abort(); } catch {} activeAbort = null; }
    if (masterGain && playCtx) {
      try {
        masterGain.gain.setValueAtTime(0, playCtx.currentTime);
        masterGain.disconnect();
      } catch {}
      masterGain = null;
    }
    for (const src of scheduledSources) {
      try { src.onended = null; src.stop(); src.disconnect(); } catch {}
    }
    scheduledSources = [];
    nextPlayTime = 0;
    activeTurn = null;
    activeStatus = "idle";
    updateMessageButtons();
  }

  function schedulePcm16Chunk(pcmBytes, sampleRate, mySessionId) {
    if (mySessionId !== playSessionId || pcmBytes.byteLength < 2) return;
    const ctx = ensurePlayCtx();
    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);
    const numSamples = Math.floor(pcmBytes.byteLength / 2);
    const audioBuf = ctx.createBuffer(1, numSamples, sampleRate);
    const ch = audioBuf.getChannelData(0);
    for (let i = 0; i < numSamples; i++) ch[i] = view.getInt16(i * 2, true) / 32768.0;

    const now = ctx.currentTime;
    const isFreshStart = nextPlayTime <= now + 0.005;
    // Apply 3ms micro-fade on fresh starts to prevent any audible click
    if (isFreshStart && numSamples > 96) {
      const ramp = 72;
      for (let i = 0; i < ramp; i++) ch[i] *= i / ramp;
    }

    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    const rate = Number(prefs.speed) || 1.0;
    src.playbackRate.value = rate;
    src.connect(masterGain || ctx.destination);

    // 140ms initial jitter buffer absorbs HTTPS & GPU chunk jitter so playback never stutters
    const startAt = isFreshStart ? now + 0.14 : nextPlayTime;
    src.start(startAt);
    nextPlayTime = startAt + audioBuf.duration / rate;

    scheduledSources.push(src);
    src.onended = () => {
      const idx = scheduledSources.indexOf(src);
      if (idx >= 0) scheduledSources.splice(idx, 1);
      if (mySessionId === playSessionId && !queueRunning && sentenceQueue.length === 0 && scheduledSources.length === 0) {
        activeTurn = null;
        activeStatus = "idle";
        updateMessageButtons();
        if (onQueueDrain) {
          const cb = onQueueDrain;
          onQueueDrain = null;
          cb();
        }
      }
    };

    if (activeStatus !== "playing") {
      activeStatus = "playing";
      updateMessageButtons();
      if (call.active && call.phase === "thinking") {
        setCallState("speaking", "播报中", "");
      }
    }
  }

  async function streamOneSentence(text, mySessionId) {
    const ac = new AbortController();
    activeAbort = ac;
    try {
      const resp = await fetch(`${getApiBase()}/tts-stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        signal: ac.signal,
        body: JSON.stringify({
          input: text,
          voice: prefs.voice,
          speed: Number(prefs.speed) || 1.0,
          clean_markdown: true,
        }),
      });
      if (!resp.ok || !resp.body) throw new Error(`TTS stream HTTP ${resp.status}`);
      const sr = Number(resp.headers.get("x-audio-sample-rate")) || 24000;
      const reader = resp.body.getReader();
      let leftover = null;

      while (true) {
        if (mySessionId !== playSessionId) { try { reader.cancel(); } catch {} return; }
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        let chunk = value;
        if (leftover) {
          const merged = new Uint8Array(leftover.byteLength + chunk.byteLength);
          merged.set(leftover, 0);
          merged.set(chunk, leftover.byteLength);
          chunk = merged;
          leftover = null;
        }
        if (chunk.byteLength % 2 === 1) {
          leftover = chunk.slice(chunk.byteLength - 1);
          chunk = chunk.slice(0, chunk.byteLength - 1);
        }
        if (chunk.byteLength >= 2) schedulePcm16Chunk(chunk, sr, mySessionId);
      }
    } catch (err) {
      if (!ac.signal.aborted) console.warn("[dsh-local-voice] stream TTS error:", err);
    } finally {
      if (activeAbort === ac) activeAbort = null;
    }
  }

  async function pumpSentenceQueue(mySessionId) {
    if (queueRunning) return;
    queueRunning = true;
    let firstDispatched = false;
    try {
      while (sentenceQueue.length > 0 && mySessionId === playSessionId) {
        let batch = sentenceQueue.shift() || "";
        // First chunk goes out immediately for lowest TTFA; subsequent queued chunks coalesce
        // into natural 120-160 char paragraphs to eliminate per-request prefill gaps & stutters!
        if (firstDispatched) {
          while (sentenceQueue.length > 0 && batch.length + sentenceQueue[0].length <= 155) {
            batch = `${batch} ${sentenceQueue.shift()}`;
          }
        }
        firstDispatched = true;
        if (!batch.trim()) continue;
        await streamOneSentence(batch.trim(), mySessionId);
      }
    } finally {
      if (mySessionId === playSessionId) {
        queueRunning = false;
        if (sentenceQueue.length > 0) {
          void pumpSentenceQueue(mySessionId);
        } else if (scheduledSources.length === 0) {
          activeTurn = null;
          activeStatus = "idle";
          updateMessageButtons();
          if (onQueueDrain) {
            const cb = onQueueDrain;
            onQueueDrain = null;
            cb();
          }
        }
      }
    }
  }

  function enqueueSpeak(turnId, text) {
    const clean = (text || "").trim();
    if (!clean) return;
    recentSpokenText = (recentSpokenText + " " + clean).slice(-240);
    ensurePlayCtx();
    if (activeTurn !== turnId) {
      stopPlayback();
      activeTurn = turnId;
      activeStatus = "loading";
      updateMessageButtons();
    }
    const mySessionId = playSessionId;
    sentenceQueue.push(clean);
    void pumpSentenceQueue(mySessionId);
  }

  function splitSentences(text) {
    const cleaned = (text || "").replace(/\r/g, "").trim();
    if (!cleaned) return [];
    const rawParts = cleaned.split(/(?<=[。！？；.!?\n])\s*/).map((s) => s.trim()).filter(Boolean);
    const chunks = [];
    let buf = "";
    for (const part of rawParts) {
      const limit = chunks.length === 0 ? 48 : 96;
      if (buf.length + part.length <= limit) {
        buf = buf ? `${buf} ${part}` : part;
      } else {
        if (buf) chunks.push(buf);
        if (part.length <= 120) buf = part;
        else {
          for (let i = 0; i < part.length; i += 100) chunks.push(part.slice(i, i + 100));
          buf = "";
        }
      }
    }
    if (buf) chunks.push(buf);
    return chunks.slice(0, 40);
  }

  function speakFullMessage(turnId, text) {
    stopPlayback();
    const parts = splitSentences(text);
    if (parts.length === 0) return;
    ensurePlayCtx();
    activeTurn = turnId;
    activeStatus = "loading";
    updateMessageButtons();
    const mySessionId = playSessionId;
    for (const p of parts) sentenceQueue.push(p);
    void pumpSentenceQueue(mySessionId);
  }

  function extractTurnAssistantText(turnId) {
    const sel = `[data-chat-turn="${CSS.escape(String(turnId))}"][data-chat-flow-kind="assistant-step"]:not([data-turn-process-member]):not([data-turn-process-hidden])`;
    const nodes = Array.from(document.querySelectorAll(sel));
    const parts = [];
    for (const node of nodes) {
      const clone = node.cloneNode(true);
      clone.querySelectorAll('pre, details, [data-variant="think"], [data-turn-process-inline], [data-turn-usage-details], button, svg, style, script').forEach((el) => el.remove());
      const txt = (clone.innerText || clone.textContent || "").trim();
      if (txt) parts.push(txt);
    }
    return parts.join("\n").trim();
  }

  // ======================== Composer Submission Helper (Lexical-safe) ========================
  function getExistingAssistantTurns() {
    const ids = new Set();
    document.querySelectorAll('[data-chat-flow-kind="assistant-step"]').forEach((el) => {
      const id = el.getAttribute("data-chat-turn");
      if (id) ids.add(id);
    });
    document.querySelectorAll("[data-turn-tail]").forEach((el) => {
      const id = el.getAttribute("data-turn-tail");
      if (id) ids.add(id);
    });
    return ids;
  }

  function findComposerSendButton(card) {
    const buttons = Array.from(card.querySelectorAll("button")).filter(
      (b) => !b.classList.contains("dsh-lv-call-trigger") && !b.closest(".dsh-lv-callbar")
    );
    return buttons.at(-1) || null;
  }

  async function insertTextIntoLexical(editor, text) {
    editor.focus();
    // Strategy 1: Native paste event (handled asynchronously by dsh Lexical keymap.pasteText)
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      editor.dispatchEvent(new ClipboardEvent("paste", {
        clipboardData: dt, bubbles: true, cancelable: true,
      }));
    } catch {}

    // Wait for Lexical's async editor.update() to flush before checking DOM (prevents double-insert!)
    await new Promise((r) => setTimeout(r, 75));
    if ((editor.textContent || "").trim().length > 0) return;

    // Strategy 2 (only if paste truly didn't insert anything)
    try {
      const target = editor.querySelector("p") || editor;
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(target);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      if (!document.execCommand("insertText", false, text)) {
        editor.dispatchEvent(new InputEvent("beforeinput", {
          inputType: "insertText", data: text, bubbles: true, cancelable: true,
        }));
      }
    } catch {}
  }

  function findComposerStopButton(card) {
    if (!card) return null;
    const buttons = Array.from(card.querySelectorAll("button")).filter(
      (b) => !b.classList.contains("dsh-lv-call-trigger") && !b.closest(".dsh-lv-callbar") && !b.disabled
    );
    return buttons.find((b) => !!b.querySelector('svg[viewBox="0 0 16 16"] rect[width="10"][height="10"]')) || null;
  }

  function abortDshGeneration() {
    const card = document.querySelector("[data-composer-card]");
    const stopBtn = findComposerStopButton(card);
    if (stopBtn) {
      try { stopBtn.click(); return true; } catch {}
    }
    return false;
  }

  // Only instant emergency hangup stays hardcoded; all natural conversational control
  // (ending chat, muting, pausing, changing voice/speed) is intelligently handled by the Agent via `voice_control`.
  const INSTANT_HANGUP_RE = /^(?:停止通话|结束通话|退出通话|关闭通话|关掉通话|停止语音|关闭语音|退出语音|挂断|挂断通话|hang ?up|end call)$/i;

  function matchVoiceCommand(rawText) {
    const clean = (rawText || "").replace(/[\s，。！？,.!?、~～]+/g, "");
    if (!clean) return null;
    if (INSTANT_HANGUP_RE.test(clean)) return "hangup";
    return null;
  }

  function isLikelyEcho(recognized, spoken) {
    const a = (recognized || "").replace(/[^\u4e00-\u9fffa-zA-Z0-9]/g, "").toLowerCase();
    const b = (spoken || "").replace(/[^\u4e00-\u9fffa-zA-Z0-9]/g, "").toLowerCase();
    if (!a || !b || a.length > 24) return false;
    if (b.includes(a)) return true;
    let hits = 0;
    for (let i = 0; i < a.length - 1; i++) {
      if (b.includes(a.slice(i, i + 2))) hits++;
    }
    return a.length >= 4 && hits / (a.length - 1) >= 0.7;
  }

  async function submitPromptToDsh(text) {
    const card = document.querySelector("[data-composer-card]");
    const editor = card?.querySelector("[data-composer-input]");
    if (!card || !editor) throw new Error("未找到输入框");

    // If a previous generation is still running, abort it first so context switches cleanly
    if (findComposerStopButton(card)) {
      abortDshGeneration();
      await new Promise((r) => setTimeout(r, 180));
    }

    if ((editor.textContent || "").trim().length > 0) {
      editor.focus();
      try { document.execCommand("selectAll", false); document.execCommand("delete", false); } catch {}
      await new Promise((r) => setTimeout(r, 40));
    }

    await insertTextIntoLexical(editor, text);

    let sendBtn = null;
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 35));
      sendBtn = findComposerSendButton(card);
      if (sendBtn && !sendBtn.disabled && !findComposerStopButton(card) && (editor.textContent || "").trim().length > 0) break;
    }

    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
      return true;
    }

    editor.focus();
    editor.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true,
    }));
    await new Promise((r) => setTimeout(r, 120));
    if ((editor.textContent || "").trim().length > 0) {
      throw new Error("请先打开或选择对话");
    }
    return true;
  }

  // ======================== Ultra-Low-Latency Call Mode (v2: Silero VAD + Semantic Turn-Taking) ========================
  const call = {
    active: false,
    epoch: 0,
    phase: "idle", // idle | listening | speech | holding | transcribing | thinking | speaking | paused | error
    titleText: "",
    captionText: "",
    stream: null,
    micCtx: null,
    processor: null,
    micPaused: true,
    chunks: [],
    preBuffer: [],
    sampleRate: 48000,
    speechDetected: false,
    speechStartAt: 0,
    lastVoiceAt: 0,
    noiseFloor: 0.012,
    barsEl: null,
    barEl: null,
    baselineTurns: new Set(),
    streamingTurnId: null,
    spokenOffset: 0,
    firstChunkSent: false,
    replyCompleted: false,
    pollTimer: null,
    asrAbort: null,
    turnCheckAbort: null,
    turnCheckInFlight: false,
    lastHoldCheckAt: 0,
    // Two-stage Duck-and-Verify Barge-In state
    bargeFrames: 0,
    bargeCapturing: false,
    bargeVerifyInFlight: false,
    bargeChunks: [],
    bargeStartAt: 0,
    bargeLastVoiceAt: 0,
    bargeAbort: null,
    wasBargedIn: false,
    // Live preview state
    previewTimer: null,
    previewAbort: null,
    previewInFlight: false,
    captionEl: null,
    suppressTurnTts: false,
  };

  function cancelPendingVoiceRequests() {
    if (call.asrAbort) { try { call.asrAbort.abort(); } catch {} call.asrAbort = null; }
    if (call.turnCheckAbort) { try { call.turnCheckAbort.abort(); } catch {} call.turnCheckAbort = null; }
    if (call.bargeAbort) { try { call.bargeAbort.abort(); } catch {} call.bargeAbort = null; }
    call.turnCheckInFlight = false;
    call.bargeCapturing = false;
    call.bargeVerifyInFlight = false;
    call.bargeChunks = [];
    call.bargeFrames = 0;
  }

  async function callAsrApi(wavBlob, signal, requireSpeech = true) {
    const lang = encodeURIComponent(prefs.language || "auto");
    const reqS = requireSpeech ? "1" : "0";
    const resp = await fetch(`${getApiBase()}/asr?language=${lang}&require_speech=${reqS}`, {
      method: "POST",
      headers: { "Content-Type": "audio/wav" },
      credentials: "same-origin",
      body: wavBlob,
      signal,
    });
    if (!resp.ok) throw new Error(`ASR HTTP ${resp.status}`);
    return resp.json();
  }

  async function callTurnCheckApi(phase, text, pauseMs, signal) {
    const resp = await fetch(`${getApiBase()}/turn-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      signal,
      body: JSON.stringify({
        phase,
        text,
        pause_ms: Math.round(pauseMs),
        recent_ai_text: phase === "ai_speaking" ? recentSpokenText : "",
      }),
    });
    if (!resp.ok) return { decision: phase === "ai_speaking" ? "barge_in" : "send", source: "http_err" };
    return resp.json();
  }

  function pauseCallMic(caption = "点击「继续」恢复聆听") {
    if (!call.active) return;
    call.epoch++;
    stopPreviewLoop();
    cancelPendingVoiceRequests();
    duckPlayback(false);
    releaseMic(); // Stops hardware mic tracks immediately so browser recording dot turns off!
    setCallState("paused", "已暂停", caption);
  }

  function stopReplyAndPause(caption = "已停止播报 · 点击「继续」说话") {
    call.suppressTurnTts = true;
    stopStreamWatcher();
    stopPlayback();
    abortDshGeneration();
    if (call.active) pauseCallMic(caption);
  }

  function handleAgentVoiceCommand(cmd) {
    if (!cmd || !cmd.action) return;
    if (cmd.silent) {
      call.suppressTurnTts = true;
      stopPlayback();
    }
    switch (cmd.action) {
      case "hangup":
        stopCallMode(false);
        break;
      case "pause_mic":
        stopStreamWatcher();
        if (cmd.silent !== false) stopPlayback();
        if (call.active) pauseCallMic("已由助手暂停麦克风");
        break;
      case "resume_mic":
        call.suppressTurnTts = false;
        if (call.active) void startListeningTurn();
        else startCallMode();
        break;
      case "stop_speaking":
        stopReplyAndPause("已停止播报 · 点击「继续」说话");
        break;
      case "set_voice":
        if (cmd.voice) {
          prefs.voice = cmd.voice;
          savePrefs(prefs);
          if (call.active) renderCallBar();
        }
        break;
      case "set_speed":
        if (typeof cmd.speed === "number" && cmd.speed >= 0.8 && cmd.speed <= 1.5) {
          prefs.speed = Number(cmd.speed.toFixed(2));
          savePrefs(prefs);
          if (call.active) renderCallBar();
        }
        break;
    }
  }

  // Subscribe to real-time Agent `voice_control` SSE channel
  let eventSource = null;
  function connectVoiceEvents() {
    if (eventSource) return;
    try {
      const es = new EventSource(`${getApiBase()}/events`, { withCredentials: true });
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.type === "command") handleAgentVoiceCommand(msg);
        } catch {}
      };
      es.onerror = () => {
        try { es.close(); } catch {}
        eventSource = null;
        setTimeout(connectVoiceEvents, 4000);
      };
      eventSource = es;
    } catch {}
  }
  connectVoiceEvents();

  function setCaptionLive(txt) {
    call.captionText = txt;
    if (call.captionEl && call.captionEl.isConnected) {
      call.captionEl.textContent = txt;
    }
  }

  function stopPreviewLoop() {
    if (call.previewTimer) { clearInterval(call.previewTimer); call.previewTimer = null; }
    if (call.previewAbort) { try { call.previewAbort.abort(); } catch {} call.previewAbort = null; }
    call.previewInFlight = false;
  }

  function startPreviewLoop() {
    stopPreviewLoop();
    const myEpoch = call.epoch;
    call.previewTimer = setInterval(async () => {
      if (myEpoch !== call.epoch || !call.active) return;
      if ((call.phase !== "speech" && call.phase !== "holding") || call.previewInFlight || call.turnCheckInFlight || call.chunks.length < 14) return;
      call.previewInFlight = true;
      const snapshot = call.chunks.slice();
      const ac = new AbortController();
      call.previewAbort = ac;
      try {
        const wavBlob = encodeWav16k(snapshot, call.sampleRate);
        const data = await callAsrApi(wavBlob, ac.signal, true);
        if (myEpoch !== call.epoch || !call.active || (call.phase !== "speech" && call.phase !== "holding")) return;
        const partial = (data.text || "").trim();
        if (partial && data.has_speech !== false) {
          const cmd = matchVoiceCommand(partial);
          if (cmd === "hangup") {
            stopCallMode(true);
            return;
          }
          setCaptionLive(partial);
        }
      } catch {}
      finally {
        if (call.previewAbort === ac) call.previewAbort = null;
        call.previewInFlight = false;
      }
    }, 1300);
  }

  function setCallState(phase, titleText, captionText = "") {
    call.phase = phase;
    call.titleText = titleText;
    call.captionText = captionText;
    renderCallBar();
  }

  function stopStreamWatcher() {
    if (call.pollTimer) { clearInterval(call.pollTimer); call.pollTimer = null; }
    call.streamingTurnId = null;
    call.spokenOffset = 0;
    call.firstChunkSent = false;
    call.replyCompleted = false;
  }

  function releaseMic() {
    call.micPaused = true;
    if (call.processor) {
      try { call.processor.disconnect(); } catch {}
      call.processor.onaudioprocess = null;
      call.processor = null;
    }
    if (call.micCtx) {
      try { call.micCtx.close(); } catch {}
      call.micCtx = null;
    }
    if (call.stream) {
      call.stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
      call.stream = null;
    }
  }

  function stopCallMode(abortGen = false) {
    call.epoch++;
    call.active = false;
    call.phase = "idle";
    call.suppressTurnTts = true;
    closePopover();
    stopPreviewLoop();
    stopStreamWatcher();
    cancelPendingVoiceRequests();
    stopPlayback();
    if (abortGen) abortDshGeneration();
    releaseMic();
    if (call.barEl) { call.barEl.remove(); call.barEl = null; call.barsEl = null; call.captionEl = null; }
    updateCallTriggerAttrs();
  }

  function updateCallTriggerAttrs() {
    document.querySelectorAll(".dsh-lv-call-trigger").forEach((b) => {
      if (call.active) {
        b.setAttribute("data-calling", "1");
        b.title = "退出语音通话";
      } else {
        b.removeAttribute("data-calling");
        b.title = "语音通话 · 右键切换音色";
      }
    });
  }

  function updateLevelBars(rms) {
    if (!call.barsEl || call.barsEl.getAttribute("data-mode") === "speaking") return;
    const level = Math.min(1, rms / 0.11);
    const spans = call.barsEl.children;
    const weights = [0.55, 0.9, 1.0, 0.85, 0.5];
    for (let i = 0; i < spans.length; i++) {
      const h = Math.max(4, Math.round(4 + level * 13 * weights[i] * (0.78 + Math.random() * 0.22)));
      spans[i].style.height = `${h}px`;
    }
  }

  // Stage 2 of Duck-and-Verify Barge-In: verify with Qwen3-ASR + Silero VAD + Semantic Router
  async function verifyBargeIn(myEpoch) {
    if (myEpoch !== call.epoch || !call.active || call.bargeVerifyInFlight) return;
    if (call.phase !== "speaking" && call.phase !== "thinking") {
      duckPlayback(false);
      call.bargeCapturing = false;
      call.bargeChunks = [];
      return;
    }

    call.bargeVerifyInFlight = true;
    const snapshot = call.bargeChunks.slice();
    const ac = new AbortController();
    call.bargeAbort = ac;

    try {
      const wavBlob = encodeWav16k(snapshot, call.sampleRate);
      const asrData = await callAsrApi(wavBlob, ac.signal, true);
      if (myEpoch !== call.epoch || !call.active) return;

      const text = (asrData.text || "").trim();
      if (!text || asrData.has_speech === false) {
        // False trigger (noise / breathing / keyboard) -> smoothly restore AI volume!
        duckPlayback(false);
        call.bargeCapturing = false;
        call.bargeChunks = [];
        call.bargeFrames = 0;
        return;
      }

      const tc = await callTurnCheckApi("ai_speaking", text, 400, ac.signal);
      if (myEpoch !== call.epoch || !call.active) return;

      const decision = tc?.decision || "barge_in";
      if (decision === "echo" || decision === "backchannel") {
        // Pure backchannel ("嗯"/"对"/"继续") or speaker echo -> keep AI talking seamlessly!
        duckPlayback(false);
        call.bargeCapturing = false;
        call.bargeChunks = [];
        call.bargeFrames = 0;
        return;
      }

      if (decision === "exit_chat") {
        stopCallMode(true);
        return;
      }
      if (decision === "exit_voice") {
        stopCallMode(false);
        return;
      }
      if (decision === "stop_reply") {
        stopReplyAndPause("已停止播报 · 点击「继续」说话");
        return;
      }

      // Confirmed real barge-in! Stop AI & seamlessly carry over captured audio into active speech turn
      const carryChunks = call.bargeChunks.slice();
      const now = performance.now();
      call.epoch++;
      stopPreviewLoop();
      stopStreamWatcher();
      cancelPendingVoiceRequests();
      stopPlayback();
      abortDshGeneration();

      call.chunks = carryChunks;
      call.preBuffer = [];
      call.wasBargedIn = true;
      call.speechDetected = true;
      call.speechStartAt = now - Math.min(2000, Math.round((carryChunks.length * 2048 / call.sampleRate) * 1000));
      call.lastVoiceAt = now;
      call.lastHoldCheckAt = 0;
      setCallState("speech", "已打断 · 听你说", text);
      startPreviewLoop();
    } catch (err) {
      if (myEpoch === call.epoch && call.active) {
        duckPlayback(false);
        call.bargeCapturing = false;
        call.bargeChunks = [];
        call.bargeFrames = 0;
      }
    } finally {
      if (call.bargeAbort === ac) call.bargeAbort = null;
      call.bargeVerifyInFlight = false;
    }
  }

  // Smart Pause Evaluator: decides between wait (mid-sentence pause), send, pause_mic, exit_voice, exit_chat
  async function evaluateSpeechPause(forceSend = false) {
    if (!call.active || (call.phase !== "speech" && call.phase !== "holding")) return;
    if (call.turnCheckInFlight) return;

    const myEpoch = call.epoch;
    const now = performance.now();
    const pauseMs = forceSend ? 3500 : Math.max(0, now - call.lastVoiceAt);
    const snapshot = call.chunks.slice();
    if (!snapshot.length) {
      if (forceSend) void startListeningTurn();
      return;
    }

    call.turnCheckInFlight = true;
    call.lastHoldCheckAt = now;
    if (forceSend) {
      stopPreviewLoop();
      call.micPaused = true;
      setCallState("transcribing", "识别中", call.captionText || "");
    }

    const ac = new AbortController();
    call.turnCheckAbort = ac;

    try {
      const wavBlob = encodeWav16k(snapshot, call.sampleRate);
      const asrData = await callAsrApi(wavBlob, ac.signal, true);
      if (myEpoch !== call.epoch || !call.active) return;

      const text = (asrData.text || "").trim();
      if (!text || asrData.has_speech === false) {
        if (forceSend || pauseMs >= 1400) {
          call.chunks = [];
          call.speechDetected = false;
          void startListeningTurn();
        }
        return;
      }

      // If user started speaking again while we were checking (and not forceSend), abort sending & keep recording!
      if (!forceSend && call.lastVoiceAt > now + 40) {
        setCaptionLive(text);
        if (call.phase !== "speech") setCallState("speech", "正在听你说", text);
        return;
      }

      setCaptionLive(text);
      const tc = await callTurnCheckApi("listening", text, pauseMs, ac.signal);
      if (myEpoch !== call.epoch || !call.active) return;

      const decision = tc?.decision || "send";

      if (decision === "exit_chat") {
        stopCallMode(true);
        return;
      }
      if (decision === "exit_voice") {
        stopCallMode(false);
        return;
      }
      if (decision === "pause_mic") {
        pauseCallMic("已暂停录音 · 点击「继续」说话");
        return;
      }

      // Incomplete mid-thought pause -> hold mic open smoothly until user continues or 3.1s ceiling!
      if (!forceSend && decision === "wait" && pauseMs < 3100) {
        if (call.phase !== "holding") {
          setCallState("holding", "继续说…", text);
        }
        return;
      }

      // If user resumed speaking right before we decided to send, keep recording!
      if (!forceSend && call.lastVoiceAt > now + 40) {
        setCallState("speech", "正在听你说", text);
        return;
      }

      // Confirmed complete utterance -> submit cleanly to dsh!
      await dispatchRecognizedText(text, myEpoch);
    } catch (err) {
      if (myEpoch !== call.epoch || !call.active || err?.name === "AbortError") return;
      if (forceSend) {
        setCallState("error", "识别失败", err?.message || "");
      }
    } finally {
      if (call.turnCheckAbort === ac) call.turnCheckAbort = null;
      call.turnCheckInFlight = false;
    }
  }

  async function dispatchRecognizedText(text, myEpoch) {
    if (myEpoch !== call.epoch || !call.active) return;
    stopPreviewLoop();
    call.micPaused = true;
    call.chunks = [];
    call.preBuffer = [];
    call.bargeChunks = [];
    call.bargeFrames = 0;
    call.bargeCapturing = false;
    call.wasBargedIn = false;
    call.speechDetected = false;

    const cleanOnly = text.replace(/[\s，。！？,.!?、~～]+/g, "");
    const isNoiseFiller = cleanOnly.length <= 2 && /^[嗯哼啊呃哦唔哈呵哎唉呀嘛呢吧啦]+$/.test(cleanOnly);
    if (!cleanOnly || isNoiseFiller) {
      void startListeningTurn();
      return;
    }

    ensurePlayCtx();
    recentSpokenText = "";
    call.suppressTurnTts = false;
    call.baselineTurns = getExistingAssistantTurns();
    call.streamingTurnId = null;
    call.spokenOffset = 0;
    call.firstChunkSent = false;
    call.replyCompleted = false;

    setCallState("thinking", "思考中", text);
    try {
      await submitPromptToDsh(text);
    } catch (err) {
      if (myEpoch !== call.epoch || !call.active) return;
      setCallState("error", "未发送成功", err?.message || "");
      return;
    }

    if (myEpoch !== call.epoch || !call.active) return;

    // Re-enable full-duplex Duck-and-Verify barge-in monitor while AI thinks & speaks
    if (prefs.bargeIn) {
      call.preBuffer = [];
      call.bargeFrames = 0;
      call.bargeCapturing = false;
      call.bargeChunks = [];
      call.micPaused = false;
    }

    if (call.pollTimer) clearInterval(call.pollTimer);
    call.pollTimer = setInterval(() => {
      if (myEpoch !== call.epoch || !call.active) {
        stopStreamWatcher();
        return;
      }
      pollLiveReplyAndStreamTts(myEpoch);
    }, 120);
  }

  async function ensurePersistentMic() {
    if (call.stream && call.stream.active && call.micCtx && call.processor) return;
    call.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const AC = window.AudioContext || window.webkitAudioContext;
    call.micCtx = new AC();
    call.sampleRate = call.micCtx.sampleRate;
    const source = call.micCtx.createMediaStreamSource(call.stream);
    const processor = call.micCtx.createScriptProcessor(2048, 1, 1);
    call.processor = processor;

    const FIRST_CHECK_SILENCE_MS = 850;
    const HOLD_CEILING_SILENCE_MS = 3100;
    const MAX_SPEECH_MS = 45000;

    processor.onaudioprocess = (ev) => {
      if (!call.active || call.micPaused) return;
      const myEpoch = call.epoch;
      const input = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);

      let sumSq = 0;
      for (let i = 0; i < copy.length; i++) sumSq += copy[i] * copy[i];
      const rms = Math.sqrt(sumSq / copy.length);

      const now = performance.now();

      // ---- Full-Duplex Duck-and-Verify Barge-In while AI is thinking or speaking ----
      if (call.phase === "speaking" || call.phase === "thinking") {
        if (!prefs.bargeIn) return;
        call.preBuffer.push(copy);
        if (call.preBuffer.length > 10) call.preBuffer.shift();

        const bargeThreshold = Math.max(0.028, call.noiseFloor * 3.4);
        if (!call.bargeCapturing) {
          if (rms > bargeThreshold) {
            call.bargeFrames += 1;
          } else {
            call.bargeFrames = Math.max(0, call.bargeFrames - 1);
          }
          // ~250ms sustained voice -> Stage 1 Soft Duck (do NOT kill AI yet!)
          if (call.bargeFrames >= 6 && !call.bargeVerifyInFlight) {
            call.bargeFrames = 0;
            call.bargeCapturing = true;
            call.bargeChunks = call.preBuffer.slice();
            call.preBuffer.length = 0;
            call.bargeStartAt = now;
            call.bargeLastVoiceAt = now;
            duckPlayback(true);
          }
        } else {
          call.bargeChunks.push(copy);
          if (rms > Math.max(0.014, call.noiseFloor * 1.8)) {
            call.bargeLastVoiceAt = now;
          }
          const bargeElapsed = now - call.bargeStartAt;
          const bargeSilent = now - call.bargeLastVoiceAt;
          // Trigger Stage 2 verification once we have ~720ms of audio OR user paused 350ms
          if (!call.bargeVerifyInFlight && (bargeElapsed >= 720 || (bargeSilent >= 350 && bargeElapsed >= 320))) {
            void verifyBargeIn(myEpoch);
          }
        }
        return;
      }

      if (call.phase !== "listening" && call.phase !== "speech" && call.phase !== "holding") return;
      updateLevelBars(rms);

      const startThreshold = Math.max(0.017, call.noiseFloor * 2.3);
      const keepThreshold = Math.max(0.011, call.noiseFloor * 1.55);

      if (!call.speechDetected) {
        call.preBuffer.push(copy);
        if (call.preBuffer.length > 8) call.preBuffer.shift();
        call.noiseFloor = call.noiseFloor * 0.94 + Math.min(rms, 0.038) * 0.06;
        if (rms > startThreshold) {
          call.speechDetected = true;
          call.wasBargedIn = false;
          call.speechStartAt = now;
          call.lastVoiceAt = now;
          call.lastHoldCheckAt = 0;
          call.chunks.push(...call.preBuffer);
          call.preBuffer.length = 0;
          setCallState("speech", "正在听你说", "");
          startPreviewLoop();
        }
      } else {
        call.chunks.push(copy);
        if (rms > keepThreshold) {
          call.lastVoiceAt = now;
          if (call.phase === "holding") {
            setCallState("speech", "正在听你说", call.captionText || "");
          }
        }
        const silentFor = now - call.lastVoiceAt;
        const totalFor = now - call.speechStartAt;

        if (totalFor >= MAX_SPEECH_MS) {
          void evaluateSpeechPause(true);
        } else if (call.phase === "holding" && silentFor >= HOLD_CEILING_SILENCE_MS) {
          void evaluateSpeechPause(true);
        } else if (
          call.phase === "speech" &&
          silentFor >= FIRST_CHECK_SILENCE_MS &&
          totalFor >= 450 &&
          !call.turnCheckInFlight &&
          now - call.lastHoldCheckAt >= 900
        ) {
          void evaluateSpeechPause(false);
        }
      }
    };

    source.connect(processor);
    processor.connect(call.micCtx.destination);
  }

  async function startListeningTurn() {
    if (!call.active) return;
    const myEpoch = ++call.epoch;
    stopPreviewLoop();
    stopStreamWatcher();
    cancelPendingVoiceRequests();
    stopPlayback();
    call.chunks = [];
    call.preBuffer = [];
    call.wasBargedIn = false;
    call.speechDetected = false;
    call.speechStartAt = 0;
    call.lastVoiceAt = 0;
    call.lastHoldCheckAt = 0;
    call.noiseFloor = 0.012;
    setCallState("listening", "聆听中", prefs.bargeIn ? "请说 · 支持停顿思考与智能插话" : "请直接说话");
    try {
      await ensurePersistentMic();
      if (myEpoch !== call.epoch || !call.active) { releaseMic(); return; }
      if (call.micCtx.state === "suspended") await call.micCtx.resume();
      call.micPaused = false;
    } catch (err) {
      if (myEpoch !== call.epoch || !call.active) return;
      setCallState("error", "麦克风不可用", err?.message || "请检查权限");
    }
  }

  function findNewReplyTurnId() {
    const steps = document.querySelectorAll('[data-chat-flow-kind="assistant-step"]:not([data-turn-process-member]):not([data-turn-process-hidden])');
    for (let i = steps.length - 1; i >= 0; i--) {
      const tid = steps[i].getAttribute("data-chat-turn");
      if (tid && !call.baselineTurns.has(tid)) return tid;
    }
    const tails = document.querySelectorAll("[data-turn-tail]");
    for (let i = tails.length - 1; i >= 0; i--) {
      const tid = tails[i].getAttribute("data-turn-tail");
      if (tid && !call.baselineTurns.has(tid)) return tid;
    }
    return null;
  }

  function isTurnCompleted(turnId) {
    const tail = document.querySelector(`[data-turn-tail="${CSS.escape(String(turnId))}"]`);
    return !!(tail && tail.querySelector('[data-clock="end"]'));
  }

  function pollLiveReplyAndStreamTts(myEpoch = call.epoch) {
    if (myEpoch !== call.epoch || !call.active || (call.phase !== "thinking" && call.phase !== "speaking")) return;

    if (!call.streamingTurnId) {
      const tid = findNewReplyTurnId();
      if (!tid) return;
      call.streamingTurnId = tid;
      call.spokenOffset = 0;
      call.firstChunkSent = false;
      call.replyCompleted = false;
    }

    const tid = call.streamingTurnId;
    const fullText = extractTurnAssistantText(tid);
    const done = isTurnCompleted(tid);

    if (call.suppressTurnTts) {
      if (done) {
        if (call.pollTimer) { clearInterval(call.pollTimer); call.pollTimer = null; }
        call.replyCompleted = true;
      }
      return;
    }

    if (!fullText && !done && call.phase === "thinking") {
      const thinkingEl = document.querySelector(`[data-chat-turn="${CSS.escape(String(tid))}"] [data-variant="think"][data-state="running"]`);
      if (thinkingEl && call.titleText !== "思考中") {
        setCallState("thinking", "思考中", "");
      }
    }

    if (fullText.length > call.spokenOffset) {
      const remaining = fullText.slice(call.spokenOffset);
      const regex = !call.firstChunkSent
        ? /([。！？；.!?\n]|(?<=.{16,})[，,、：:])/
        : /([。！？；.!?\n])/;

      let slice = remaining;
      let consumed = 0;
      let pendingPiece = "";
      while (true) {
        const m = regex.exec(slice);
        if (!m) break;
        const endPos = m.index + m[0].length;
        const seg = slice.slice(0, endPos).trim();
        consumed += endPos;
        slice = slice.slice(endPos);
        if (!seg) continue;

        if (!call.firstChunkSent) {
          if (seg.length >= 2) {
            call.firstChunkSent = true;
            enqueueSpeak(tid, seg);
            if (call.phase === "thinking") setCallState("speaking", "播报中", "");
          }
        } else {
          pendingPiece = pendingPiece ? `${pendingPiece} ${seg}` : seg;
          if (pendingPiece.length >= 28) {
            enqueueSpeak(tid, pendingPiece);
            pendingPiece = "";
          }
        }
      }
      if (pendingPiece) {
        const idx = remaining.lastIndexOf(pendingPiece);
        if (idx >= 0) consumed = idx;
      }
      if (consumed > 0) call.spokenOffset += consumed;
    }

    if (done && !call.replyCompleted) {
      call.replyCompleted = true;
      const tailPiece = fullText.slice(call.spokenOffset).trim();
      call.spokenOffset = fullText.length;
      if (tailPiece.length >= 1) {
        call.firstChunkSent = true;
        enqueueSpeak(tid, tailPiece);
      }

      if (call.pollTimer) { clearInterval(call.pollTimer); call.pollTimer = null; }

      const resumeNext = () => {
        if (myEpoch !== call.epoch || !call.active) return;
        if (call.phase === "speaking" || call.phase === "thinking") {
          void startListeningTurn();
        }
      };
      if (activeTurn !== tid && !queueRunning && sentenceQueue.length === 0 && scheduledSources.length === 0) {
        resumeNext();
      } else {
        onQueueDrain = resumeNext;
      }
    }
  }

  function interruptAndListen() {
    if (!call.active) return;
    call.epoch++;
    stopPreviewLoop();
    stopStreamWatcher();
    cancelPendingVoiceRequests();
    stopPlayback();
    abortDshGeneration();
    void startListeningTurn();
  }

  function startCallMode() {
    if (call.active) { stopCallMode(true); return; }
    closePopover();
    ensurePlayCtx();
    call.active = true;
    call.epoch++;
    updateCallTriggerAttrs();
    renderCallBar();
    void startListeningTurn();
  }

  function renderCallBar() {
    updateCallTriggerAttrs();
    if (!call.active) {
      if (call.barEl) { call.barEl.remove(); call.barEl = null; call.barsEl = null; }
      return;
    }

    const card = document.querySelector("[data-composer-card]");
    const parent = card?.parentElement;
    if (!card || !parent) return;

    if (!call.barEl || !call.barEl.isConnected || call.barEl.parentElement !== parent) {
      if (call.barEl) call.barEl.remove();
      const bar = document.createElement("div");
      bar.className = "dsh-lv-callbar";
      parent.insertBefore(bar, card);
      call.barEl = bar;
    }

    const bar = call.barEl;
    bar.innerHTML = "";

    // Left: organic visual
    const visual = document.createElement("div");
    visual.className = "dsh-lv-visual";
    if (call.phase === "listening" || call.phase === "speech" || call.phase === "holding" || call.phase === "speaking") {
      const bars = document.createElement("span");
      bars.className = "dsh-lv-bars";
      if (call.phase === "speaking") bars.setAttribute("data-mode", "speaking");
      for (let i = 0; i < 5; i++) bars.appendChild(document.createElement("span"));
      visual.appendChild(bars);
      call.barsEl = bars;
    } else {
      const orb = document.createElement("span");
      orb.className = "dsh-lv-orb";
      orb.setAttribute("data-phase", call.phase);
      visual.appendChild(orb);
      call.barsEl = null;
    }
    bar.appendChild(visual);

    // Center: calm 2-tier typography
    const copy = document.createElement("div");
    copy.className = "dsh-lv-copy";
    const title = document.createElement("span");
    title.className = "dsh-lv-title";
    title.textContent = call.titleText;
    copy.appendChild(title);
    const cap = document.createElement("span");
    cap.className = "dsh-lv-caption";
    cap.textContent = call.captionText || "";
    copy.appendChild(cap);
    call.captionEl = cap;
    bar.appendChild(copy);

    // Right: restrained Apple controls
    const controls = document.createElement("div");
    controls.className = "dsh-lv-controls";

    const vDisp = getVoiceDisplay(prefs.voice);
    const voiceBtn = document.createElement("button");
    voiceBtn.type = "button";
    voiceBtn.className = "dsh-lv-ghost-btn";
    voiceBtn.innerHTML = `<span>${vDisp.short}</span>${ICON_CHEVRON}`;
    voiceBtn.title = "切换音色与语速";
    voiceBtn.onclick = (e) => {
      e.stopPropagation();
      if (popoverEl) closePopover();
      else openPopover(voiceBtn);
    };
    controls.appendChild(voiceBtn);

    if (call.phase === "speech" || call.phase === "holding") {
      const sendBtn = document.createElement("button");
      sendBtn.type = "button";
      sendBtn.className = "dsh-lv-action-pill";
      sendBtn.textContent = "发送";
      sendBtn.onclick = () => void evaluateSpeechPause(true);
      controls.appendChild(sendBtn);

      const pauseBtn = document.createElement("button");
      pauseBtn.type = "button";
      pauseBtn.className = "dsh-lv-ghost-btn";
      pauseBtn.textContent = "暂停";
      pauseBtn.onclick = () => pauseCallMic("已暂停录音 · 点击「继续」说话");
      controls.appendChild(pauseBtn);
    } else if (call.phase === "listening") {
      const pauseBtn = document.createElement("button");
      pauseBtn.type = "button";
      pauseBtn.className = "dsh-lv-ghost-btn";
      pauseBtn.textContent = "暂停";
      pauseBtn.title = "暂停并关闭麦克风";
      pauseBtn.onclick = () => pauseCallMic("已暂停录音 · 点击「继续」说话");
      controls.appendChild(pauseBtn);
    } else if (call.phase === "paused") {
      const resumeBtn = document.createElement("button");
      resumeBtn.type = "button";
      resumeBtn.className = "dsh-lv-action-pill";
      resumeBtn.textContent = "继续";
      resumeBtn.onclick = () => {
        call.suppressTurnTts = false;
        void startListeningTurn();
      };
      controls.appendChild(resumeBtn);
    } else if (call.phase === "speaking" || call.phase === "thinking" || call.phase === "error") {
      const talkBtn = document.createElement("button");
      talkBtn.type = "button";
      talkBtn.className = "dsh-lv-action-pill";
      talkBtn.textContent = call.phase === "error" ? "重试" : "打断";
      talkBtn.onclick = interruptAndListen;
      controls.appendChild(talkBtn);

      if (call.phase !== "error") {
        const stopBtn = document.createElement("button");
        stopBtn.type = "button";
        stopBtn.className = "dsh-lv-ghost-btn";
        stopBtn.textContent = "停播";
        stopBtn.title = "停止当前回复并闭麦";
        stopBtn.onclick = () => stopReplyAndPause("已停止播报 · 点击「继续」说话");
        controls.appendChild(stopBtn);
      }
    }

    const endBtn = document.createElement("button");
    endBtn.type = "button";
    endBtn.className = "dsh-lv-end-btn";
    endBtn.title = "退出语音通话并停止当前播报";
    endBtn.innerHTML = ICON_CLOSE;
    endBtn.onclick = () => stopCallMode(true);
    controls.appendChild(endBtn);

    bar.appendChild(controls);
  }

  // ======================== Apple macOS-style Frosted Popover Menu ========================
  let popoverEl = null;
  function closePopover() {
    if (popoverEl) { popoverEl.remove(); popoverEl = null; }
  }

  function openPopover(anchorBtn) {
    closePopover();
    const pop = document.createElement("div");
    pop.className = "dsh-lv-popover";

    const header = document.createElement("div");
    header.className = "dsh-lv-pop-header";
    const lbl = document.createElement("span");
    lbl.className = "dsh-lv-pop-label";
    lbl.textContent = "音色 · Qwen3-TTS 1.7B";
    const testBtn = document.createElement("button");
    testBtn.type = "button";
    testBtn.className = "dsh-lv-ghost-btn";
    testBtn.style.height = "22px";
    testBtn.style.padding = "0 7px";
    testBtn.textContent = activeTurn ? "停止" : "试听";
    testBtn.onclick = (e) => {
      e.stopPropagation();
      if (activeTurn) stopPlayback();
      else speakFullMessage("__test__", "你好，现在听起来是不是舒服多了？");
      closePopover();
    };
    header.appendChild(lbl);
    header.appendChild(testBtn);
    pop.appendChild(header);

    const list = document.createElement("div");
    list.className = "dsh-lv-pop-list";
    for (const v of voices) {
      const disp = getVoiceDisplay(v.id);
      const item = document.createElement("button");
      item.type = "button";
      item.className = "dsh-lv-pop-item";
      const txt = document.createElement("span");
      txt.className = "dsh-lv-pop-item-text";
      txt.innerHTML = `<span class="dsh-lv-pop-item-name">${disp.short}</span>${disp.desc ? `<span class="dsh-lv-pop-item-desc">${disp.desc}</span>` : ""}`;
      item.appendChild(txt);
      if (v.id === prefs.voice) {
        const chk = document.createElement("span");
        chk.className = "dsh-lv-pop-check";
        chk.innerHTML = ICON_CHECK;
        item.appendChild(chk);
      }
      item.onclick = (e) => {
        e.stopPropagation();
        prefs.voice = v.id;
        savePrefs(prefs);
        closePopover();
        if (call.active) renderCallBar();
      };
      list.appendChild(item);
    }
    pop.appendChild(list);

    const sep = document.createElement("div");
    sep.className = "dsh-lv-pop-sep";
    pop.appendChild(sep);

    const spdHdr = document.createElement("div");
    spdHdr.className = "dsh-lv-pop-header";
    spdHdr.style.paddingTop = "2px";
    spdHdr.innerHTML = '<span class="dsh-lv-pop-label">语速</span>';
    pop.appendChild(spdHdr);

    const seg = document.createElement("div");
    seg.className = "dsh-lv-seg";
    for (const s of SPEEDS) {
      const sb = document.createElement("button");
      sb.type = "button";
      sb.textContent = `${s}×`;
      if (Math.abs(s - Number(prefs.speed)) < 0.03) sb.setAttribute("data-selected", "1");
      sb.onclick = (e) => {
        e.stopPropagation();
        prefs.speed = s;
        savePrefs(prefs);
        seg.querySelectorAll("button").forEach((b) => b.removeAttribute("data-selected"));
        sb.setAttribute("data-selected", "1");
      };
      seg.appendChild(sb);
    }
    pop.appendChild(seg);

    const sep2 = document.createElement("div");
    sep2.className = "dsh-lv-pop-sep";
    pop.appendChild(sep2);

    const bargeRow = document.createElement("div");
    bargeRow.className = "dsh-lv-toggle-row";
    const bargeTxt = document.createElement("span");
    bargeTxt.className = "dsh-lv-pop-item-text";
    bargeTxt.innerHTML = '<span class="dsh-lv-pop-item-name" style="font-size:12px;">边读边听 · 说话自动打断</span><span class="dsh-lv-pop-item-desc">插话立即停止当前生成并切上下文</span>';
    const sw = document.createElement("span");
    sw.className = "dsh-lv-switch";
    if (prefs.bargeIn) sw.setAttribute("data-on", "1");
    bargeRow.onclick = (e) => {
      e.stopPropagation();
      prefs.bargeIn = !prefs.bargeIn;
      savePrefs(prefs);
      if (prefs.bargeIn) sw.setAttribute("data-on", "1");
      else sw.removeAttribute("data-on");
      if (call.active && (call.phase === "speaking" || call.phase === "thinking")) {
        call.micPaused = !prefs.bargeIn;
      }
    };
    bargeRow.appendChild(bargeTxt);
    bargeRow.appendChild(sw);
    pop.appendChild(bargeRow);

    document.body.appendChild(pop);
    const rect = anchorBtn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - popRect.width - 12, rect.right - popRect.width));
    const top = Math.max(12, rect.top - popRect.height - 10);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    popoverEl = pop;
  }

  document.addEventListener("pointerdown", (e) => {
    if (popoverEl && !popoverEl.contains(e.target) && !e.target.closest(".dsh-lv-call-trigger") && !e.target.closest(".dsh-lv-ghost-btn")) {
      closePopover();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (popoverEl) closePopover();
      else if (call.active) stopCallMode(true);
    }
  });

  // ======================== DOM Mounting ========================
  function mountComposerCallButton() {
    const card = document.querySelector("[data-composer-card]");
    if (!card || card.querySelector(".dsh-lv-call-trigger")) return;

    const buttons = Array.from(card.querySelectorAll("button"));
    if (buttons.length < 2) return;
    const sendBtn = buttons.at(-1);
    const trailing = sendBtn?.parentElement;
    if (!trailing) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dsh-lv-call-trigger";
    btn.setAttribute("aria-label", "语音通话模式");
    btn.title = "语音通话 · 右键切换音色";
    btn.innerHTML = ICON_CALL;
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.shiftKey) { openPopover(btn); return; }
      startCallMode();
    });
    btn.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openPopover(btn);
    });

    trailing.insertBefore(btn, sendBtn);
    updateCallTriggerAttrs();
  }

  function scanTurns() {
    mountComposerCallButton();
    if (call.active && (!call.barEl || !call.barEl.isConnected)) {
      renderCallBar();
    }

    const tails = document.querySelectorAll("[data-turn-tail]");
    for (const tail of tails) {
      const turnId = tail.getAttribute("data-turn-tail");
      if (!turnId) continue;
      const actionRow = tail.querySelector('[data-clock="end"]');
      if (actionRow && !actionRow.querySelector(".dsh-lv-msg-btn")) {
        const firstBtn = actionRow.querySelector("button");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = firstBtn ? `${firstBtn.className} dsh-lv-msg-btn` : "dsh-lv-msg-btn";
        btn.setAttribute("data-turn", turnId);
        btn.setAttribute("data-lv-state", "idle");
        btn.setAttribute("aria-label", "朗读回复");
        btn.title = "朗读此条回复";
        btn.innerHTML = ICON_SPEAK;
        btn.addEventListener("mousedown", (e) => e.preventDefault());
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (activeTurn !== null && String(activeTurn) === String(turnId)) {
            if (call.active && String(call.streamingTurnId) === String(turnId)) {
              call.suppressTurnTts = true;
            }
            stopPlayback();
            return;
          }
          const txt = extractTurnAssistantText(turnId);
          if (txt) speakFullMessage(turnId, txt);
        });
        if (firstBtn && firstBtn.parentElement === actionRow) {
          firstBtn.insertAdjacentElement("afterend", btn);
        } else {
          actionRow.prepend(btn);
        }
      }
    }

    if (call.active && (call.phase === "thinking" || call.phase === "speaking")) {
      pollLiveReplyAndStreamTts();
    }
    updateMessageButtons();
  }

  fetch(`${getApiBase()}/voices`, { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && Array.isArray(data.voices) && data.voices.length > 0) {
        voices = data.voices;
        if (!voices.some((v) => v.id === prefs.voice)) {
          prefs.voice = data.default || voices[0].id;
        }
        if (call.active) renderCallBar();
      }
    })
    .catch(() => {});

  setTimeout(scanTurns, 400);
  let rafPending = false;
  const observer = new MutationObserver((mutations) => {
    // Ignore mutations originating exclusively inside our own injected voice UI
    let relevant = false;
    for (const m of mutations) {
      const target = m.target instanceof Element ? m.target : m.target?.parentElement;
      if (!target || !target.closest(".dsh-lv-callbar, .dsh-lv-popover, .dsh-lv-msg-btn")) {
        relevant = true;
        break;
      }
    }
    if (!relevant || rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      scanTurns();
    });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
})();
