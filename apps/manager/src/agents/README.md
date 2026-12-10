# Agent profiles

AgentPier offers reusable agent profiles rather than a different agent for every project. The current roles are Backend Developer (`backend-nestjs`), Frontend Developer (`frontend-angular`), Code Reviewer (`code-reviewer`), and QA Engineer (`qa-engineer`). The orchestrator chooses whether a role is needed for a task; review and QA are not automatic stages.

## Current behavior

- Profile instructions live in `agents/<role>/AGENTS.md`; skills live beside them in `agents/<role>/skills/<skill>/SKILL.md`. Manager reads them from disk for a new session and records a content hash as the instruction version.
- A persisted default model and reasoning effort belong to the profile. The orchestrator is instructed not to change them without a user request. Dispatch does not accept arbitrary model overrides; the selected model and effort are resolved against the live Codex catalog at launch.
- The profile lists available skills and declares its default subset. An assignment can select a specific subset, including an explicit empty list. Adding an optional skill does not require loading it into every session.
- A new independent review can start in a fresh Codex thread without inheriting the implementer's chat. Follow-up work may continue the reviewer's own session where appropriate.

Profiles do not own project-specific architecture. Confirmed [project context](../memory/README.md) and the selected [application](../applications/README.md) supply that information. See [orchestration](../orchestration/README.md) for session creation.

## How a profile reaches a session

`AgentProfileService` discovers role directories under the repository's `agents/` root, loads each `AGENTS.md` and available skill file, and hashes their contents as a version. `AgentsModule` seeds the profile records at startup while keeping an existing model choice. When an assignment starts, the selected profile and optional skill subset are loaded, the persisted model and effort are checked against the live Codex model catalog, and the resulting instructions are sent to a fresh App Server thread. The selected project's confirmed context is supplied separately.

| File | Responsibility |
| --- | --- |
| `agents.module.ts` | Registers profile loading and startup seeding. |
| `services/agent-profile.service.ts` | Discovers profiles, loads instructions/skills, computes versions, and validates runtime model/effort. |
| `services/skill-selection.ts` | Selects requested skills and rejects names outside the profile. |
| `../../../../agents/<role>/AGENTS.md` | Holds each universal role's base instructions. |
| `../../../../agents/<role>/skills/<skill>/SKILL.md` | Holds optional reusable guidance for that role. |
| `../orchestration/services/managed-agent-session.service.ts` | Combines the chosen profile with task and project context when starting a thread. |

`update_agent_profile` can change a persisted default through MCP; the orchestrator's instructions permit that only on the user's explicit request. A regular assignment cannot override the profile model in its dispatch arguments. If a model or effort is unavailable, launch fails rather than silently choosing a different one. See [sessions](../sessions/README.md) for the resulting thread record.
