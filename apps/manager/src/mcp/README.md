# MCP interface

MCP is AgentPier's control interface for an external Codex orchestrator. Through the Manager's local `POST /mcp` endpoint, the orchestrator can inspect projects and profiles, save task decisions, dispatch agents, wait for results, read history, request backups, and inspect token usage. The dashboard uses separate read-only HTTP routes; it does not proxy MCP calls.

## How a call works

1. `McpController` receives the HTTP request and sends the response produced by `McpProtocolService`. It contains no project or agent rules.
2. `McpProtocolService` handles the JSON-RPC envelope: `initialize`, `notifications/initialized`, `tools/list`, and `tools/call`. A tool result is serialized as MCP text content; a tool failure is returned as `isError` content. Unknown JSON-RPC methods receive a method-not-found error.
3. `McpToolArgumentsService` transforms tool arguments into the corresponding domain DTO and validates them with `class-validator`, including rejection of unknown fields.
4. `McpToolService` maps the validated tool name to its owning domain service. For example, `list_projects` reaches `ProjectService`, `wait_for_agent_events` reaches task orchestration, and `get_token_usage` reaches `TokenUsageService`. Business rules and persistence stay in those domains.

`catalog/mcp-tool-catalog.ts` defines the advertised tool names, descriptions, annotations, and input schemas returned by `tools/list`. The catalog describes the public interface; it does not execute the tools. The DTOs provide the server-side argument checks. Keep both in sync when changing a tool.

## Boundaries and operation

The implementation currently handles the JSON-RPC methods above over HTTP POST in NestJS. It does **not** use the TypeScript MCP SDK or its transport implementation. The dashboard labels the endpoint “Streamable HTTP”, but the code and tests should not be taken as proof of every optional transport behavior or broader MCP protocol feature. A future SDK migration would need compatibility checks against existing clients and tool responses.

Task approval requires explicit user confirmation. Calling a tool does not itself authorize Git publication, accept an agent result, or cause AgentPier to choose the next assignment. Compact tools such as `get_task_summary` and `search_tasks` avoid returning full histories by default; detailed records are available when requested. A hosted MCP client needs a separately configured route to the local Manager; AgentPier does not create a tunnel.

## File map

| File | Responsibility |
| --- | --- |
| `mcp.module.ts` | Registers the controller and services and imports their owning NestJS modules. |
| `controllers/mcp.controller.ts` | Adapts `POST /mcp` to the protocol service and writes the HTTP response. |
| `services/mcp-protocol.service.ts` | Implements the supported JSON-RPC request and response envelopes. |
| `catalog/mcp-tool-catalog.ts` | Advertises the available tools and their input schemas. |
| `services/mcp-tool-arguments.service.ts` | Validates arguments using domain DTOs. |
| `services/mcp-tool.service.ts` | Dispatches each tool to the responsible domain service. |
| `dto/` | Defines the MCP request shape and the empty-argument DTO. |
| `tests/` | Checks protocol behavior, validation, selected tool behavior, and routing for every advertised tool. |
| `tests/contract/mcp-client.contract.spec.ts` | Holds client-owned JSON-RPC examples and expected results for all advertised tools. It imports no MCP catalog, DTO, controller, or service. |
| `tests/contract/current-mcp-harness.ts` | Connects the contract suite to the current Nest implementation with stubbed domain services. Replace this adapter when changing the MCP implementation. |

Run the contract suite with `npm test -- --runInBand apps/manager/src/mcp/tests/contract/mcp-client.contract.spec.ts`. It checks the JSON-RPC envelope, the advertised catalog, accepted argument shapes, validation failures, and client-visible result content without opening a socket or accessing MySQL, Codex, or backup storage. The domain results are fixtures, so these tests do not prove live execution of each tool. After an SDK migration, retain the contract cases and replace only the adapter; then run the separate local MCP and App Server checks required for runtime changes.

For exact tool parameters and examples, see [MCP contracts](../../../../docs/mcp.md). Manager normally serves this endpoint at `http://localhost:3100/mcp`.
