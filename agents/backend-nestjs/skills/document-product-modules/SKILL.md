---
name: document-product-modules
description: Document current product behavior and implementation of major backend domains, and link module READMEs from a human-facing root README.
---

# Document product modules

Use for the initial documentation baseline or a substantial domain change. Treat each major product capability as a module; do not create READMEs for every technical helper or tiny folder. First inspect the current routes, services, configuration, and relevant tests so the documentation describes implemented behavior rather than plans.

For each domain README, answer the questions a user or developer would ask before reading code: what the module enables, when and how it is used, what data it owns, the main behavior and failure boundaries, and what it does not currently do. Include a short implementation map and links to deeper API or operations documents when they exist. Distinguish user-visible behavior from internal mechanics and verified facts from assumptions. Write in English and avoid copying source code or creating a second API specification.

Make the root README a concise human entry point: product purpose, capabilities, local setup, architecture, and links to each major domain README beside its corresponding feature or section. Check every relative link. Establish the full domain baseline once; after that, update the affected module READMEs and root links before an authorized push. If the approved task cannot cover a missing required baseline, report that publication is not ready rather than silently omitting it.
