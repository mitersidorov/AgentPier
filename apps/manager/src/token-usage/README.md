# Token usage

Token Usage shows locally observed Codex consumption so a user can compare orchestration, AgentPier-managed work, and other local Codex sessions. It is informational, not a budget or subscription-limit monitor.

## Current behavior

- A background collector reads configured local Codex JSONL journals, including active files. Compose mounts the normal sessions directory read-only; extra archive directories can be mounted and configured separately.
- The collector saves per-file offsets and per-session cumulative counters, then stores only positive increments as time samples. This supports live sessions, resumption, and re-scans without summing the same cumulative event twice. Collection errors are logged without stopping agent work.
- Managed sessions are linked to their AgentPier project, application, and profile when those records are available. A Desktop session is called an orchestrator only when its journal shows AgentPier MCP use. Uncertain project or application ownership remains unassigned rather than being estimated.
- The dashboard and MCP return filtered totals and trends by category, project, agent, application, and time. The dashboard uses applications only as a filter and hides the project distribution when one project is selected.

The total is the consumption visible in accessible local journals, not guaranteed total OpenAI subscription usage. Missing journals or metadata limit attribution. There are no token budgets, automatic stops, cost estimates, or model changes based on usage.

## From journal to chart

`TokenCollectorService` scans configured journal roots and continues from persisted file offsets. It tolerates partially written JSONL lines and records session metadata and positive usage deltas in MySQL. Session IDs prevent the same Codex session from being counted twice when files are rescanned or moved. Managed-agent attribution comes from saved AgentPier sessions; orchestrator attribution requires evidence of AgentPier MCP use in the local journal. Unknown ownership stays unassigned.

`TokenUsageService.summary` queries samples within a requested period and combines the same filters for totals, categories, project/agent breakdowns, and hourly/daily/weekly/monthly buckets. `/dashboard/token-usage` and MCP `get_token_usage` call this service. The frontend chooses which aggregates to display; the API can also return model and session details that the Token Usage screen does not show.

| File | Responsibility |
| --- | --- |
| `token-usage.module.ts` | Registers collection and aggregate services. |
| `services/token-collector.service.ts` | Reads Codex journals incrementally and persists metadata, offsets, and token deltas. |
| `services/token-usage.service.ts` | Applies filters and returns aggregate totals, trends, and breakdowns. |
| `dto/token-usage-query.dto.ts` | Validates period and attribution filters. |
| `entities/` | Stores per-session metadata, per-file offsets, and token samples. |
| `../dashboard/controllers/dashboard.controller.ts` | Exposes read-only aggregates to the frontend. |
| `../mcp/services/mcp-tool.service.ts` | Exposes the same aggregate service to an orchestrator. |

Collection is best effort and independent of agent dispatch. A missing journal means missing observable usage, not zero subscription usage. See [dashboard](../dashboard/README.md) and [Codex integration](../integrations/codex/README.md).
