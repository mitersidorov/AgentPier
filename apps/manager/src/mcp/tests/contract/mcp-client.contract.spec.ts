jest.mock('../../../backup/services/backup.service', () => ({ BackupService: class BackupService {} }));

import { createSdkMcpHarness } from './sdk-mcp-harness';

const projectId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000002';
const subtaskId = '00000000-0000-4000-8000-000000000003';
const appId = '00000000-0000-4000-8000-000000000004';
const sessionId = '00000000-0000-4000-8000-000000000005';
const plan = {
  steps: [{ title: 'Check behavior', description: 'Run focused checks', workingDirectory: 'application' }],
};

// Client-owned examples: deliberately do not derive these from the implementation's catalog or DTOs.
const examples: Record<string, Record<string, unknown>> = {
  manager_status: {},
  list_projects: {},
  register_project: { name: 'Fixture project', path: '/tmp/fixture-project' },
  update_project: { projectId, data: { description: 'Updated' } },
  delete_project: { projectId },
  manage_applications: { action: 'list', projectId },
  list_agents: {},
  list_agent_profiles: {},
  list_models: {},
  update_agent_profile: { role: 'backend-nestjs', model: 'fixture-model' },
  get_project_context: { projectId },
  update_project_context: { projectId, kind: 'memory', data: { content: 'Confirmed context' } },
  analyze_task: { projectId, request: 'Inspect implementation' },
  get_analysis_results: { taskId },
  dispatch_orchestration_analysis: {
    taskId,
    appId,
    profile: 'backend-nestjs',
    workingDirectory: 'application',
    focus: 'Inspect API',
  },
  save_plan: { taskId, plan },
  approve_plan: { taskId, plan, userConfirmed: true },
  execute_task: { taskId, decision: 'Run approved step' },
  complete_task_from_evidence: { taskId, subtaskId, result: 'Done', evidence: ['Verified'], userConfirmed: true },
  get_task_status: { taskId },
  get_task_summary: { taskId },
  search_tasks: { projectId, query: 'feature' },
  wait_for_agent_events: { projectId, timeoutSeconds: 1 },
  get_agent_messages: { taskId },
  send_agent_message: { taskId, sessionId, message: 'Continue' },
  cancel_task: { taskId },
  get_task_results: { taskId },
  read_orchestration_task: { taskId },
  record_orchestration_decision: { taskId, decision: 'Selected reviewer' },
  record_orchestration_task_status: { taskId, status: 'completed', decision: 'Verified' },
  dispatch_orchestration_assignment: { taskId, stepId: 'step-a', dependencies: {} },
  record_assignment_outcome: {
    taskId,
    subtaskId,
    status: 'completed',
    outcome: 'Verified',
    evidence: ['Tests passed'],
  },
  backup_database: { verifyRestore: false },
  get_backup_status: {},
  get_token_usage: {},
};

