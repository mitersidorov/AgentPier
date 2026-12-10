# Codex App Server integration

Codex App Server runs on the Mac outside AgentPier's Docker containers. Manager connects to it over a configured WebSocket URL to start, inspect, continue, and interrupt managed Codex threads. AgentPier passes absolute Mac paths to App Server; it does not mount project checkouts into Manager. This connection supplies the actual agent runtime, while AgentPier stores task and session metadata in MySQL.

## A managed turn

`TaskOrchestratorService` validates the selected application or repository path. `ManagedAgentSessionService` then resolves the selected profile and calls `CodexAppServerService.startThread` with the chosen work directory, profile instructions, project context, sandbox mode, and model. It starts a turn in that new thread and saves the returned IDs. App Server notifications flow back through the WebSocket and are consumed by session coordination and event waiting. For a follow-up, Manager sends a message to the existing task-owned thread and saves the new turn ID. After a Manager restart, the integration can read a saved turn or the latest turn to help reconcile status.

The service also lists available models, checks App Server readiness and WebSocket connectivity, resolves host paths, and runs selected host commands for work-directory and Git evidence. Release-related host commands are constrained by the approved operation scope and actual host permissions. A connection failure does not make an unknown turn successful; saved state remains available for recovery.

| File | Responsibility |
| --- | --- |
| `codex.module.ts` | Provides the App Server client to profiles, orchestration, and Manager policy. |
| `services/codex-app-server.service.ts` | Owns WebSocket requests and notifications, thread/turn operations, model listing, host path checks, and approved host commands. |
| `types/rpc-message.type.ts` | Describes the JSON-RPC messages exchanged with App Server. |
| `../orchestration/services/managed-agent-session.service.ts` | Builds the managed agent context and starts threads and turns. |
| `../orchestration/services/codex-session-coordinator.service.ts` | Persists events and session lifecycle changes. |
| `../orchestration/services/agent-event.service.ts` | Uses actual turn reads for recovery and signals meaningful changes to MCP waits. |

This is the integration with **Codex App Server**, distinct from AgentPier's own [MCP interface](../../mcp/README.md). See [orchestration](../../orchestration/README.md) for task dispatch and [sessions](../../sessions/README.md) for saved state.
