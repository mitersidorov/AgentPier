import { McpHttpService, McpModule as NestMcpModule } from '@nestjs/mcp';
import { Test } from '@nestjs/testing';
import { AgentProfileService } from '../../agents/services/agent-profile.service';
import { ApplicationService } from '../../applications/services/application.service';
import { BackupService } from '../../backup/services/backup.service';
import { AGENTPIER_VERSION } from '../../common/version';
import { CodexAppServerService } from '../../integrations/codex/services/codex-app-server.service';
import { ManagerService } from '../../manager/services/manager.service';
import { MemoryService } from '../../memory/services/memory.service';
import { ProjectService } from '../../projects/services/project.service';
import { TaskService } from '../../tasks/services/task.service';
import { TokenUsageService } from '../../token-usage/services/token-usage.service';
import { McpToolArgumentsService } from '../services/mcp-tool-arguments.service';
import { McpToolService } from '../services/mcp-tool.service';
import { McpToolsProvider } from '../services/mcp-tools.provider';

// Exercises the actual SDK handler with domain fakes; no port, database, or app-server is needed.
export function createMcpTestClient(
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
  return {
    async handle(message: Record<string, any>, _response?: unknown) {
      void _response;
      const module = await Test.createTestingModule({
        imports: [NestMcpModule.forRoot({ name: 'agentpier-manager', version: AGENTPIER_VERSION })],
        providers: [
          McpToolService,
          McpToolArgumentsService,
          McpToolsProvider,
          { provide: ManagerService, useValue: manager },
          { provide: AgentProfileService, useValue: profiles },
          { provide: CodexAppServerService, useValue: codex },
          { provide: BackupService, useValue: backup },
          { provide: ProjectService, useValue: projects },
          { provide: ApplicationService, useValue: applications },
          { provide: MemoryService, useValue: memory },
          { provide: TaskService, useValue: tasks },
          { provide: TokenUsageService, useValue: tokenUsage },
        ],
      }).compile();
      const app = module.createNestApplication();
      try {
        await app.init();
        const result = await app.get(McpHttpService).fetch(
          new Request('http://localhost/mcp', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
            body: JSON.stringify({ jsonrpc: '2.0', ...message }),
          }),
        );
        const text = await result.text();
        const payload = result.headers.get('content-type')?.includes('text/event-stream')
          ? text
              .split('\n')
              .find((line) => line.startsWith('data: '))
              ?.slice(6)
          : text;
        return payload ? JSON.parse(payload) : undefined;
      } finally {
        await app.close();
      }
    },
  };
}
