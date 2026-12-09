# Dashboard read model

Manager provides read-only HTTP data to the separate AgentPier frontend. The dashboard helps a user inspect project configuration, agent availability, tasks, service health, backups, and token consumption without becoming an orchestration client.

## Current behavior

- `/dashboard/status` reports the AgentPier version, database and App Server connectivity, MCP endpoint information, and backup-storage status.
- `/dashboard/records` and `/dashboard/records/:id` expose stored records for display; `/dashboard/agents` exposes profile summaries.
- `/dashboard/token-usage` returns filtered usage aggregates. The frontend combines these into totals, a time chart, and distributions by agent and project.
- No dashboard HTTP write endpoint changes projects, tasks, agents, or application ports. Use MCP for those operations.

An available dashboard does not prove that App Server control works; inspect the status details or use MCP `manager_status`. See the [frontend guide](../../../../apps/frontend/README.md) for the user interface and [MCP guide](../mcp/README.md) for control operations.

Implementation: `DashboardController` delegates status and usage queries to the owning services.
