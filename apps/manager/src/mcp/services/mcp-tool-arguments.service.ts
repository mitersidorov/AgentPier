import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { ValidationError, validate } from 'class-validator';
import { RegisterProjectDto } from '../../projects/dto/register-project.dto';
import { UpdateProjectDto } from '../../projects/dto/update-project.dto';
import { ManageApplicationsDto } from '../../applications/dto/manage-applications.dto';
import { UpdateProjectContextDto } from '../../memory/dto/update-project-context.dto';
import { AnalyzeTaskDto } from '../../tasks/dto/analyze-task.dto';
import { TaskIdDto } from '../../tasks/dto/task-id.dto';
import { SavePlanDto } from '../../tasks/dto/save-plan.dto';
import { ApprovePlanDto } from '../../tasks/dto/approve-plan.dto';
import { SendAgentMessageDto } from '../../tasks/dto/send-agent-message.dto';
import { CreateBackupDto } from '../../backup/dto/create-backup.dto';
import { ProjectContextQueryDto } from '../../projects/dto/project-context-query.dto';
import { DeleteProjectDto } from '../../projects/dto/delete-project.dto';
import { EmptyToolArgumentsDto } from '../dto/empty-tool-arguments.dto';
import { UpdateAgentProfileDto } from '../../agents/dto/update-agent-profile.dto';
import { CompleteTaskFromEvidenceDto } from '../../tasks/dto/complete-task-from-evidence.dto';
import { RecordOrchestrationDecisionDto } from '../../tasks/dto/record-orchestration-decision.dto';
import { DispatchAssignmentDto, RecordAssignmentOutcomeDto } from '../../tasks/dto/dispatch-assignment.dto';
import { RecordTaskStatusDto } from '../../tasks/dto/record-task-status.dto';
import { DispatchAnalysisDto } from '../../tasks/dto/dispatch-analysis.dto';
import { BeginExecutionDto } from '../../tasks/dto/begin-execution.dto';
import { WaitAgentEventsDto } from '../../tasks/dto/wait-agent-events.dto';
import { SearchTasksDto } from '../../tasks/dto/search-tasks.dto';
import { TokenUsageQueryDto } from '../../token-usage/dto/token-usage-query.dto';

// Applies DTO validation to MCP tool arguments before dispatch.
@Injectable()
export class McpToolArgumentsService {
  async validate(name: string, args: Record<string, any>): Promise<Record<string, any>> {
    // Domain DTOs enforce server-side validation for the catalog's tool inputs.
    const dtoByTool: Record<string, new () => object> = {
      manager_status: EmptyToolArgumentsDto,
      list_projects: EmptyToolArgumentsDto,
      register_project: RegisterProjectDto,
      update_project: UpdateProjectDto,
      delete_project: DeleteProjectDto,
      manage_applications: ManageApplicationsDto,
      list_agents: EmptyToolArgumentsDto,
      list_agent_profiles: EmptyToolArgumentsDto,
      list_models: EmptyToolArgumentsDto,
      update_agent_profile: UpdateAgentProfileDto,
      get_project_context: ProjectContextQueryDto,
      update_project_context: UpdateProjectContextDto,
      analyze_task: AnalyzeTaskDto,
      get_analysis_results: TaskIdDto,
      save_plan: SavePlanDto,
      approve_plan: ApprovePlanDto,
      execute_task: BeginExecutionDto,
      complete_task_from_evidence: CompleteTaskFromEvidenceDto,
      get_task_status: TaskIdDto,
      get_task_summary: TaskIdDto,
      search_tasks: SearchTasksDto,
      wait_for_agent_events: WaitAgentEventsDto,
      get_agent_messages: TaskIdDto,
      send_agent_message: SendAgentMessageDto,
      cancel_task: TaskIdDto,
      get_task_results: TaskIdDto,
      read_orchestration_task: TaskIdDto,
      record_orchestration_decision: RecordOrchestrationDecisionDto,
      record_orchestration_task_status: RecordTaskStatusDto,
      dispatch_orchestration_assignment: DispatchAssignmentDto,
      dispatch_orchestration_analysis: DispatchAnalysisDto,
      record_assignment_outcome: RecordAssignmentOutcomeDto,
      backup_database: CreateBackupDto,
      get_backup_status: EmptyToolArgumentsDto,
      get_token_usage: TokenUsageQueryDto,
    };
    const dtoType = dtoByTool[name];
    if (!dtoType) return args;
    const dto = plainToInstance(dtoType, args);
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true, forbidUnknownValues: true });
    if (errors.length) {
      const details = this.validationMessages(errors);
      throw new BadRequestException(details.join('; ') || 'Invalid MCP tool arguments');
    }
    return dto as Record<string, any>;
  }

  private validationMessages(errors: ValidationError[]): string[] {
    return errors.flatMap((error) => [
      ...Object.values(error.constraints || {}),
      ...this.validationMessages(error.children || []),
    ]);
  }
}
