jest.mock('../../backup/services/backup.service', () => ({ BackupService: class BackupService {} }));

import { MCP_TOOLS } from '../catalog/mcp-tool-catalog';
import { McpToolService } from '../services/mcp-tool.service';

// Every advertised tool must still reach its owning service after boundary refactors.
const routes: Record<string, string> = {
  manager_status: 'manager.databaseStatus',
  list_projects: 'projects.list',
  register_project: 'projects.register',
  update_project: 'projects.update',
  delete_project: 'projects.remove',
  manage_applications: 'applications.manage',
  list_agents: 'profiles.list',
  list_agent_profiles: 'profiles.list',
  list_models: 'codex.listModels',
  update_agent_profile: 'profiles.updateDefaultModel',
  get_project_context: 'manager.getProjectContext',
  update_project_context: 'memory.update',
  analyze_task: 'tasks.analyze',
  get_analysis_results: 'tasks.analysis',
  dispatch_orchestration_analysis: 'tasks.dispatchAnalysis',
  save_plan: 'tasks.draft',
  approve_plan: 'tasks.approve',
  execute_task: 'tasks.execute',
  complete_task_from_evidence: 'tasks.completeFromEvidence',
  get_task_status: 'tasks.status',
  get_task_summary: 'tasks.summary',
  search_tasks: 'tasks.search',
  wait_for_agent_events: 'tasks.waitForAgentEvents',
  get_agent_messages: 'tasks.messages',
  send_agent_message: 'tasks.sendMessage',
  cancel_task: 'tasks.cancel',
  get_task_results: 'tasks.results',
  read_orchestration_task: 'tasks.read',
  record_orchestration_decision: 'tasks.recordDecision',
  record_orchestration_task_status: 'tasks.recordTaskStatus',
  dispatch_orchestration_assignment: 'tasks.dispatchAssignment',
  record_assignment_outcome: 'tasks.recordAssignmentOutcome',
  backup_database: 'backup.createBackup',
  get_backup_status: 'backup.status',
  get_token_usage: 'tokenUsage.summary',
};

describe('advertised MCP tool routing', () => {
  it('has an explicit route assertion for every catalog entry', () => {
    expect(Object.keys(routes).sort()).toEqual(MCP_TOOLS.map((tool) => tool.name).sort());
  });

  it.each(Object.entries(routes))('%s reaches %s', async (name, route) => {
    const names = [
      'manager',
      'profiles',
      'codex',
      'backup',
      'projects',
      'applications',
      'memory',
      'tasks',
      'tokenUsage',
    ];
    const services = Object.fromEntries(
      names.map((serviceName) => {
        const methods: Record<string, jest.Mock> = {};
        return [
          serviceName,
          new Proxy(methods, {
            get: (target, property: string) => (target[property] ??= jest.fn().mockResolvedValue('ok')),
          }),
        ];
      }),
    ) as Record<string, any>;
    services.profiles.list = jest
      .fn()
      .mockResolvedValue([{ role: 'backend-nestjs', name: 'Backend', skills: [], defaultSkillNames: [] }]);
    const toolService = new McpToolService(
      services.manager,
      services.profiles,
      services.codex,
      services.backup,
      services.projects,
      services.applications,
      services.memory,
      services.tasks,
      services.tokenUsage,
      {} as any,
    );
    const args = {
      taskId: 'task',
      subtaskId: 'subtask',
      projectId: 'project',
      kind: 'memory',
      userConfirmed: true,
      plan: {},
      evidence: ['verified'],
    };

    await (toolService as any).callTool(name, args);
    const [serviceName, methodName] = route.split('.');
    expect(services[serviceName][methodName]).toHaveBeenCalledTimes(1);
  });
});
