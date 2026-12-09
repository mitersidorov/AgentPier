# Managed sessions and messages

A managed session connects a task or assignment to a Codex App Server thread and turn. AgentPier stores the profile, selected application, effective model, instruction versions, status, messages, events, and reported result so work can be inspected after an interruption.

## Current behavior

- Each new analysis or assignment starts in a fresh thread; AgentPier does not take over an existing personal Codex session. Analysis is read-only; approved implementation runs under the task's selected branch and scope.
- Agent messages and user-input questions are recorded. The orchestrator can answer a pending question or send a follow-up message to a task-owned session.
- On Manager restart, saved active sessions are detached and reconciled with App Server turns. Confirmed running turns can be reattached; terminal turns are recorded. A session with an unknown actual state is not treated as successfully completed.
- The dashboard counts only attached running sessions as active work. Session status and recent messages remain available even when a turn cannot be reconnected.

Technical turn completion and the orchestrator's acceptance of a task are distinct. See [tasks](../tasks/README.md) and [orchestration](../orchestration/README.md).

Implementation: `SessionService` reads task sessions/messages; `CodexSessionCoordinatorService` normalizes events and persists lifecycle changes; `TaskOrchestratorService` handles recovery and follow-up actions.
