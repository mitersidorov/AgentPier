import { EventEmitter } from 'node:events';
import { TaskOrchestratorService } from '../services/task-orchestrator.service';

describe('wait_for_agent_events', () => {
  const projectId = '00000000-0000-4000-8000-000000000001';
  const secondProjectId = '00000000-0000-4000-8000-000000000005';
  const taskId = '00000000-0000-4000-8000-000000000002';
  const sessionId = '00000000-0000-4000-8000-000000000003';
  const subtaskId = '00000000-0000-4000-8000-000000000004';
  const setup = () => {
    const sessions: any[] = [
      { id: sessionId, projectId, data: { taskId, subtaskId, status: 'running', profile: 'backend-nestjs' } },
    ];
    const subtasks: any[] = [{ id: subtaskId, data: { taskId, status: 'running' } }];
    const records = {
      get: jest.fn(async (id: string) => (id === taskId ? { kind: 'task', id, projectId } : { kind: 'project', id })),
      listActiveSessions: jest.fn(async () => []),
      listPendingQuestions: jest.fn(async () => []),
      list: jest.fn(async (kind: string, selectedProjectId: string) =>
        kind === 'session'
          ? sessions.filter((session) => session.projectId === selectedProjectId)
          : kind === 'subtask'
            ? selectedProjectId === projectId
              ? subtasks
              : []
            : [],
      ),
    };
    const codex = { events: new EventEmitter() };
    const coordinator = { handleEvent: jest.fn(async () => null), detachActiveSessions: jest.fn() };
    const service = new TaskOrchestratorService(records as any, {} as any, codex as any, {} as any, coordinator as any);
    return { sessions, subtasks, service, codex, records };
  };

  it('returns a completion that happened immediately before waiting', async () => {
    const { sessions, service } = setup();
    sessions[0].data = {
      ...sessions[0].data,
      status: 'completed',
      result: 'Done',
      completedAt: new Date().toISOString(),
    };
    await expect(service.waitForAgentEvents({ projectId, taskId, timeoutSeconds: 1 })).resolves.toMatchObject({
      timedOut: false,
      events: [{ sessionId, status: 'completed', result: 'Done' }],
    });
  });

  it('keeps broad waits compact while an explicit cursor can recover older completions', async () => {
    const { sessions, service } = setup();
    sessions[0].data = {
      ...sessions[0].data,
      status: 'completed',
      completedAt: new Date(Date.now() - 86400000).toISOString(),
    };
    await expect(service.waitForAgentEvents({ projectId, timeoutSeconds: 1 })).resolves.toMatchObject({
      timedOut: true,
      events: [],
    });
    await expect(
      service.waitForAgentEvents({ projectId, after: new Date(Date.now() - 2 * 86400000).toISOString() }),
    ).resolves.toMatchObject({ timedOut: false, events: [{ sessionId }] });
  });

  it('wakes on a significant App Server event and times out without one', async () => {
    const { sessions, service, codex } = setup();
    await service.onModuleInit();
    const waiting = service.waitForAgentEvents({ projectId, taskId, timeoutSeconds: 1 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    sessions[0].data = { ...sessions[0].data, status: 'failed', completedAt: new Date().toISOString() };
    codex.events.emit('notification', { method: 'turn/error' });
    await expect(waiting).resolves.toMatchObject({ timedOut: false, events: [{ status: 'failed' }] });
    sessions[0].data.status = 'running';
    await expect(service.waitForAgentEvents({ projectId, taskId, timeoutSeconds: 1 })).resolves.toMatchObject({
      timedOut: true,
      events: [],
    });
  });

  it('reports a completed follow-up turn even after the assignment has an orchestrator outcome', async () => {
    const { sessions, subtasks, service, codex } = setup();
    subtasks[0].data.orchestratorOutcome = { status: 'completed' };
    sessions[0].data = {
      ...sessions[0].data,
      phase: 'execution',
      turnId: 'turn-2',
      completedTurnId: 'turn-1',
      followUpTurnId: 'turn-2',
    };
    await service.onModuleInit();
    const waiting = service.waitForAgentEvents({ projectId, taskId, sessionIds: [sessionId], timeoutSeconds: 1 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    sessions[0].data = {
      ...sessions[0].data,
      status: 'completed',
      completedTurnId: 'turn-2',
      completedAt: new Date().toISOString(),
      result: 'Follow-up done',
    };
    codex.events.emit('notification', { method: 'turn/completed' });
    await expect(waiting).resolves.toMatchObject({
      timedOut: false,
      events: [{ sessionId, status: 'completed', result: 'Follow-up done' }],
    });
  });

  it('lets an explicit cursor recover a completed execution turn after its outcome was recorded', async () => {
    const { sessions, subtasks, service } = setup();
    subtasks[0].data.orchestratorOutcome = { status: 'completed' };
    sessions[0].data = {
      ...sessions[0].data,
      phase: 'execution',
      status: 'completed',
      completedAt: new Date().toISOString(),
    };
    await expect(
      service.waitForAgentEvents({
        projectId,
        taskId,
        sessionIds: [sessionId],
        after: new Date(Date.now() - 1000).toISOString(),
      }),
    ).resolves.toMatchObject({ timedOut: false, events: [{ sessionId, status: 'completed' }] });
  });

  it('reports a failed status read as an error so the caller can fall back to status tools', async () => {
    const { service, codex, records } = setup();
    await service.onModuleInit();
    const waiting = service.waitForAgentEvents({ projectId, taskId, timeoutSeconds: 1 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    records.list.mockRejectedValueOnce(new Error('database unavailable'));
    codex.events.emit('notification', { method: 'turn/error' });
    await expect(waiting).rejects.toThrow('database unavailable');
  });

  it('lets independent projects wait concurrently without cross-project events', async () => {
    const { sessions, service, codex } = setup();
    await service.onModuleInit();
    const first = service.waitForAgentEvents({ projectId, timeoutSeconds: 1 });
    const second = service.waitForAgentEvents({ projectId: secondProjectId, timeoutSeconds: 1 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    sessions[0].data = { ...sessions[0].data, status: 'completed', completedAt: new Date().toISOString() };
    codex.events.emit('notification', { method: 'turn/completed' });
    await expect(first).resolves.toMatchObject({ timedOut: false, events: [{ projectId }] });
    await expect(second).resolves.toMatchObject({ timedOut: true, events: [] });
  });
});
