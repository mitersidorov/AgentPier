# Project instructions and confirmed context

Project context provides agents with information specific to a product, while reusable agent profiles provide general working standards. It is stored as project-owned instruction and memory records rather than a separate retrieval or vector-memory system.

## Current behavior

- Project instructions can describe architecture, stack, or an application. They start as drafts. Explicit user confirmation marks them confirmed, records provenance, and stores a content version and hash.
- Editing confirmed instruction content without renewed confirmation returns it to draft. New agent sessions receive only confirmed instructions.
- Memory records also start as drafts and require explicit user confirmation to become confirmed context. An agent's output is not automatically promoted to memory.
- Legacy text fields on project metadata remain readable but are not injected as confirmed project instructions.

Task history is separate and searchable through [tasks](../tasks/README.md). Use that history for past decisions; use confirmed context for stable project instructions. See [domain model](../../../../docs/domain-model.md) for storage details.

Implementation: `MemoryService` validates confirmation and versions; `ManagerService.getProjectContext` selects confirmed records.
