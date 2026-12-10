import { Injectable } from '@nestjs/common';
import { McpToolArgumentsService } from './mcp-tool-arguments.service';
import { AgentProfileService } from '../../agents/services/agent-profile.service';
import { BackupService } from '../../backup/services/backup.service';
import { CodexAppServerService } from '../../integrations/codex/services/codex-app-server.service';
import { ManagerService } from '../../manager/services/manager.service';
import { ProjectService } from '../../projects/services/project.service';
import { ApplicationService } from '../../applications/services/application.service';
import { MemoryService } from '../../memory/services/memory.service';
import { TaskService } from '../../tasks/services/task.service';
import { RegisterProjectDto } from '../../projects/dto/register-project.dto';
import { ManageApplicationsDto } from '../../applications/dto/manage-applications.dto';
import { UpdateProjectContextDto } from '../../memory/dto/update-project-context.dto';
import { SendAgentMessageDto } from '../../tasks/dto/send-agent-message.dto';
import { TaskPlanDto } from '../../tasks/dto/task-plan.dto';
import { UpdateAgentProfileDto } from '../../agents/dto/update-agent-profile.dto';
import { CompleteTaskFromEvidenceDto } from '../../tasks/dto/complete-task-from-evidence.dto';
import { DispatchAnalysisDto } from '../../tasks/dto/dispatch-analysis.dto';
import { BeginExecutionDto } from '../../tasks/dto/begin-execution.dto';
import { WaitAgentEventsDto } from '../../tasks/dto/wait-agent-events.dto';
import { SearchTasksDto } from '../../tasks/dto/search-tasks.dto';
import { TokenUsageService } from '../../token-usage/services/token-usage.service';
import { TokenUsageQueryDto } from '../../token-usage/dto/token-usage-query.dto';

// Dispatches validated MCP tools to their owning domain services.
@Injectable()
export class McpToolService {
  constructor(
    private readonly manager: ManagerService,
    private readonly profiles: AgentProfileService,
    private readonly codex: CodexAppServerService,
    private readonly backup: BackupService,
    private readonly projects: ProjectService,
    private readonly applications: ApplicationService,
    private readonly memory: MemoryService,
    private readonly tasks: TaskService,
    private readonly tokenUsage: TokenUsageService,
    private readonly argumentsService: McpToolArgumentsService,
  ) {}

  async execute(name: string, args: Record<string, any>): Promise<unknown> {
    return this.callTool(name, await this.argumentsService.validate(name, args));
  }

  private async callTool(name: string, args: Record<string, any>): Promise<unknown> {
    // Route only; project, task, backup, and usage rules stay with their services.
    switch (name) {
      case 'manager_status':
        return {
          manager: 'ok',
          database: await this.manager.databaseStatus(),
          appServer: await this.codex.status(),
          backupStorage: await this.backup.storageStatus(),
        };
      case 'list_projects':
        return this.projects.list();
      case 'register_project':
        return this.projects.register(args as unknown as RegisterProjectDto);
      case 'update_project':
        return this.projects.update(args.projectId, args.data);
      case 'delete_project':
        return this.projects.remove(args.projectId);
      case 'manage_applications':
        return this.applications.manage(args as unknown as ManageApplicationsDto);
      case 'list_agents':
        return this.profiles.list();
      case 'list_agent_profiles':
        return (await this.profiles.list()).map((profile) => ({
          role: profile.role,
          name: profile.name,
          defaultModel: profile.defaultModel,
          defaultReasoningEffort: profile.defaultReasoningEffort,
          version: profile.version,
          defaultSkills: profile.defaultSkillNames,
          skills: profile.skills.map((skill) => skill.path.split('/').at(-2)),
        }));
      case 'list_models':
        return this.codex.listModels();
      case 'update_agent_profile': {
        const input = args as UpdateAgentProfileDto;
        return this.profiles.updateDefaultModel(input.role, input.model, input.defaultReasoningEffort);
      }
      case 'get_project_context':
        return this.manager.getProjectContext(args.projectId);
      case 'update_project_context': {
        if (!['instruction', 'memory'].includes(args.kind))
          throw new Error('Only instruction or memory records may be changed here');
        return this.memory.update(args as unknown as UpdateProjectContextDto);
      }
      case 'analyze_task':
        return this.tasks.analyze(args.projectId, args.request);
      case 'get_analysis_results':
        return this.tasks.analysis(args.taskId);
      case 'dispatch_orchestration_analysis':
        return this.tasks.dispatchAnalysis(args as DispatchAnalysisDto);
      case 'save_plan':
        return this.tasks.draft(args.taskId, args.plan as TaskPlanDto);
      case 'approve_plan': {
        if (args.userConfirmed !== true) throw new Error('The user must explicitly confirm the plan before approval');
        return this.tasks.approve(args.taskId, args.plan as TaskPlanDto, true);
      }
      case 'execute_task':
        return this.tasks.execute(args.taskId, (args as BeginExecutionDto).decision);
      case 'complete_task_from_evidence': {
        const input = args as CompleteTaskFromEvidenceDto;
        return this.tasks.completeFromEvidence(
          input.taskId,
          input.subtaskId,
          input.result,
          input.evidence,
          input.userConfirmed,
        );
      }
      case 'get_task_status':
        return this.tasks.status(args.taskId);
      case 'get_task_summary':
        return this.tasks.summary(args.taskId);
      case 'search_tasks':
        return this.tasks.search(args as SearchTasksDto);
      case 'wait_for_agent_events':
        return this.tasks.waitForAgentEvents(args as WaitAgentEventsDto);
      case 'get_agent_messages':
        return this.tasks.messages(args.taskId);
      case 'send_agent_message':
        return this.tasks.sendMessage(args as SendAgentMessageDto);
      case 'cancel_task':
        return this.tasks.cancel(args.taskId);
      case 'get_task_results':
        return this.tasks.results(args.taskId);
      case 'read_orchestration_task':
        return this.tasks.read(args.taskId);
      case 'record_orchestration_decision':
        return this.tasks.recordDecision(args.taskId, args.decision);
      case 'record_orchestration_task_status':
        return this.tasks.recordTaskStatus(args.taskId, args.status, args.decision);
      case 'dispatch_orchestration_assignment':
        return this.tasks.dispatchAssignment(args.taskId, args.stepId, args.dependencies);
      case 'record_assignment_outcome':
        return this.tasks.recordAssignmentOutcome(
          args.taskId,
          args.subtaskId,
          args.status,
          args.outcome,
          args.evidence,
        );
      case 'backup_database':
        return this.backup.createBackup(
          args.verifyRestore === true ? 'manual-verified' : 'manual',
          args.verifyRestore === true,
        );
      case 'get_backup_status':
        return this.backup.status();
      case 'get_token_usage':
        return this.tokenUsage.summary(args as TokenUsageQueryDto);
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }
}
