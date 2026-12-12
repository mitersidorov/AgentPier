# Managed sessions and messages

A managed session connects a task or assignment to a Codex App Server thread and turn. AgentPier stores the profile, selected application, effective model, instruction versions, status, significant messages, and reported result so work can be inspected after an interruption.

## Current behavior

- Each new analysis or assignment starts in a fresh thread; AgentPier does not take over an existing personal Codex session. Analysis is read-only; approved implementation runs under the task's selected branch and scope.
- Pending questions, messages sent to agents, and final agent messages are recorded. Partial text deltas and raw App Server notifications are processed without being copied into MySQL. The orchestrator can answer a pending question or send a follow-up message to a task-owned session.
- On Manager restart, saved active sessions are detached and reconciled with App Server turns. Confirmed running turns can be reattached; terminal turns are recorded. A session with an unknown actual state is not treated as successfully completed.
- The dashboard counts only attached running sessions as active work. Session status and recent messages remain available even when a turn cannot be reconnected.

Technical turn completion and the orchestrator's acceptance of a task are distinct. See [tasks](../tasks/README.md) and [orchestration](../orchestration/README.md).

## Lifecycle and file map

An analysis or assignment creates a new Codex thread and a Manager session record linking the thread to its task, profile, and selected application. Codex notifications update turn status, questions, and final results through `CodexSessionCoordinatorService`. `get_agent_messages` returns saved significant messages without streaming deltas. A follow-up message starts another turn in the same task-owned thread and updates the saved turn ID; it does not create a new assignment unless the orchestrator asks for one.

After a Manager restart, saved active sessions are marked detached. `AgentEventService` asks App Server for the saved or latest turn and records a confirmed running, terminal, or unknown state. `wait_for_agent_events` reads persisted session state, so a completion immediately before subscription can still be found. A timeout reports no observed event; it does not prove that the agent is still running.

| File | Responsibility |
| --- | --- |
| `sessions.module.ts` | Exposes task-session reads to other domains. |
| `services/session.service.ts` | Fetches task-scoped sessions and saved agent messages. |
| `../orchestration/services/codex-session-coordinator.service.ts` | Persists lifecycle changes and normalizes App Server events. |
| `../orchestration/services/agent-event.service.ts` | Reconciles detached turns and supplies event waits. |
| `../orchestration/services/task-orchestrator.service.ts` | Sends follow-ups, answers questions, and handles cancellation. |
| `../integrations/codex/services/codex-app-server.service.ts` | Reads and controls actual Codex threads and turns over WebSocket. |

Manager can report its last saved status when App Server is unavailable, but it cannot assert an unknown turn completed successfully. See [tasks](../tasks/README.md) for task acceptance and [Codex integration](../integrations/codex/README.md) for the external connection.
