---
name: document-product-modules
description: Document current product behavior and implementation of major backend domains, and link module READMEs from a human-facing root README.
---

# Document product modules

Use for the initial documentation baseline or a substantial domain change. Treat each major product capability as a module; do not create READMEs for every technical helper or tiny folder. First inspect the current routes, services, configuration, and relevant tests so the documentation describes implemented behavior rather than plans.

For each domain README, answer the questions a user or developer would ask before reading code: what the module enables, when and how it is used, what data it owns, the main behavior and failure boundaries, and what it does not currently do. Distinguish user-visible behavior from internal mechanics and verified facts from assumptions. Write in English and avoid copying source code or creating a second API specification.

Give each key domain a navigable structure at roughly this level of detail:

1. **Purpose and user-facing behavior:** explain what capability exists today, who uses it, and the sequence of actions or events that makes it work. A reader should be able to answer a feature question without opening source files.
2. **Boundaries and failure behavior:** state the decisions the domain owns, the data it stores or reads, important validation or recovery behavior, and meaningful limitations. Do not imply support for protocol or product features that the implementation does not actually provide.
3. **Implementation map:** list the main module, controller, service, catalog, DTO, entity, and integration files that matter, with one concrete responsibility per file or group. Trace a representative request through these layers when that clarifies the domain. Link to neighboring domain READMEs and deeper operations documents.
4. **Verification scope when relevant:** distinguish unit or route tests from real integration checks; do not turn test existence into an unsupported claim of full end-to-end coverage.

Use headings, a short sequence, and a compact file table when they help the reader scan. Avoid a bare “Implementation: ServiceName” footer, giant file inventories, repetitive boilerplate, and source-code dumps. Verify names, links, method behavior, and limitations against the current code after refactors; update the map before publishing the branch.

Make the root README a concise human entry point: product purpose, capabilities, local setup, architecture, and links to each major domain README beside its corresponding feature or section. Check every relative link. Establish the full domain baseline once; after that, update the affected module READMEs and root links before an authorized push. If the approved task cannot cover a missing required baseline, report that publication is not ready rather than silently omitting it.
