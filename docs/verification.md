# Verification / 发布前验证

Use a disposable profile, Node 24.9+ and the exact DSH version:

```bash
npm run check
npm test
export DSH_HOME="$(mktemp -d)"
export NEOT_WORKSPACE_ROOT="$DSH_HOME/workspace"
mkdir -p "$NEOT_WORKSPACE_ROOT"
./scripts/install-local.sh
npx @deepseek-ai/dsh@0.2.2-rc.5 web --host 127.0.0.1 --no-open --port 0
```

Verify the printed login URL opens a real Neot UI. Check that an unauthenticated API call is rejected, the authenticated `/api/dossiers` returns activities and `/api/dossiers/control/machines` includes the local host. Inspect `web --dump-config` for Neot's tool plugin rows across all three presets and preserved native tools. Reinstall to ensure existing patch and AGENTS.md remain unchanged.

A full release test also needs a disposable model endpoint and test prompts for primary session resume, interim reply, child dispatch/result, ephemeral lifecycle and persistent linked workspace. Optional integrations need separate tests with a synthetic memory store and mock/compatible speech endpoints. Never use personal production data in a public demo or test profile.

The browser-only preview is not proof of live backend behavior. Docker requires a separate image build and startup check; source syntax checks alone do not certify container deployment.

## Current spot-check / 本次验证

On macOS with Node 24.24.0 and DSH 0.2.2-rc.5, a separate fresh profile booted the actual Neot Web UI with branding and the live progress UI injected. Unauthenticated dossier requests returned 401, authenticated overview and machine-list requests returned 200. The optional voice plugin mounted without running speech services. Reinstall preserved the existing patch. A disposable worker registered, polled and returned results for synthetic file create/write/read; shell was rejected when disabled. Unit tests verified workspace escape/symlink rejection and endpoint restrictions. Model-driven task routing, external EverOS, speech inference, Docker image startup and the native desktop app have not been end-to-end verified in this check.
