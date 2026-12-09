# Agent profiles

AgentPier offers reusable agent profiles rather than a different agent for every project. The current roles are Backend Developer (`backend-nestjs`), Frontend Developer (`frontend-angular`), Code Reviewer (`code-reviewer`), and QA Engineer (`qa-engineer`). The orchestrator chooses whether a role is needed for a task; review and QA are not automatic stages.

## Current behavior

- Profile instructions live in `agents/<role>/AGENTS.md`; skills live beside them in `agents/<role>/skills/<skill>/SKILL.md`. Manager reads them from disk for a new session and records a content hash as the instruction version.
- A persisted default model and reasoning effort belong to the profile. The orchestrator is instructed not to change them without a user request. Dispatch does not accept arbitrary model overrides; the selected model and effort are resolved against the live Codex catalog at launch.
- The profile lists available skills and declares its default subset. An assignment can select a specific subset, including an explicit empty list. Adding an optional skill does not require loading it into every session.
- A new independent review can start in a fresh Codex thread without inheriting the implementer's chat. Follow-up work may continue the reviewer's own session where appropriate.

Profiles do not own project-specific architecture. Confirmed [project context](../memory/README.md) and the selected [application](../applications/README.md) supply that information. See [orchestration](../orchestration/README.md) for session creation.

Implementation: `AgentProfileService`, profile seeding in `AgentsModule`, and the profile directories at the repository root.
