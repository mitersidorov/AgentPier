# Projects

Projects are the top-level workspaces in AgentPier. A project groups local applications, repositories, instructions, task history, and agent sessions so an orchestrator can work on several independent products without mixing their context.

## Current behavior

- Register a project with an absolute path to its existing local root. AgentPier checks the host path through Codex App Server; it does not create or clone the checkout.
- Update its name, description, or other accepted project metadata through MCP. The project path is the boundary for subsequent application and repository paths.
- Read project context: applications, repositories, and only confirmed instruction and memory records are returned for agent use. [Context rules](../memory/README.md) explain confirmation.
- Delete a project through MCP. AgentPier first tries to confirm termination of its active Codex turns; an unverifiable active turn blocks deletion. After that, it deletes the project's records in a database transaction. Local files and Git repositories are not deleted.

Projects do not schedule tasks or impose a per-project concurrency limit. See [applications](../applications/README.md) for paths and ports, and [tasks](../tasks/README.md) for work history.

Implementation: `ProjectService` delegates persistence and deletion checks to `ManagerService`. MCP tools are listed in [MCP documentation](../mcp/README.md).
