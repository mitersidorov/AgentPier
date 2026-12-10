# MCP interface

The Manager exposes AgentPier to an external orchestrator through a local Streamable HTTP MCP endpoint at `/mcp`. This is the control interface for projects, applications, agent profiles, task decisions, assignments, messages, history, backups, and token statistics.

## Current behavior

- `initialize`, `tools/list`, and `tools/call` are handled by the same NestJS services and MySQL records used by the dashboard. Tool arguments are validated at the boundary.
- Compact profile, task summary, search, event-waiting, and token-usage tools avoid loading full logs into the orchestrator's context. Detailed task, session, and result reads remain available when needed.
- Mutating tools persist requested decisions or configuration. Task approval requires user confirmation; an AgentPier tool call does not itself grant Git publication or acceptance of agent work.
- The static dashboard calls separate read-only HTTP endpoints. It does not proxy MCP or expose write controls.

MCP is served directly by Manager, normally at `http://localhost:3100/mcp`. A hosted client needs a separately configured supported tunnel; AgentPier does not create one. For tool names, parameters, and examples, see [MCP contracts](../../../../docs/mcp.md).

Implementation: `McpController` only adapts HTTP requests and responses. `McpProtocolService` handles JSON-RPC envelopes, `McpToolArgumentsService` validates tool arguments, `McpToolService` dispatches calls to the owning domain services, and `catalog/mcp-tool-catalog.ts` defines the advertised tools and schemas. Tool names and response contracts remain independent of this internal layout.
