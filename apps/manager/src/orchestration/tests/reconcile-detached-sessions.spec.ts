import { EventEmitter } from 'node:events';
import { TaskOrchestratorService } from '../services/task-orchestrator.service';

describe('detached session recovery', () => {
  it('preserves an outcome already accepted by the orchestrator', async () => {
    const records = {
      get: jest.fn(async () => ({
        id: 'subtask-1',
        data: { status: 'completed', orchestratorOutcome: { text: 'Accepted' } },
      })),
      update: jest.fn(),
    };
    const coordinator = {
      handleEvent: jest.fn(async () => ({
        session: { data: { phase: 'execution', subtaskId: 'subtask-1' } },
        terminal: { turn: { status: 'failed' } },
      })),
    };
    const service = new TaskOrchestratorService(records as any, {} as any, {} as any, {} as any, coordinator as any);
    await (service as any).handleCodexEvent({ method: 'turn/error' });
    expect(records.update).not.toHaveBeenCalled();
  });

  it('reconciles terminal turns while leaving an in-progress turn untouched', async () => {
    const sessions = ['failed', 'interrupted', 'inProgress'].map((status, index) => ({
      id: `session-${index}`,
      data: { threadId: `thread-${index}`, turnId: `turn-${index}`, status: 'running' },
    }));
    const records = { listActiveSessions: jest.fn(async () => sessions) };
    const codex = {
      events: new EventEmitter(),
      readTurn: jest.fn(async (_threadId: string, turnId: string) => ({
        id: turnId,
        status: ['failed', 'interrupted', 'inProgress'][Number(turnId.at(-1))],
      })),
    };
    const coordinator = { handleEvent: jest.fn(), updateSession: jest.fn() };
    const service = new TaskOrchestratorService(records as any, {} as any, codex as any, {} as any, coordinator as any);
    const handleEvent = jest.spyOn(service as any, 'handleCodexEvent').mockResolvedValue(null);
    const onChange = jest.fn();
    (service as any).significantEvents.on('change', onChange);

    await (service as any).reconcileDetachedSessions();

    expect(handleEvent).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(handleEvent).toHaveBeenNthCalledWith(1, {
      method: 'turn/error',
      params: { threadId: 'thread-0', turn: { id: 'turn-0', status: 'failed' } },
    });
    expect(handleEvent).toHaveBeenNthCalledWith(2, {
      method: 'turn/completed',
      params: { threadId: 'thread-1', turn: { id: 'turn-1', status: 'interrupted' } },
    });
    expect(coordinator.updateSession).toHaveBeenCalledWith('session-2', {
      ...sessions[2].data,
      attached: true,
    });
  });

  it('recovers a turn created before its id was saved', async () => {
    const session = { id: 'session-1', data: { threadId: 'thread-1', status: 'starting' } };
    const records = { listActiveSessions: jest.fn(async () => [session]) };
    const codex = {
      events: new EventEmitter(),
      readLatestTurn: jest.fn(async () => ({ id: 'turn-1', status: 'inProgress' })),
    };
    const coordinator = { handleEvent: jest.fn(), attachTurn: jest.fn(), updateSession: jest.fn() };
    const service = new TaskOrchestratorService(records as any, {} as any, codex as any, {} as any, coordinator as any);

    await (service as any).reconcileDetachedSessions();

    expect(coordinator.attachTurn).toHaveBeenCalledWith('session-1', 'turn-1');
    expect(coordinator.updateSession).toHaveBeenCalledWith('session-1', {
      ...session.data,
      turnId: 'turn-1',
      status: 'running',
      attached: true,
    });
  });

  it('marks a starting session without a Codex turn as unknown', async () => {
    const session = { id: 'session-1', data: { threadId: 'thread-1', status: 'starting' } };
    const records = { listActiveSessions: jest.fn(async () => [session]) };
    const codex = { events: new EventEmitter(), readLatestTurn: jest.fn(async () => undefined) };
    const coordinator = { handleEvent: jest.fn(), updateSession: jest.fn() };
    const service = new TaskOrchestratorService(records as any, {} as any, codex as any, {} as any, coordinator as any);

    await (service as any).reconcileDetachedSessions();

    expect(coordinator.updateSession).toHaveBeenCalledWith('session-1', {
      ...session.data,
      status: 'unknown',
      reconnectReason: 'No Codex turn was found after Manager restarted',
    });
  });
});
