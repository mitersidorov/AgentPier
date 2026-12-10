import { McpController } from '../controllers/mcp.controller';
import { McpProtocolService } from '../services/mcp-protocol.service';
import { McpToolArgumentsService } from '../services/mcp-tool-arguments.service';
import { McpToolService } from '../services/mcp-tool.service';

export function createMcpController(
  manager: ConstructorParameters<typeof McpToolService>[0],
  profiles: ConstructorParameters<typeof McpToolService>[1],
  codex: ConstructorParameters<typeof McpToolService>[2],
  backup: ConstructorParameters<typeof McpToolService>[3],
  projects: ConstructorParameters<typeof McpToolService>[4],
  applications: ConstructorParameters<typeof McpToolService>[5],
  memory: ConstructorParameters<typeof McpToolService>[6],
  tasks: ConstructorParameters<typeof McpToolService>[7],
  tokenUsage: ConstructorParameters<typeof McpToolService>[8],
) {
  return new McpController(
    new McpProtocolService(
      new McpToolService(
        manager,
        profiles,
        codex,
        backup,
        projects,
        applications,
        memory,
        tasks,
        tokenUsage,
        new McpToolArgumentsService(),
      ),
    ),
  );
}
