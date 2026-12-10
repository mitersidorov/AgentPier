# Dashboard read model

Manager provides read-only HTTP data to the separate AgentPier frontend. The dashboard helps a user inspect project configuration, agent availability, tasks, service health, backups, and token consumption without becoming an orchestration client.

## Current behavior

- `/dashboard/status` reports the AgentPier version, database and App Server connectivity, MCP endpoint information, and backup-storage status.
- `/dashboard/records` and `/dashboard/records/:id` expose stored records for display; `/dashboard/agents` exposes profile summaries.
- `/dashboard/token-usage` returns filtered usage aggregates. The frontend combines these into totals, a time chart, and distributions by agent and project.
- No dashboard HTTP write endpoint changes projects, tasks, agents, or application ports. Use MCP for those operations.

An available dashboard does not prove that App Server control works; inspect the status details or use MCP `manager_status`. See the [frontend guide](../../../../apps/frontend/README.md) for the user interface and [MCP guide](../mcp/README.md) for control operations.

## Data path and file map

The frontend requests status and records through `/dashboard/*`. `DashboardController` reads Manager records and profile definitions for display. Its status route gathers database, App Server, and backup-storage checks; the token route delegates aggregation to `TokenUsageService`. These HTTP responses are separate from the MCP control route, even when both read the same stored records.

| File | Responsibility |
| --- | --- |
| `dashboard.module.ts` | Connects the read routes to Manager, profiles, backups, Codex, and token usage. |
| `controllers/dashboard.controller.ts` | Serves status, record lists/details, agent profiles, and token aggregates. |
| `dto/` | Validates record-list and record-detail requests. |
| `../manager/services/manager.service.ts` | Supplies stored records and database connectivity. |
| `../token-usage/services/token-usage.service.ts` | Supplies filtered consumption aggregates. |
| `../../../../apps/frontend/` | Renders the human-facing dashboard. |

The dashboard has no write endpoint. A displayed record may reflect the last saved state when Codex App Server is unreachable; use the status response and [session recovery](../sessions/README.md) to interpret it. See [MCP](../mcp/README.md) for control operations and [frontend guide](../../../../apps/frontend/README.md) for the screen layout.
