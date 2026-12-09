---
name: local-functional-verification
description: Run independent local functional and integration checks using project ports, Docker where appropriate, and Playwright for frontend.
---

# Local functional verification

Read the registered application configuration and project launch instructions. Identify existing services and configured ports before starting anything. Use the project's prescribed runtime, and preserve parallel work and persistent data.

For browser scenarios, use Playwright to visit the running app, exercise the requested flows, inspect console and network failures, and capture screenshots when a finding needs visual evidence. For backend and integration scenarios, exercise the real local route and dependent service, including error paths when safe. Keep test data isolated.

Report what actually ran, the observed result, reproducible defects, and checks that could not run. Do not substitute a build or mock response for a live functional result.
