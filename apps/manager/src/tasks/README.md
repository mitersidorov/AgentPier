# Tasks and work history

A task preserves the user's request and the orchestrator's decisions. It can contain optional read-only analysis, a draft and approved plan, assignments, outcomes, and a final status. This history lets an orchestrator resume work without asking agents to rediscover everything.

## Current behavior

- `analyze_task` records the request; the orchestrator chooses whether to dispatch analysis and which application and profile to use. AgentPier does not decompose the request automatically.
- `save_plan` stores a draft. `approve_plan` requires explicit user confirmation and a target branch for every executable step. `execute_task` records the orchestrator's decision to begin; it does not distribute work by itself.
- The orchestrator dispatches selected plan steps, supplies relevant dependency context, judges agent reports, records assignment outcomes, and separately records the parent task status. A completed Codex turn is not proof of a successful task.
- `search_tasks` finds project task history by text, status, and application, returning compact results. `get_task_summary` supports quick recovery; detailed task, messages, results, and project changes remain available on request.
- Cancellation retains history and attempts to interrupt active turns. A blocked or interrupted task can be inspected and continued by orchestrator decision.

There is no workflow engine, mandatory review/QA pipeline, automatic retry, token budget, or AgentPier-managed task queue. See [orchestration](../orchestration/README.md) for assignment runtime and [sessions](../sessions/README.md) for continuation.

Implementation: `TaskService` is the domain entry point; `TaskOrchestratorService` performs assignment operations; `ManagerService` persists task records and search.