describe('MCP client JSON-RPC contract', () => {
  let harness: Awaited<ReturnType<typeof createSdkMcpHarness>>;
  let nextId = 1;

  beforeAll(async () => {
    harness = await createSdkMcpHarness();
  });
  afterAll(async () => {
    await harness.close();
  });

  const call = async (name: string, args: unknown) => {
    const id = nextId++;
    const response = await harness.send({
      jsonrpc: '2.0',
      id,
      method: 'tools/call',
      params: { name, arguments: args },
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ jsonrpc: '2.0', id });
    return response.body.result;
  };

  it('negotiates a tool-capable JSON-RPC server', async () => {
    const response = await harness.send({
      jsonrpc: '2.0',
      id: 42,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'agentpier-contract-test', version: '1.0.0' },
      },
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      jsonrpc: '2.0',
      id: 42,
      result: {
        protocolVersion: '2025-03-26',
        capabilities: { tools: {} },
        serverInfo: { name: 'agentpier-manager', version: expect.any(String) },
      },
    });
    const initialized = await harness.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(initialized.status).toBe(202);
    expect(initialized.text).toBe('');
  });

  it('advertises the complete client-facing tool catalog with input schemas', async () => {
    const response = await harness.send({ jsonrpc: '2.0', id: 43, method: 'tools/list' });
    expect(response.status).toBe(200);
    const tools = response.body.result.tools as Array<{
      name: string;
      description: string;
      inputSchema: { type: string };
    }>;
    const names = tools.map((tool) => tool.name);
    expect(names.sort()).toEqual(Object.keys(examples).sort());
    expect(new Set(names).size).toBe(names.length);
    for (const tool of tools) {
      expect(tool.description.length).toBeGreaterThan(0);
      expect(tool.inputSchema.type).toBe('object');
    }
  });

  it.each(['legacy', 'modern'] as const)('serves an official %s MCP client through the SDK handler', async (era) => {
    const client = await harness.connect(era);
    try {
      expect((await client.listTools()).tools).toHaveLength(Object.keys(examples).length);
      const result = await client.callTool({ name: 'list_projects', arguments: {} });
      expect(result.isError).not.toBe(true);
      expect(result.content).toEqual([{ type: 'text', text: '{"receipt":"list_projects"}' }]);
    } finally {
      await client.close();
    }
  });

  it.each(Object.entries(examples))(
    '%s accepts its published argument shape and returns MCP content',
    async (name, args) => {
      const result = await call(name, args);
      expect(result.isError).not.toBe(true);
      expect(result.content).toEqual([{ type: 'text', text: expect.any(String) }]);
      const value = JSON.parse(result.content[0].text);
      if (name === 'manager_status') {
        expect(value).toEqual({
          manager: 'ok',
          database: { connected: true },
          appServer: { connected: true },
          backupStorage: { configured: true },
        });
      } else if (name === 'list_models') {
        expect(value).toEqual([{ id: 'fixture-model', isDefault: true }]);
      } else if (name === 'list_agents') {
        expect(value).toEqual([
          {
            role: 'backend-nestjs',
            name: 'Backend NestJS',
            defaultModel: 'fixture-model',
            defaultReasoningEffort: 'medium',
            version: 'fixture-version',
            defaultSkillNames: ['integration-pattern'],
            skills: [{ path: '/agents/backend-nestjs/skills/integration-pattern/SKILL.md' }],
          },
        ]);
      } else if (name === 'list_agent_profiles') {
        expect(value).toEqual([
          {
            role: 'backend-nestjs',
            name: 'Backend NestJS',
            defaultModel: 'fixture-model',
            defaultReasoningEffort: 'medium',
            version: 'fixture-version',
            defaultSkills: ['integration-pattern'],
            skills: ['integration-pattern'],
          },
        ]);
      } else {
        expect(value).toEqual({ receipt: name });
      }
    },
  );

  it.each([
    ['get_token_usage', { projectId: 'unassigned', applicationId: 'unassigned', bucket: 'day' }],
    ['get_token_usage', { projectId: 'Unassigned', applicationId: 'UNASSIGNED', bucket: 'hour' }],
    [
      'manage_applications',
      {
        action: 'register',
        projectId,
        kind: 'app',
        data: { name: 'Fixture app', path: '/tmp/fixture-project/app', localPort: 4800 },
      },
    ],
    [
      'manage_applications',
      { action: 'update', projectId, kind: 'repository', recordId: appId, data: { description: 'Updated' } },
    ],
    ['send_agent_message', { taskId, sessionId, questionMessageId: appId, answers: { 'question-1': ['Yes'] } }],
  ])('%s retains accepted optional and conditional arguments', async (name, args) => {
    const result = await call(name as string, args);
    expect(result.isError).not.toBe(true);
    expect(result.content).toEqual([{ type: 'text', text: expect.any(String) }]);
  });

  it.each(Object.entries(examples))('%s rejects an unknown input field before dispatch', async (name, args) => {
    const callsBefore = harness.calls.length;
    const result = await call(name, { ...args, unexpectedClientField: true });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([{ type: 'text', text: expect.any(String) }]);
    expect(result.content[0].text.length).toBeGreaterThan(0);
    expect(harness.calls.length).toBe(callsBefore);
  });

  it('requires explicit user confirmation for plan approval', async () => {
    const callsBefore = harness.calls.length;
    const result = await call('approve_plan', { taskId, plan, userConfirmed: false });
    expect(result.isError).toBe(true);
    expect(harness.calls.length).toBe(callsBefore);
  });

  it('rejects malformed tool arguments and unknown tools without dispatch', async () => {
    const callsBefore = harness.calls.length;
    const malformed = await harness.send({
      jsonrpc: '2.0',
      id: nextId++,
      method: 'tools/call',
      params: { name: 'send_agent_message', arguments: [] },
    });
    expect(malformed.body.error).toMatchObject({ code: expect.any(Number) });
    const invalidId = await harness.send({
      jsonrpc: '2.0',
      id: nextId++,
      method: 'tools/call',
      params: { name: 'get_task_status', arguments: { taskId: 'not-a-uuid' } },
    });
    expect(Boolean(invalidId.body.error || invalidId.body.result?.isError)).toBe(true);
    const unknown = await harness.send({
      jsonrpc: '2.0',
      id: nextId++,
      method: 'tools/call',
      params: { name: 'missing_tool', arguments: {} },
    });
    expect(Boolean(unknown.body.error || unknown.body.result?.isError)).toBe(true);
    expect(harness.calls.length).toBe(callsBefore);
  });

  it('returns a JSON-RPC method error for an unsupported method', async () => {
    const response = await harness.send({ jsonrpc: '2.0', id: 44, method: 'unsupported/method' });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ jsonrpc: '2.0', id: 44, error: { code: -32601 } });
  });
});
