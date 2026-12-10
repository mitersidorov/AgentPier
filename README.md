# AgentPier

AgentPier lets a Codex orchestrator coordinate independent local agents across projects. It keeps project configuration, agent profiles, tasks, session history, and observed token usage in one place. The orchestrator plans work and judges results; AgentPier handles the technical connection to Codex App Server and preserves what happened.

The current version is **0.3.0**. The dashboard footer, Manager status, and MCP metadata use the version in `package.json`. See the [changelog](CHANGELOG.md) for release history. AgentPier is released under the [MIT License](LICENSE).

[![M8ven Score](https://m8ven.ai/badge/mcp/mitersidorov-agentpier-hh9pwy?v=2fa97726a10b7f5e285eedf59ae9da8a)](https://m8ven.ai/mcp/mitersidorov-agentpier-hh9pwy?s=readme)

## Projects and applications

A [project](apps/manager/src/projects/README.md) groups the information and history for one product. Register its existing local root, then add [applications and repositories](apps/manager/src/applications/README.md). One project can contain several apps and Git checkouts; several projects can be worked on independently. An application can have a fixed local port, visible in the dashboard and available to its agents. AgentPier does not clone repositories or reserve ports.

Project-specific architecture and working rules are held as [confirmed project instructions](apps/manager/src/memory/README.md). Draft notes and agent output do not become trusted instructions automatically. To find prior work or decisions, use the searchable [task history](apps/manager/src/tasks/README.md).

## Agents and work

The current universal [agent profiles](apps/manager/src/agents/README.md) are Backend Developer, Frontend Developer, Code Reviewer, and QA Engineer. They are reusable across projects. The orchestrator chooses who to involve and whether independent review or QA adds value. Each profile owns its model and reasoning setting; project instructions provide local context.

[Tasks](apps/manager/src/tasks/README.md) retain the original request, optional analysis, plans, assignments, outcomes, and decisions. Implementation needs a user-confirmed plan and an exact target branch. [Orchestration](apps/manager/src/orchestration/README.md) starts fresh Codex threads, delivers assignments, waits for important events, and helps recover after interruption. A finished Codex turn is evidence for the orchestrator, not automatic task acceptance. [Sessions and messages](apps/manager/src/sessions/README.md) keep the thread IDs, status, questions, and results needed to continue work.

AgentPier does not impose a workflow engine, required review pipeline, automatic assignment, token budget, or artificial parallelism limit. A normal task does not publish Git changes; commit, push, PR, and merge each require explicit authorization.

## Dashboard and token usage

The [dashboard](apps/frontend/README.md) at <http://localhost:3101> shows project and application configuration, agent activity, task information, health, and Token Usage. Its Manager-side [read model](apps/manager/src/dashboard/README.md) exposes display data only; the dashboard does not edit records or control agents.

[Token Usage](apps/manager/src/token-usage/README.md) shows observed local Codex consumption by orchestration, managed agents, and other sessions. It has period, project, agent, and application filters, a time chart, and agent/project distributions. Manager reads Codex JSONL journals through a read-only mount and records incremental usage in MySQL. The total is limited to journals accessible on this Mac; it is not a guaranteed measure of the OpenAI subscription. Collection failures do not stop agent work.

## Backups

[Database backups](apps/manager/src/backup/README.md) can run on schedule or through MCP. They store compressed logical MySQL snapshots in a configured S3-compatible bucket. Optional restore verification downloads a backup into an isolated test database and compares its contents. See the [restore procedure and limits](docs/backup-restore.md). Local project files and Codex journals are outside these backups.

## Run locally

Requirements: macOS, Docker Desktop with Compose, Node 22 for local development, and Codex CLI/App Server on the Mac.

```sh
cp .env.example .env
# Set the local MySQL password in .env; configure S3 when using backups.
docker compose up --build -d
docker compose ps
```

Manager runs at <http://localhost:3100> and serves the local [MCP interface](apps/manager/src/mcp/README.md) at <http://localhost:3100/mcp>. The frontend runs separately at <http://localhost:3101>. MySQL data lives in a named Compose volume. `docker compose down` keeps it; `docker compose down -v` removes it.

Codex App Server runs **outside Docker**, normally on Mac port 4500. Manager connects to `ws://host.docker.internal:4500`. Register absolute Mac paths for projects, apps, and repositories; Manager sends those paths to App Server and does not mount checkouts into its container. `manager_status` checks both App Server HTTP readiness and a real WebSocket connection. See the [Codex App Server integration](apps/manager/src/integrations/codex/README.md). A hosted MCP client needs a separately configured tunnel to Manager port 3100; the frontend is not the MCP route. See [MCP setup and tool contracts](docs/mcp.md) and the [GitHub integration boundary](apps/manager/src/integrations/github/README.md).

For development without rebuilding Manager on each change, run `npm ci`, configure local MySQL in `.env`, then `npm run migration:run` and `npm run start:dev`. The production Compose startup runs migrations with schema synchronization disabled. Relevant source is under `apps/manager/src/`, agent profiles under `agents/`, and the static frontend under `apps/frontend/`.

## Architecture

A Context view answers **who uses AgentPier and which external systems it depends on**. It treats AgentPier as one system. A Container view opens that system to show the frontend, Manager, and database. These are different levels of the same current implementation. Sources, PNGs, and the render command are in the [architecture-diagram guide](docs/architecture/README.md).

### System context

![AgentPier system context](docs/architecture/AgentPier-C4-Context.png)

[PlantUML source](docs/architecture/c4-context.puml)

### Containers

![AgentPier containers](docs/architecture/AgentPier-C4-Container.png)

[PlantUML source](docs/architecture/c4-container.puml)

For record relationships and confirmation rules, see the [domain model](docs/domain-model.md) and [Manager records](apps/manager/src/manager/README.md). For the full MCP tool reference, see [MCP contracts](docs/mcp.md).

## Checks and release version

For relevant Manager changes, run `npm run build`, `npm test -- --runInBand`, and `npm run lint`; verify runtime changes against local Compose, the real MCP route, and Codex App Server. Frontend behavior is checked with Playwright. A successful build alone does not prove those integrations work.

`package.json` is the release-version source of truth. Update it and `package-lock.json`, record the release in `CHANGELOG.md`, and rebuild Manager and frontend so the footer and protocol metadata agree. Do not infer a release from a Git merge: publication and deployment are separate operations.
