# AgentPier dashboard

The dashboard is the read-only web view for AgentPier. It is a static HTML, CSS, and JavaScript application served by Nginx; Manager remains the source of project, task, profile, and usage data.

## What you can see

- Service health, project and application details, configured local ports, agent profiles and active work, and stored task information.
- Token Usage: shared period, project, agent, and application filters; total observed tokens; a category-stacked time chart; and agent/project distributions. Selecting one project hides the project distribution. Orchestration, managed agents, and other Codex sessions use consistent colors.
- The current application version in the footer. The frontend image generates the version file from the root `package.json` at build time.

The dashboard does not start agents, edit ports, approve plans, or proxy MCP requests. Use the [MCP interface](../manager/src/mcp/README.md) for those actions. Usage is based on available local journals and may be incomplete; see [Token Usage](../manager/src/token-usage/README.md).

Implementation: `public/index.html` contains the view and `public/dashboard-relations.js` holds display relationships. Nginx serves static assets and proxies read-only `/dashboard/*` requests to Manager.
