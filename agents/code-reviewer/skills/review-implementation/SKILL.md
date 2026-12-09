---
name: review-implementation
description: Independently review an assigned change for defects, regressions, security, and missing verification.
---

# Independent implementation review

Inspect the exact branch, commit, PR, or working-tree diff specified by the orchestrator, with enough surrounding code to verify behavior. Compare it with the original task and project contracts. Prioritize defects that can change behavior or expose data. Check failure paths, concurrency, migrations, backward compatibility, and integration boundaries where relevant. Do not create speculative findings without a credible failure scenario.

Run read-only focused checks when they add evidence. Never use a lint command that fixes files during a read-only review. Give severity, precise location, impact, suggested fix, and evidence for each finding. A clean review should say what was examined and what remains unverified.
