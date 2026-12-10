import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { ApplicationsModule } from '../applications/applications.module';
import { BackupModule } from '../backup/backup.module';
import { CodexModule } from '../integrations/codex/codex.module';
import { ManagerModule } from '../manager/manager.module';
import { MemoryModule } from '../memory/memory.module';
import { ProjectsModule } from '../projects/projects.module';
import { TasksModule } from '../tasks/tasks.module';
import { McpController } from './controllers/mcp.controller';
import { TokenUsageModule } from '../token-usage/token-usage.module';
import { McpProtocolService } from './services/mcp-protocol.service';
import { McpToolArgumentsService } from './services/mcp-tool-arguments.service';
import { McpToolService } from './services/mcp-tool.service';

// Exposes Manager workflow operations through the local MCP endpoint.
@Module({
  imports: [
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
  controllers: [McpController],
  providers: [McpProtocolService, McpToolService, McpToolArgumentsService],
})
export class McpModule {}
