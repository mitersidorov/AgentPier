# Tasks and work history

A task preserves the user's request and the orchestrator's decisions. It can contain optional read-only analysis, a draft and approved plan, assignments, outcomes, and a final status. This history lets an orchestrator resume work without asking agents to rediscover everything.

## Current behavior

- `analyze_task` records the request; the orchestrator chooses whether to dispatch analysis and which application and profile to use. AgentPier does not decompose the request automatically.
- `save_plan` stores a draft. `approve_plan` requires explicit user confirmation and a target branch for every executable step. `execute_task` records the orchestrator's decision to begin; it does not distribute work by itself.
- The orchestrator dispatches selected plan steps, supplies relevant dependency context, judges agent reports, records assignment outcomes, and separately records the parent task status. A completed Codex turn is not proof of a successful task.
- `search_tasks` finds project task history by text, status, and application, returning compact results. `get_task_summary` supports quick recovery; detailed task, messages, results, and project changes remain available on request.
- Cancellation retains history and attempts to interrupt active turns. A blocked or interrupted task can be inspected and continued by orchestrator decision.

There is no workflow engine, mandatory review/QA pipeline, automatic retry, token budget, or AgentPier-managed task queue. See [orchestration](../orchestration/README.md) for assignment runtime and [sessions](../sessions/README.md) for continuation.

## From request to outcome

The orchestrator records a request with `analyze_task`, optionally asks a profile to investigate, then saves a draft plan. Approval stores a user-confirmed plan whose executable steps name exact target branches. `execute_task` records intent; `dispatch_orchestration_assignment` starts one selected step and records an assignment. After reading agent evidence, the orchestrator records an assignment outcome and the overall task status separately. Those writes are explicit decisions, not conclusions inferred by Manager from a completed turn.

For recovery, `get_task_summary` returns compact task, assignment, and session state. `read_orchestration_task`, `get_task_results`, and `get_agent_messages` expose progressively more detail. `search_tasks` queries project task records by text, status, and application, including saved assignment text. It returns short matches; it does not reconstruct a new plan.

| File | Responsibility |
| --- | --- |
| `tasks.module.ts` | Makes task operations available to MCP. |
| `services/task.service.ts` | Presents the task API and builds compact summaries from orchestrator state. |
| `dto/` | Validates task, plan, dispatch, decision, status, message, and search inputs. |
| `../manager/services/manager.service.ts` | Stores task records, plans, decisions, and searchable history. |
| `../orchestration/services/task-orchestrator.service.ts` | Dispatches chosen work and records agent or orchestrator outcomes. |
| `../orchestration/services/agent-event.service.ts` | Supports event-based waiting for task-owned sessions. |

An assignment may be `awaiting_outcome` after its worker turn ends: the orchestrator still needs to judge it. Cancellation retains records and attempts to interrupt active work. See [orchestration](../orchestration/README.md), [sessions](../sessions/README.md), and [MCP tool contracts](../../../../docs/mcp.md).
