# Agent orchestration

AgentPier connects an external Codex orchestrator to local Codex App Server agents. The orchestrator plans, selects profiles and applications, resolves blockers, and accepts results. AgentPier performs technical dispatch, event capture, recovery, and record keeping; it does not decide which task should run next.

## Current behavior

- For optional investigation, the orchestrator selects an application and profile. Manager starts a fresh read-only thread with the selected profile, skills, and confirmed project context.
- For implementation, Manager checks the persisted approved plan and exact selected branch, creates an assignment record, and starts a fresh managed thread. The agent performs only the approved step; the orchestrator records its own assessment afterward.
- `wait_for_agent_events` can wait on a project, task, or selected sessions for completed, interrupted, errored, or question events. It returns a timeout without claiming success. Existing status tools are a fallback.
- A follow-up turn in an existing session remains visible to event waiting even when the earlier assignment already has an orchestrator outcome. An explicit `after` cursor can recover a terminal session event from that point in time.
- Session and turn state is persisted. After a Manager restart, detached turns are checked against App Server and recoverable work remains visible. A turn that ended while Manager was offline can be reconciled without redoing the assignment.
- Follow-up messages can continue a task-owned session. The orchestrator can request additional work or a fresh independent reviewer session when needed.

AgentPier does not provide automatic decomposition, assignment scheduling, required review/QA, acceptance, or task retries. It does not impose an artificial parallelism limit. See [task history](../tasks/README.md), [sessions](../sessions/README.md), and [agent profiles](../agents/README.md).

## Assignment path and file map

For read-only analysis, the orchestrator chooses a profile and registered application, then Manager checks ownership and path before starting a new thread. For execution, Manager checks the approved plan, chosen step, working directory, and exact target branch, creates an assignment record, then starts a separate thread with the profile's model, instructions, selected skills, and confirmed project context. Manager records the resulting thread and turn IDs. App Server events update that record; the orchestrator later assesses the work and records its decision.

The event waiter subscribes to significant changes and checks saved state again after subscribing, avoiding a gap at the start of a wait. It can return a question or finished turn, or a timeout. Recovery reads the actual App Server turn when available and preserves unknown state when it cannot confirm completion. Neither path silently retries development.

| File | Responsibility |
| --- | --- |
| `orchestration.module.ts` | Connects profiles, records, sessions, and Codex integration. |
| `services/task-orchestrator.service.ts` | Coordinates analysis/assignment dispatch, follow-ups, cancellation, results, and explicit outcomes. |
| `services/managed-agent-session.service.ts` | Builds agent context, checks the selected branch, and starts managed turns in the validated directory. |
| `services/codex-session-coordinator.service.ts` | Persists sessions, messages, and normalized App Server lifecycle events. |
| `services/agent-event.service.ts` | Waits on meaningful persisted changes and reconciles detached sessions after restart. |
| `types/orchestration-step.type.ts` | Defines the approved step data used for dispatch. |
| `../integrations/codex/services/codex-app-server.service.ts` | Provides the host WebSocket operations used by these services. |

See [tasks](../tasks/README.md) for approval and outcome semantics, [sessions](../sessions/README.md) for saved state, and [Codex integration](../integrations/codex/README.md) for the external runtime.
