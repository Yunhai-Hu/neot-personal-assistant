# Architecture / 功能与数据流

Neot extends the deployed DSH 0.2.2-rc.5 Web runtime using Cordis, rather than maintaining a fork. The static demo includes `client-focus.js` and a mock API; it is a visual demonstration, not a backend.

## Capability map / 功能矩阵

| Feature | Component | What is included |
|---|---|---|
| Continuous conversation | neot-assistant; DSH session controller | primary session selection/resume; live progress status and expandable interim assistant text; hide redundant welcome view; quote/copy/reaction; process toggle |
| Work and activity | store, tools, control-plane, UI | dossiers and milestones; needs_attention/running/active/completed/ready_to_clean; managed or linked workspace, bound machine and isolated session; relay completion back to primary |
| Scheduling | DSH schedule, Neot store/UI | upstream creates tasks; Neot reads schedule state and displays it in the drawer |
| Memory | EverOS DSH plugin + memory view; organizer | Profiles, Episodes, status, keyword search; local topic/preference indexing and optional LLM organizer; capture/recall is upstream |
| Files and references | store, UI | scoped dossier/workspace file list and preview; # references for sessions/files/dossiers |
| Personalization | companion config + UI | assistant name, color, persona, memory preferences, light/dark |
| Multi-machine | control-plane + tools | host registry, heartbeat, polling/result queue, capability routing, workspace/session binding, result relay; external worker must connect separately |
| Voice | neot-voice | browser call UI, ASR/TTS proxy, voice command tool; external speech engines required |

The reference deployment also has custom model endpoints, a native desktop client and desktop-specific worker with OS actions. Those are deployment integrations, not part of the public Web UI release. No production configuration, credentials, personal memories, or private working directories are required or included.

## Task lifecycle / 工作任务生命周期

1. The main session receives a request. Short conversation stays in the main thread.
2. The agent checks existing dossiers, creates or resumes a dossier for a substantive job, and updates its status/summary.
3. `dossier_dispatch` can pick an online node from its capabilities, bind a workspace and child session, and continue a related dossier rather than create a duplicate.
4. The primary view shows interim replies and live work status. A completion handler relays the final excerpt and updates the dossier.
5. Persistent projects keep their context; ephemeral dossiers can be marked ready_to_clean and garbage-collected. A managed temporary dossier can be deleted. An existing linked project directory is not managed as a disposable workspace. Review deletion requests carefully before invoking the destroy tool.

Tools: `dossier_create`, `dossier_list`, `dossier_update`, `dossier_destroy`, `dossier_dispatch`, `machines_list`, `machine_exec`, `companion_customize`. Optional `voice_control`.

## Multi-machine / 多机控制面

A host is registered automatically. The control plane uses authenticated DSH HTTP routes under `/api/dossiers/control`:

- GET `/machines`: online nodes, capabilities and bound work.
- POST `/machines/register`: identity, capabilities and workspace root.
- GET `/machines/<id>/poll?waitMs=20000`: outbound long poll, returns queued commands.
- POST `/machines/<id>/result`: result with the commandId.
- POST `/dispatch`: route a task to a dossier/sub-session.
- POST `/exec`: direct node operation.

These endpoints require DSH admission. They are powerful: authorized host actions can run shell commands and read/write files under the process permissions. Do not expose them anonymously or grant access to untrusted clients. The model/tool layer is not an OS sandbox.

External workers can run the included standalone authenticated client. It supports confined file operations by default, with shell explicitly opt-in. The reference native client handles macOS-specific capabilities separately; that native application is not included. Public Web deployment does not install or control a user's desktop just because they sign in. See [setup](setup.md) for configuration.

## State and persistence

`DSH_HOME/profiles/web`: runtime profile; user configuration and plugin links.
`DSH_HOME/dossiers`: Neot dossier index, companion configuration, machine registry, organizer and topic map.
`DSH_HOME/sessions` / `storages`: DSH-managed sessions, schedule and workspace records.
`NEOT_WORKSPACE_ROOT/dossiers`: managed work directories.
EverOS data lives in the separately configured memory service.

Back up these directories privately; never package them with Neot's source. Live data, native host permissions, model credentials and remote service addresses belong in the deployment, not in a public README.
