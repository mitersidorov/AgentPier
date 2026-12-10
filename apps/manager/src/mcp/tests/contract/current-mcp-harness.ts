import { Test } from '@nestjs/testing';
import { AgentProfileService } from '../../../agents/services/agent-profile.service';
import { ApplicationService } from '../../../applications/services/application.service';
import { BackupService } from '../../../backup/services/backup.service';
import { CodexAppServerService } from '../../../integrations/codex/services/codex-app-server.service';
import { ManagerService } from '../../../manager/services/manager.service';
import { MemoryService } from '../../../memory/services/memory.service';
import { ProjectService } from '../../../projects/services/project.service';
import { TaskService } from '../../../tasks/services/task.service';
import { TokenUsageService } from '../../../token-usage/services/token-usage.service';
import { McpController } from '../../controllers/mcp.controller';
import { McpProtocolService } from '../../services/mcp-protocol.service';
import { McpToolArgumentsService } from '../../services/mcp-tool-arguments.service';
import { McpToolService } from '../../services/mcp-tool.service';

// Replace only this adapter when the MCP transport moves to @nestjs/mcp.
export async function createCurrentMcpHarness() {
  const calls: string[] = [];
  const result = (name: string) => async () => {
    calls.push(name);
    return { receipt: name };
  };
  const profiles = [
    {
      role: 'backend-nestjs',
      name: 'Backend NestJS',
      defaultModel: 'fixture-model',
      defaultReasoningEffort: 'medium',
      version: 'fixture-version',
      defaultSkillNames: ['integration-pattern'],
      skills: [{ path: '/agents/backend-nestjs/skills/integration-pattern/SKILL.md' }],
    },
  ];
  const manager = {
    databaseStatus: async () => ({ connected: true }),
    getProjectContext: result('get_project_context'),
  };
  const codex = {
    status: async () => ({ connected: true }),
    listModels: async () => {
      calls.push('list_models');
      return [{ id: 'fixture-model', isDefault: true }];
    },
  };
  const backup = {
    storageStatus: async () => ({ configured: true }),
    createBackup: result('backup_database'),
    status: result('get_backup_status'),
  };
  const projectService = {
    list: result('list_projects'),
    register: result('register_project'),
    update: result('update_project'),
    remove: result('delete_project'),
  };
  const applications = { manage: result('manage_applications') };
  const memory = { update: result('update_project_context') };
  const tasks = {
    analyze: result('analyze_task'),
    analysis: result('get_analysis_results'),
    dispatchAnalysis: result('dispatch_orchestration_analysis'),
    draft: result('save_plan'),
    approve: result('approve_plan'),
    execute: result('execute_task'),
    completeFromEvidence: result('complete_task_from_evidence'),
    status: result('get_task_status'),
    summary: result('get_task_summary'),
    search: result('search_tasks'),
    waitForAgentEvents: result('wait_for_agent_events'),
    messages: result('get_agent_messages'),
    sendMessage: result('send_agent_message'),
    cancel: result('cancel_task'),
    results: result('get_task_results'),
    read: result('read_orchestration_task'),
    recordDecision: result('record_orchestration_decision'),
    recordTaskStatus: result('record_orchestration_task_status'),
    dispatchAssignment: result('dispatch_orchestration_assignment'),
    recordAssignmentOutcome: result('record_assignment_outcome'),
  };
  const tokenUsage = { summary: result('get_token_usage') };
  const module = await Test.createTestingModule({
    controllers: [McpController],
    providers: [
      McpProtocolService,
      McpToolService,
      McpToolArgumentsService,
      { provide: ManagerService, useValue: manager },
      {
        provide: AgentProfileService,
        useValue: {
          list: async () => {
            calls.push('list_agents');
            return profiles;
          },
          updateDefaultModel: result('update_agent_profile'),
        },
      },
      { provide: CodexAppServerService, useValue: codex },
      { provide: BackupService, useValue: backup },
      { provide: ProjectService, useValue: projectService },
      { provide: ApplicationService, useValue: applications },
      { provide: MemoryService, useValue: memory },
      { provide: TaskService, useValue: tasks },
      { provide: TokenUsageService, useValue: tokenUsage },
    ],
  }).compile();
  const controller = module.get(McpController);
  return {
    calls,
    send: async (message: object) => {
      const response = {
        statusCode: 200,
        body: undefined as unknown,
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        json(body: unknown) {
          this.body = body;
          return this;
        },
        send() {
          return this;
        },
      };
      await controller.handle(message as never, response as never);
      return {
        status: response.statusCode,
        body: response.body,
        text: response.body === undefined ? '' : JSON.stringify(response.body),
      };
    },
    close: () => module.close(),
  };
}
