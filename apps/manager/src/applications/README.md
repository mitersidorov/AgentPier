# Applications and repositories

An application is a product component an agent can be assigned to, such as an API, BFF, or frontend. A repository records a local Git checkout and an optional remote URL. Multiple applications can link to one repository; a project can have several repositories.

## Current behavior

- `manage_applications` lists, registers, and updates project-owned application and repository records. Registration needs a name and an absolute existing host path within the project root. A repository link must point to a repository in the same project.
- An application can carry its purpose and optional `localPort`. The port is shown in the dashboard and passed into managed agent context for local runs. AgentPier does not allocate or reserve ports or stop processes that occupy one.
- A repository can store a remote URL, but AgentPier does not clone a remote or publish changes automatically. An agent may use local Git within its authorized task and release scope.
- The selected application or repository determines the working directory for an assignment from the orchestrator's explicit plan; AgentPier does not infer it from check commands.

Application and repository records are configuration, not running processes. See [projects](../projects/README.md) for path boundaries and [orchestration](../orchestration/README.md) for execution.

## Request path and file map

`manage_applications` has three actions. `list` returns the project's applications and repositories. `register` requires a named existing path; `update` changes an existing record. `ApplicationService` checks the action, record kind, project ownership, and repository link before passing a write to `ManagerService`. The record policy then checks host path containment and remote URL shape. A repository link cannot point into another project.

| File | Responsibility |
| --- | --- |
| `applications.module.ts` | Exposes application operations to MCP and other domains. |
| `services/application.service.ts` | Implements list/register/update rules and checks project-owned repository links. |
| `dto/manage-applications.dto.ts` | Defines the three actions and allowed application or repository fields. |
| `../manager/services/manager.service.ts` | Persists application and repository records. |
| `../manager/services/manager-record-policy.service.ts` | Checks absolute Mac paths, project-root containment, remote URL shape, and secrets. |
| `../orchestration/services/managed-agent-session.service.ts` | Includes selected application configuration in the agent's task context. |

`localPort` is configuration for the agent's local run; saving it does not start the app or bind the port. The dashboard displays the configured value through its read model. See [projects](../projects/README.md) for the containing project and [orchestration](../orchestration/README.md) for how a work directory is chosen.
