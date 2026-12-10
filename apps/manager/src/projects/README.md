# Projects

Projects are the top-level workspaces in AgentPier. A project groups local applications, repositories, instructions, task history, and agent sessions so an orchestrator can work on several independent products without mixing their context.

## Current behavior

- Register a project with an absolute path to its existing local root. AgentPier checks the host path through Codex App Server; it does not create or clone the checkout.
- Update its name, description, or other accepted project metadata through MCP. The project path is the boundary for subsequent application and repository paths.
- Read project context: applications, repositories, and only confirmed instruction and memory records are returned for agent use. [Context rules](../memory/README.md) explain confirmation.
- Delete a project through MCP. AgentPier first tries to confirm termination of its active Codex turns; an unverifiable active turn blocks deletion. After that, it deletes the project's records in a database transaction. Local files and Git repositories are not deleted.

Projects do not schedule tasks or impose a per-project concurrency limit. See [applications](../applications/README.md) for paths and ports, and [tasks](../tasks/README.md) for work history.

## Request path and file map

The MCP `register_project` call is validated against `RegisterProjectDto`, routed to `ProjectService.register`, and saved through `ManagerService`. `ManagerRecordPolicyService` checks that the root is an absolute host path. Updating a project follows the same record path. `get_project_context` reads the project plus its owned applications, repositories, and confirmed context; it does not turn drafts into instructions.

| File | Responsibility |
| --- | --- |
| `projects.module.ts` | Provides project operations to MCP and other domains. |
| `services/project.service.ts` | Lists, registers, updates, and requests deletion of project records. |
| `dto/` | Defines the accepted registration, update, deletion, and context-query inputs. |
| `../manager/services/manager.service.ts` | Stores and reads project-owned records and assembles confirmed context. |
| `../manager/services/manager-record-policy.service.ts` | Validates record data and host paths before persistence. |
| `../manager/services/manager-project-deletion.service.ts` | Stops verifiable active turns, then deletes project-owned records transactionally. |

Deleting a project changes AgentPier's records, not the project directory on the Mac. A failed turn-termination check leaves the records in place so the orchestrator can inspect them. See [MCP](../mcp/README.md) for the control entry point and [Manager records](../manager/README.md) for storage rules.
