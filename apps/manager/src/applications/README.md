# Applications and repositories

An application is a product component an agent can be assigned to, such as an API, BFF, or frontend. A repository records a local Git checkout and an optional remote URL. Multiple applications can link to one repository; a project can have several repositories.

## Current behavior

- `manage_applications` lists, registers, and updates project-owned application and repository records. Registration needs a name and an absolute existing host path within the project root. A repository link must point to a repository in the same project.
- An application can carry its purpose and optional `localPort`. The port is shown in the dashboard and passed into managed agent context for local runs. AgentPier does not allocate or reserve ports or stop processes that occupy one.
- A repository can store a remote URL, but AgentPier does not clone a remote or publish changes automatically. An agent may use local Git within its authorized task and release scope.
- The selected application or repository determines the working directory for an assignment from the orchestrator's explicit plan; AgentPier does not infer it from check commands.

Application and repository records are configuration, not running processes. See [projects](../projects/README.md) for path boundaries and [orchestration](../orchestration/README.md) for execution.

Implementation: `ApplicationService` validates record ownership and links; `ManagerService` validates host paths and remote URL shape.
