# AgentPier architecture diagrams

`c4-context.puml` treats AgentPier as one system and shows its people and external dependencies. `c4-container.puml` opens AgentPier to show the frontend, Manager, and MySQL. Keep those abstraction levels distinct when updating the diagrams.

The PNGs embedded in the root README are exported from these PlantUML sources. From the repository root, regenerate them with the PlantUML 1.2026.10 container used for the current images:

```sh
docker run --rm \
  -v "$PWD/docs/architecture:/work" -w /work \
  plantuml/plantuml@sha256:2cf2f097652701319e29b9e6a809e68d4ddb06fbeeb696705c097da8fa6d0507 \
  -tpng c4-context.puml c4-container.puml
```

PlantUML uses the bundled C4 standard library (`!include <C4/C4_Context>` and `!include <C4/C4_Container>`). Inspect both PNGs after rendering; a successful command alone does not establish a readable or accurate diagram. See the [PlantUML standard-library reference](https://plantuml.com/en/stdlib) and [C4-PlantUML examples](https://github.com/plantuml-stdlib/C4-PlantUML/blob/master/samples/C4CoreDiagrams.md).
