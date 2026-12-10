---
name: refactor-nestjs-boundaries
description: Refactor an existing NestJS controller, service, or module boundary while preserving routes and runtime behavior.
---

# Refactor NestJS boundaries

Use for an assigned structural refactor. First map the current public routes or protocol methods, DTO validation, guards, response and error shapes, and their focused tests. Identify each responsibility in the existing controller before moving it.

Keep controllers limited to transport declarations, boundary input, authentication or authorization hooks, response mapping, and delegation. Put business rules, persistence, multi-step operations, catalogs, and dispatch in services or domain files with a clear owner. A service should own behavior, not merely forward one controller call to another service. Prefer a small number of cohesive services over a new layer for every method.

Preserve the external contract and dependency-injection behavior. Move code without changing tool names, route paths, argument rules, status codes, error text, or result shapes unless the approved task explicitly includes that change. Update existing tests to exercise the new boundary rather than keeping dependencies on controller internals. Add a focused regression test for behavior the refactor could accidentally change; run relevant build, lint, and runtime checks.

When asked to audit other domains, report concrete files, misplaced responsibilities, impact, and a suggested boundary. Do not refactor those domains unless they are in the assigned scope.
