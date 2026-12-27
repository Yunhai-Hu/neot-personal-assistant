import { importDshModule } from "./dsh-resolve.js";
import { emitVoiceCommand } from "./bus.js";

async function loadDefineTool() {
  const mod = await importDshModule("@deepseek-ai/dsh-tools");
  return mod.defineTool;
}

const VALID_VOICES = [
  "qwen:vivian",
  "qwen:serena",
  "qwen:uncle_fu",
  "qwen:ryan",
  "qwen:dylan",
  "qwen:eric",
  "qwen:aiden",
  "qwen:ono_anna",
  "qwen:sohee",
];

export const name = "local-voice-tools";
export const inject = ["tools"];

export async function apply(ctx) {
  const defineTool = await loadDefineTool();

  ctx.tools.register(defineTool({
    name: "voice_control",
    description:
      "Control the user's live voice call mode and TTS playback in the browser. Call this whenever the user expresses an intent to end/hang up the voice call, stop/mute the microphone, stop reading aloud, change TTS voice/accent, or adjust speaking speed. " +
      "Available voices: qwen:vivian (natural female), qwen:serena (gentle female), qwen:uncle_fu (deep calm male), qwen:ryan (bilingual male), qwen:dylan (Beijing dialect male), qwen:eric (Sichuan dialect male), qwen:aiden (English male), qwen:ono_anna (Japanese), qwen:sohee (Korean).",
    parameters: {
      action: {
        type: "string",
        required: true,
        enum: ["hangup", "pause_mic", "resume_mic", "stop_speaking", "set_voice", "set_speed"],
        description:
          "hangup: end call mode and release microphone completely; pause_mic: mute/release microphone while staying in call UI; resume_mic: resume listening; stop_speaking: stop current TTS playback and suppress reading this reply; set_voice: switch TTS speaker; set_speed: set playback speed (0.9, 1.0, 1.15, 1.3).",
      },
      voice: {
        type: "string",
        enum: VALID_VOICES,
        description: "Target voice id when action='set_voice'.",
      },
      speed: {
        type: "number",
        description: "Target playback speed (0.8 to 1.5) when action='set_speed'.",
      },
      silent: {
        type: "boolean",
        description: "If true, suppress TTS reading for the current assistant turn (recommended for hangup/stop_speaking/pause_mic).",
      },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          ok: { type: "boolean", required: true },
          action: { type: "string", required: true },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: `Voice control executed: ${value.action}` +
          (value.voice ? ` (voice=${value.voice})` : "") +
          (value.speed ? ` (speed=${value.speed})` : ""),
      }],
    },
    execute: async (args) => {
      const cmd = {
        action: args.action,
        voice: args.voice || undefined,
        speed: typeof args.speed === "number" ? Math.max(0.8, Math.min(1.5, args.speed)) : undefined,
        silent: args.silent ?? (args.action === "hangup" || args.action === "stop_speaking" || args.action === "pause_mic"),
      };
      emitVoiceCommand(cmd);
      return { ok: true, ...cmd };
    },
    presentCall: (args) => {
      const labels = {
        hangup: "结束语音通话",
        pause_mic: "暂停麦克风",
        resume_mic: "恢复聆听",
        stop_speaking: "停止语音播报",
        set_voice: `切换音色: ${args.voice || ""}`,
        set_speed: `调整语速: ${args.speed || ""}×`,
      };
      return {
        card: "generic",
        title: labels[args.action] || `语音控制: ${args.action}`,
        kind: "other",
        rawInput: args,
      };
    },
  }));
}
