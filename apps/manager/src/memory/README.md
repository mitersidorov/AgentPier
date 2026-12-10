# Project instructions and confirmed context

Project context provides agents with information specific to a product, while reusable agent profiles provide general working standards. It is stored as project-owned instruction and memory records rather than a separate retrieval or vector-memory system.

## Current behavior

- Project instructions can describe architecture, stack, or an application. They start as drafts. Explicit user confirmation marks them confirmed, records provenance, and stores a content version and hash.
- Editing confirmed instruction content without renewed confirmation returns it to draft. New agent sessions receive only confirmed instructions.
- Memory records also start as drafts and require explicit user confirmation to become confirmed context. An agent's output is not automatically promoted to memory.
- Legacy text fields on project metadata remain readable but are not injected as confirmed project instructions.

Task history is separate and searchable through [tasks](../tasks/README.md). Use that history for past decisions; use confirmed context for stable project instructions. See [domain model](../../../../docs/domain-model.md) for storage details.

## Confirmation path and file map

`update_project_context` passes a project-owned `instruction` or `memory` record to `MemoryService`. For instructions, the service compares the new content with the saved content, increments its version when content changes, and stores a SHA-256 content hash. Explicit confirmation sets the record to `confirmed`; changing confirmed content without renewed confirmation returns it to `draft`. Confirmed memory likewise requires the user-confirmation flag. `ManagerService.getProjectContext` filters to confirmed records when assembling context for a new agent session.

| File | Responsibility |
| --- | --- |
| `memory.module.ts` | Provides project-context writes to MCP. |
| `services/memory.service.ts` | Checks project ownership, confirmation, provenance, versions, and content hashes. |
| `dto/update-project-context.dto.ts` | Defines the accepted context update and confirmation input. |
| `../manager/services/manager.service.ts` | Persists records and returns only confirmed context for a project. |
| `../orchestration/services/managed-agent-session.service.ts` | Uses that context when preparing an agent assignment. |

These records are explicit project guidance, not a search index or an automatic summary of conversations. Previous work and outcomes remain in [task history](../tasks/README.md); see [Manager records](../manager/README.md) for persistence boundaries.
