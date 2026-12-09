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

Implementation: `TaskOrchestratorService`, `ManagedAgentSessionService`, `CodexSessionCoordinatorService`, and the Codex App Server WebSocket integration under `integrations/codex/`.
