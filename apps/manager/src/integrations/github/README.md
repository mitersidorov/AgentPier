# GitHub integration boundary

Manager has no GitHub API client or release API. This directory documents a boundary, not a running NestJS integration module. AgentPier stores Git remote URLs in repository records and can inspect local branch, status, and diff through the host Codex App Server. A separately connected GitHub MCP may supply remote information, but it is not required to create or run a local AgentPier assignment.

## Publishing from a managed task

An approved plan step may carry exact `releaseOperations` for commit, push, PR, review, or merge. The managed session receives that scope and may use installed host `git` or `gh` tools within its actual permissions. An implementation step without that explicit scope must not publish. Docker capability is separate and is not needed merely to authorize Git operations. The availability of a tool, network, or local authentication does not enlarge the approved release scope.

`../codex/services/codex-app-server.service.ts` provides host command execution and checks the relevant release policy. `../../orchestration/services/managed-agent-session.service.ts` passes the approved operations to the agent context, while `../../applications/services/application.service.ts` validates repository records and their project ownership. See [task approval and outcomes](../../tasks/README.md), [Codex integration](../codex/README.md), and [orchestrator instructions](../../../../../orchestrator/instructions.md).
