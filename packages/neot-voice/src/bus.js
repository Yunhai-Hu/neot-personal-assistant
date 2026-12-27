import { EventEmitter } from "node:events";

// Shared in-process bus connecting Agent tool `voice_control` -> SSE `/api/local-voice/events`
const KEY = Symbol.for("dsh.localVoice.bus");
if (!globalThis[KEY]) {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(50);
  globalThis[KEY] = emitter;
}

export const voiceBus = globalThis[KEY];

export function emitVoiceCommand(cmd) {
  const payload = {
    ...cmd,
    ts: Date.now(),
  };
  voiceBus.emit("command", payload);
  return payload;
}
