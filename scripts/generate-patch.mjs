// Accept output of the pinned DSH CLI's --dump-default-config on stdin.
// DSH's 0.2.2 patch engine replaces config as a whole; copy complete preset
// blocks with the original YAML tags instead of replacing their tool arrays.
// This deliberately fails closed if the documented layout changes.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
for (const a of args) if (!["--with-voice", "--with-memory"].includes(a)) throw new Error(`Unknown flag: ${a}`);
const raw = readFileSync(0, "utf8").replace(/\r\n/g, "\n");
const base = readFileSync(join(root, "templates/cordis.patch.example.yml"), "utf8").trimEnd();
const blocks = [];
for (const mode of ["standard", "ptc", "cordis"]) {
  const start = new RegExp(`^- id: preset-${mode}\\s*$`, "m").exec(raw);
  if (!start) throw new Error(`Missing DSH preset: ${mode}`);
  const rest = raw.slice(start.index);
  const end = rest.slice(start[0].length).search(/\n- (?:id|insert):/);
  const block = (end === -1 ? rest : rest.slice(0, start[0].length + end)).trimEnd();
  if (!/^    plugins:\s*$/m.test(block) || !block.includes("@deepseek-ai/dsh-agent-preset") ||
      !block.includes("@deepseek-ai/dsh-tool-fs") || /^      - id: tool-neot-/m.test(block)) {
    throw new Error(`Unexpected preset layout: ${mode}`);
  }
  blocks.push(block + "\n      - id: tool-neot-assistant\n        name: neot-assistant/tools" +
    (args.has("--with-voice") ? "\n      - id: tool-neot-voice\n        name: neot-voice/tools" : ""));
}
const options = ["memory", "voice"].filter(x => args.has(`--with-${x}`)).map(x =>
  readFileSync(join(root, `templates/${x}.example.yml`), "utf8").trimEnd());
process.stdout.write([base, ...blocks, ...options].join("\n\n") + "\n");
