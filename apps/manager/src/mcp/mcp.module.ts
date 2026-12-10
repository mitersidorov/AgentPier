import { Module } from '@nestjs/common';
import { McpModule as NestMcpModule } from '@nestjs/mcp';
import { AGENTPIER_VERSION } from '../common/version';
import { AgentsModule } from '../agents/agents.module';
import { ApplicationsModule } from '../applications/applications.module';
import { BackupModule } from '../backup/backup.module';
import { CodexModule } from '../integrations/codex/codex.module';
import { ManagerModule } from '../manager/manager.module';
import { MemoryModule } from '../memory/memory.module';
import { ProjectsModule } from '../projects/projects.module';
import { TasksModule } from '../tasks/tasks.module';
import { TokenUsageModule } from '../token-usage/token-usage.module';
import { McpToolArgumentsService } from './services/mcp-tool-arguments.service';
import { McpToolService } from './services/mcp-tool.service';
import { McpToolsProvider } from './services/mcp-tools.provider';

// Exposes Manager workflow operations through the local MCP endpoint.
@Module({
  imports: [
    NestMcpModule.forRoot({ name: 'agentpier-manager', version: AGENTPIER_VERSION }),
    AgentsModule,
    ApplicationsModule,
    BackupModule,
    CodexModule,
    ManagerModule,
    MemoryModule,
    ProjectsModule,
    TasksModule,
    TokenUsageModule,
  ],
  providers: [McpToolService, McpToolArgumentsService, McpToolsProvider],
})
export class McpModule {}
