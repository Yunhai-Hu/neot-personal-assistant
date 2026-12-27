import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Portable resolver for host DeepSeek Harness (`@deepseek-ai/dsh-*`) modules.
 * Works across npm/pnpm installs, `npx @deepseek-ai/dsh`, global installs, and Docker.
 */
export async function importDshModule(specifier) {
  // 1. Standard ESM resolution (when installed alongside @deepseek-ai/dsh)
  try {
    return await import(specifier);
  } catch {}

  // 2. Try createRequire from candidate package roots
  const candidates = [
    import.meta.url,
    process.env.DSH_PACKAGE_ROOT
      ? join(process.env.DSH_PACKAGE_ROOT, "package.json")
      : null,
    process.argv[1]
      ? join(dirname(resolve(process.argv[1])), "..", "package.json")
      : null,
    "/usr/local/lib/node_modules/@deepseek-ai/dsh/package.json",
    "/opt/homebrew/lib/node_modules/@deepseek-ai/dsh/package.json",
  ].filter(Boolean);

  for (const base of candidates) {
    try {
      if (typeof base === "string" && !base.startsWith("file:") && !existsSync(base)) {
        continue;
      }
      const req = createRequire(base);
      const entry = req.resolve(specifier);
      return await import(pathToFileURL(entry).href);
    } catch {}
  }

  throw new Error(
    `Unable to resolve "${specifier}". Ensure DeepSeek Harness (@deepseek-ai/dsh) is installed or set DSH_PACKAGE_ROOT.`,
  );
}
