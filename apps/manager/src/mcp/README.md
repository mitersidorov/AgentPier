# MCP interface

MCP is AgentPier's control interface for an external Codex orchestrator. Through the Manager's local `POST /mcp` endpoint, the orchestrator can inspect projects and profiles, save task decisions, dispatch agents, wait for results, read history, request backups, and inspect token usage. The dashboard uses separate read-only HTTP routes; it does not proxy MCP calls.

## How a call works

1. The official `@nestjs/mcp` module exposes the Streamable HTTP `/mcp` route. Its SDK handles initialization, tool discovery, JSON-RPC envelopes, protocol versions, and HTTP transport.
2. `McpToolsProvider` registers the existing catalog with the SDK. It returns domain results as JSON text content and reports domain failures as MCP tool errors.
3. The SDK checks each call against the advertised JSON Schema. `McpToolArgumentsService` then applies domain DTO validation with `class-validator`, including confirmation and record-shape rules.
4. `McpToolService` maps the validated tool name to its owning domain service. For example, `list_projects` reaches `ProjectService`, `wait_for_agent_events` reaches task orchestration, and `get_token_usage` reaches `TokenUsageService`. Business rules and persistence stay in those domains.

`catalog/mcp-tool-catalog.ts` defines the advertised tool names, descriptions, annotations, and input schemas returned by `tools/list`. The SDK now enforces those schemas before the DTO check, so both must accept the same supported arguments. Keep them in sync when changing a tool.

## Boundaries and operation

The endpoint uses `@nestjs/mcp` on NestJS 12 and the official MCP TypeScript SDK. Legacy 2025 clients receive Streamable HTTP SSE responses. Calls with malformed JSON-RPC arguments can now receive an SDK protocol error before a tool handler runs. The endpoint remains local and unauthenticated, as before; external access still needs an explicitly configured route.

Task approval requires explicit user confirmation. Calling a tool does not itself authorize Git publication, accept an agent result, or cause AgentPier to choose the next assignment. Compact tools such as `get_task_summary` and `search_tasks` avoid returning full histories by default; detailed records are available when requested. A hosted MCP client needs a separately configured route to the local Manager; AgentPier does not create a tunnel.

## File map

| File | Responsibility |
| --- | --- |
| `mcp.module.ts` | Configures the official NestJS MCP module and imports the owning domain modules. |
| `services/mcp-tools.provider.ts` | Registers all catalog tools with the SDK and converts domain results to MCP content. |
| `catalog/mcp-tool-catalog.ts` | Advertises the available tools and their input schemas. |
| `services/mcp-tool-arguments.service.ts` | Validates arguments using domain DTOs. |
| `services/mcp-tool.service.ts` | Dispatches each tool to the responsible domain service. |
| `dto/` | Defines the empty-argument DTO for tools without inputs. |
| `tests/` | Checks protocol behavior, validation, selected tool behavior, and routing for every advertised tool. |
| `tests/contract/mcp-client.contract.spec.ts` | Holds client-owned JSON-RPC examples and expected results for all advertised tools. It imports no MCP catalog, DTO, controller, or service. |
| `tests/contract/sdk-mcp-harness.ts` | Connects the contract suite to the SDK handler in memory with stubbed domain services. |

Run the contract suite with `npm test -- --runInBand apps/manager/src/mcp/tests/contract/mcp-client.contract.spec.ts`. It checks the JSON-RPC envelope, the advertised catalog, accepted argument shapes, validation failures, and client-visible result content without opening a socket or accessing MySQL, Codex, or backup storage. The domain results are fixtures, so these tests do not prove live execution of each tool. Runtime changes also require local MCP and App Server checks.

For exact tool parameters and examples, see [MCP contracts](../../../../docs/mcp.md). Manager normally serves this endpoint at `http://localhost:3100/mcp`.
