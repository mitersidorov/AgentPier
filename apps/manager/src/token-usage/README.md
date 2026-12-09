# Token usage

Token Usage shows locally observed Codex consumption so a user can compare orchestration, AgentPier-managed work, and other local Codex sessions. It is informational, not a budget or subscription-limit monitor.

## Current behavior

- A background collector reads configured local Codex JSONL journals, including active files. Compose mounts the normal sessions directory read-only; extra archive directories can be mounted and configured separately.
- The collector saves per-file offsets and per-session cumulative counters, then stores only positive increments as time samples. This supports live sessions, resumption, and re-scans without summing the same cumulative event twice. Collection errors are logged without stopping agent work.
- Managed sessions are linked to their AgentPier project, application, and profile when those records are available. A Desktop session is called an orchestrator only when its journal shows AgentPier MCP use. Uncertain project or application ownership remains unassigned rather than being estimated.
- The dashboard and MCP return filtered totals and trends by category, project, agent, application, and time. The dashboard uses applications only as a filter and hides the project distribution when one project is selected.

The total is the consumption visible in accessible local journals, not guaranteed total OpenAI subscription usage. Missing journals or metadata limit attribution. There are no token budgets, automatic stops, cost estimates, or model changes based on usage.

Implementation: `TokenCollectorService` reads journal formats; `TokenUsageService` aggregates MySQL samples; the frontend renders the dashboard. See [dashboard](../dashboard/README.md).
