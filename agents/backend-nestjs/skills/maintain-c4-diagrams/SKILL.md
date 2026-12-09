---
name: maintain-c4-diagrams
description: Create or update requested C4 architecture diagrams as PlantUML sources and exported PNGs, with the correct abstraction level and documentation links.
---

# Maintain C4 diagrams

Use when a user requests a diagram or a change makes an existing one inaccurate. Propose a Context view for a root README that lacks one. If a new module has relationships or flows that prose cannot explain quickly, propose the smallest useful C4 view and wait for the user or orchestrator to include its creation in the approved scope.

- Context shows the system as one box with its users and external systems. Do not expose its internal containers there.
- Container shows deployable applications, services, and data stores inside that system and their connections to users and external systems. Use Component or Code only when the question requires that depth.
- Verify every node, boundary, relationship, and protocol against the current implementation. Keep labels understandable to people outside the codebase.
- Store `.puml` sources in the project's architecture-diagram directory, render PNGs locally with PlantUML, and embed or link the PNG in the relevant README. Keep source links beside the image. Inspect the rendered result for readability and clear differences between levels.
- Follow the target repository's naming and rendering conventions. Do not require a new runtime dependency when an existing local PlantUML tool or container can render the source.

PlantUML standard-library C4 syntax: https://plantuml.com/en/stdlib. C4-PlantUML examples and diagram levels: https://github.com/plantuml-stdlib/C4-PlantUML/blob/master/samples/C4CoreDiagrams.md.
