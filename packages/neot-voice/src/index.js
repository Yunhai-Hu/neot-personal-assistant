import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { voiceBus } from "./bus.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_TTS_SCRIPT = readFileSync(join(__dirname, "client-tts.js"), "utf8");

export const name = "local-voice";

const DEFAULT_LANGUAGES = ["auto", "zh", "en", "yue", "ja", "ko"];
const MAX_TTS_BODY_BYTES = 64 * 1024;
const MAX_ASR_BODY_BYTES = 12 * 1024 * 1024;

function readRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

export function apply(ctx, config = {}) {
  const asrUrl = (config.asrUrl || "http://127.0.0.1:8120").replace(/\/+$/, "");
  const ttsUrl = (config.ttsUrl || "http://127.0.0.1:8121").replace(/\/+$/, "");
  const providerId = config.providerId || "local-asr";
  const providerName = config.providerName || "Local ASR";
  const enableTts = config.enableTts !== false;

  // 1. Register local ASR provider into dsh native ctx.speechToText
  ctx.inject(["speechToText"], (sttCtx) => {
    sttCtx.effect(() => {
      const unregister = sttCtx.speechToText.register({
        info: {
          id: providerId,
          name: providerName,
          location: "host-local",
          languages: DEFAULT_LANGUAGES,
        },
        transcribe: async (input, signal) => {
          const lang = input.language || "auto";
          const url = `${asrUrl}/v1/audio/transcriptions?language=${encodeURIComponent(lang)}`;
          const t0 = performance.now();
          const resp = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "audio/wav" },
            body: input.audio,
            signal,
          });
          if (!resp.ok) {
            const errText = await resp.text().catch(() => "");
            throw new Error(`Local ASR failed (HTTP ${resp.status}): ${errText.slice(0, 200)}`);
          }
          const data = await resp.json();
          const elapsed = (performance.now() - t0) / 1000;
          console.log(`[dsh-local-voice] transcribe bytes=${input.audio?.byteLength||0} lang=${lang} sec=${data.audio_seconds||0} text=${JSON.stringify((data.text||"").slice(0,80))}`);
          return {
            text: typeof data.text === "string" ? data.text : "",
            audioSeconds: Number(data.audio_seconds) || 0,
            inferenceSeconds: Number(data.inference_seconds) || elapsed,
          };
        },
      });
      return async () => {
        await unregister();
      };
    }, "local-voice: register dolphin speech provider");
  });

  // 2. Register authenticated ASR/TTS proxy endpoints & native browser UI injection
  if (enableTts) {
    ctx.inject(["webServer", "connection"], (webCtx) => {
      webCtx.effect(() => webCtx.webServer.register({
        kind: "prefix",
        path: "/api/local-voice",
        handler: async (req, res) => {
          const admission = webCtx.connection.admit(req);
          if ("rejection" in admission) {
            res.writeHead(admission.rejection);
            res.end(admission.rejection === 401 ? "unauthorized" : "forbidden");
            return;
          }

          const urlObj = new URL(req.url || "/", "http://127.0.0.1");
          const subpath = urlObj.pathname.replace(/^\/api\/local-voice\/?/, "");

          try {
            if (req.method === "GET" && subpath === "events") {
              res.writeHead(200, {
                "Content-Type": "text/event-stream; charset=utf-8",
                "Cache-Control": "no-cache, no-store, no-transform",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
              });
              if (typeof res.flushHeaders === "function") res.flushHeaders();
              res.write(`data: ${JSON.stringify({ type: "connected", ts: Date.now() })}\n\n`);
              const onCmd = (payload) => {
                if (!res.writableEnded) {
                  res.write(`data: ${JSON.stringify({ type: "command", ...payload })}\n\n`);
                }
              };
              const hb = setInterval(() => {
                if (!res.writableEnded) res.write(`: ping\n\n`);
              }, 20000);
              voiceBus.on("command", onCmd);
              req.on("close", () => {
                clearInterval(hb);
                voiceBus.off("command", onCmd);
              });
              return;
            }

            if (req.method === "GET" && subpath === "health") {
              const [asrRes, ttsRes] = await Promise.all([
                fetch(`${asrUrl}/health`).then((r) => r.json()).catch((e) => ({ status: "error", error: String(e) })),
                fetch(`${ttsUrl}/health`).then((r) => r.json()).catch((e) => ({ status: "error", error: String(e) })),
              ]);
              sendJson(res, 200, { asr: asrRes, tts: ttsRes });
              return;
            }

            if (req.method === "GET" && subpath === "voices") {
              const upstream = await fetch(`${ttsUrl}/v1/audio/voices`);
              const body = await upstream.text();
              res.writeHead(upstream.status, {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
              });
              res.end(body);
              return;
            }

            if (req.method === "POST" && subpath === "asr") {
              const wavBuf = await readRequestBody(req, MAX_ASR_BODY_BYTES);
              const lang = urlObj.searchParams.get("language") || "auto";
              const reqSpeech = urlObj.searchParams.get("require_speech") || "0";
              const ac = new AbortController();
              req.on("close", () => { if (!res.writableEnded) ac.abort(); });
              const upstream = await fetch(
                `${asrUrl}/v1/audio/transcriptions?language=${encodeURIComponent(lang)}&require_speech=${encodeURIComponent(reqSpeech)}`,
                {
                  method: "POST",
                  headers: { "Content-Type": "audio/wav" },
                  body: wavBuf,
                  signal: ac.signal,
                }
              );
              const body = await upstream.text();
              res.writeHead(upstream.status, {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
              });
              res.end(body);
              return;
            }

            if (req.method === "POST" && subpath === "turn-check") {
              const bodyBuf = await readRequestBody(req, MAX_TTS_BODY_BYTES);
              const ac = new AbortController();
              req.on("close", () => { if (!res.writableEnded) ac.abort(); });
              const upstream = await fetch(`${asrUrl}/v1/voice/turn-check`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: bodyBuf,
                signal: ac.signal,
              });
              const body = await upstream.text();
              res.writeHead(upstream.status, {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
              });
              res.end(body);
              return;
            }

            if (req.method === "POST" && subpath === "tts-stream") {
              const bodyBuf = await readRequestBody(req, MAX_TTS_BODY_BYTES);
              const ac = new AbortController();
              req.on("close", () => { if (!res.writableEnded) ac.abort(); });
              const upstream = await fetch(`${ttsUrl}/v1/audio/speech/stream`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: bodyBuf,
                signal: ac.signal,
              });
              const headers = {
                "Content-Type": upstream.headers.get("content-type") || "application/octet-stream",
                "Cache-Control": "no-cache, no-store, no-transform",
                "X-Accel-Buffering": "no",
              };
              for (const h of ["x-audio-sample-rate", "x-audio-channels", "x-audio-format", "x-tts-engine", "x-tts-voice"]) {
                const v = upstream.headers.get(h);
                if (v) headers[h] = v;
              }
              res.writeHead(upstream.status, headers);
              if (typeof res.flushHeaders === "function") res.flushHeaders();
              if (upstream.body) {
                const nodeStream = Readable.fromWeb(upstream.body);
                nodeStream.on("error", () => { if (!res.writableEnded) res.end(); });
                nodeStream.pipe(res);
              } else {
                res.end();
              }
              return;
            }

            if (req.method === "POST" && subpath === "tts") {
              const bodyBuf = await readRequestBody(req, MAX_TTS_BODY_BYTES);
              const ac = new AbortController();
              req.on("close", () => { if (!res.writableEnded) ac.abort(); });
              const upstream = await fetch(`${ttsUrl}/v1/audio/speech`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: bodyBuf,
                signal: ac.signal,
              });
              const audioBuf = Buffer.from(await upstream.arrayBuffer());
              const headers = {
                "Content-Type": upstream.headers.get("content-type") || "audio/wav",
                "Cache-Control": "no-store",
              };
              for (const h of ["x-tts-engine", "x-tts-voice", "x-tts-audio-seconds", "x-tts-inference-seconds"]) {
                const v = upstream.headers.get(h);
                if (v) headers[h] = v;
              }
              res.writeHead(upstream.status, headers);
              res.end(audioBuf);
              return;
            }

            sendJson(res, 404, { error: "not_found" });
          } catch (err) {
            if (!res.headersSent) {
              sendJson(res, 502, { error: String(err?.message || err) });
            }
          }
        },
      }), "local-voice: /api/local-voice route");

      webCtx.on("webserver/index-inject", (table) => {
        table.push({
          kind: "script",
          placement: "body",
          text: CLIENT_TTS_SCRIPT,
        });
      });
    });
  }
}
