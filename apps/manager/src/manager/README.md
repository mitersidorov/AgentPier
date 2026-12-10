# Manager records

Manager stores project, application, repository, task, session, agent-message, and related records in MySQL. Domain services use `ManagerService` to read and update these records; it does not schedule work or decide whether an agent result is acceptable.

For general record creation and updates, `ManagerRecordPolicyService` rejects credential-like values and validates local paths and repository URLs. Application and repository paths must remain inside their registered project root. Host paths are checked through Codex App Server when available.

Deleting a project removes its owned records. `ManagerProjectDeletionService` first verifies that active Codex turns have stopped, then deletes the project and dependents in one database transaction. If a turn cannot be verified or stopped, the records are retained.

## File map and boundaries

| File | Responsibility |
| --- | --- |
| `manager.module.ts` | Provides record storage and its policy/deletion services to other NestJS domains. |
| `entities/manager-record.entity.ts` | Maps shared record fields and JSON data into `manager_records`. |
| `services/manager.service.ts` | Provides generic CRUD, targeted session reads, task search, saved plans, and profile seeding. |
| `services/manager-record-policy.service.ts` | Rejects unsupported record kinds and secret-like content; checks host paths and remote URL shape. |
| `services/manager-project-deletion.service.ts` | Verifies active turns are stopped before transactional project deletion. |

For example, registering an application enters through [MCP](../mcp/README.md), passes [application ownership checks](../applications/README.md), then reaches `ManagerService.create` and the record policy before MySQL persistence. The Manager record layer does not start apps, judge task quality, or publish Git changes. Task search and saved plans/outcomes are exposed through [task history](../tasks/README.md); live dispatch and recovery belong to [orchestration](../orchestration/README.md).
