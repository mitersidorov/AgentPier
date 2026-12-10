import { BadRequestException, Logger } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { CodexAppServerService } from '../../integrations/codex/services/codex-app-server.service';
import { ManagerService } from '../../manager/services/manager.service';
import { WaitAgentEventsDto } from '../../tasks/dto/wait-agent-events.dto';
import { CodexSessionCoordinatorService } from './codex-session-coordinator.service';

// Bridges Codex notifications, persisted session snapshots and MCP event waits.
export class AgentEventService {
  private readonly logger = new Logger(AgentEventService.name);
  readonly significantEvents = new EventEmitter().setMaxListeners(0);
  constructor(
    private readonly records: ManagerService,
    private readonly codex: CodexAppServerService,
    private readonly sessionCoordinator: CodexSessionCoordinatorService,
    private readonly handleCodexEvent: (event: any) => Promise<void>,
    private readonly errorMessage: (error: unknown) => string,
  ) {}

  private async requireTask(id: string) {
    const task = await this.records.get(id);
    if (task.kind !== 'task') throw new BadRequestException('taskId must refer to a task');
    return task;
  }

  async reconcileDetachedSessions() {
    // Compare saved active sessions with actual App Server turns after restart.
    try {
      for (const session of await this.records.listActiveSessions()) {
        const { threadId, turnId } = session.data;
        if (!threadId) continue;
        try {
          const turn = turnId
            ? await this.codex.readTurn(String(threadId), String(turnId))
            : await this.codex.readLatestTurn(String(threadId));
          if (!turn && session.data.status === 'starting') {
            await this.sessionCoordinator.updateSession(session.id, {
              ...session.data,
              status: 'unknown',
              reconnectReason: 'No Codex turn was found after Manager restarted',
            });
            continue;
          }
          if (turn && !turnId) await this.sessionCoordinator.attachTurn(session.id, String(turn.id));
          if (turn?.status === 'inProgress') {
            await this.sessionCoordinator.updateSession(session.id, {
              ...session.data,
              turnId: turn.id,
              status: 'running',
              attached: true,
            });
            continue;
          }
          if (!turn || !['completed', 'interrupted', 'failed'].includes(turn.status)) continue;
          await this.handleCodexEvent({
            method: turn.status === 'failed' ? 'turn/error' : 'turn/completed',
            params: { threadId, turn },
          });
          this.significantEvents.emit('change');
        } catch (error) {
          this.logger.warn(`Could not reconcile saved session ${session.id}: ${this.errorMessage(error)}`);
        }
      }
    } catch (error) {
      this.logger.warn(`Could not scan saved sessions: ${this.errorMessage(error)}`);
    }
  }

  handleNotification(event: any) {
    // Wake waiters after processing a significant notification.
    void this.handleCodexEvent(event)
      .then(() => {
        if (['turn/completed', 'turn/error', 'item/tool/requestUserInput'].includes(event.method))
          this.significantEvents.emit('change');
      })
      .catch(() => this.logger.error('Failed to process a Codex app-server notification'));
  }

  async waitForAgentEvents(input: WaitAgentEventsDto) {
    // Read persisted state before and after subscription to cover the race boundary.
    // A broad project wait should only surface recent activity. Older unfinished
    // assignments remain available through status/history or an explicit cursor.
    const defaultAfter = Date.now() - 300000;
    const project = await this.records.get(input.projectId);
    if (project.kind !== 'project') throw new BadRequestException('projectId must identify a project');
    if (input.taskId) {
      const task = await this.requireTask(input.taskId);
      if (task.projectId !== input.projectId) throw new BadRequestException('taskId does not belong to projectId');
    }
    const snapshot = async () => {
      const [sessions, subtasks, messages] = await Promise.all([
        this.records.list('session', input.projectId),
        this.records.list('subtask', input.projectId),
        this.records.list('agent-message', input.projectId),
      ]);
      const owned = new Set(
        subtasks.filter((row) => row.data.taskId === input.taskId || !input.taskId).map((row) => row.id),
      );
      const pending = new Map(
        subtasks.filter((row) => owned.has(row.id) && !row.data.orchestratorOutcome).map((row) => [row.id, row]),
      );
      const after = input.after ? Date.parse(input.after) : input.taskId || input.sessionIds?.length ? 0 : defaultAfter;
      const selected = input.sessionIds?.length ? new Set(input.sessionIds) : null;
      return sessions
        .filter(
          (session) =>
            (!input.taskId || session.data.taskId === input.taskId) && (!selected || selected.has(session.id)),
        )
        .flatMap((session) => {
          const question = messages.find(
            (row) => row.data.sessionId === session.id && row.data.kind === 'question' && row.data.status === 'pending',
          );
          const status = String(session.data.status || 'unknown');
          const terminal = ['completed', 'failed', 'cancelled'].includes(status);
          const completedAt = Date.parse(session.data.completedAt || 0);
          const recentFollowUp = Boolean(
            session.data.followUpTurnId &&
            session.data.completedTurnId === session.data.followUpTurnId &&
            Date.now() - completedAt < 300000,
          );
          const unreviewed =
            session.data.phase === 'execution'
              ? pending.has(session.data.subtaskId) || Boolean(input.after) || recentFollowUp
              : Boolean(input.after) || Date.now() - completedAt < 300000;
          const time = question?.data.createdAt || session.data.completedAt || session.updatedAt;
          if (!question && (!terminal || !unreviewed || (after && Date.parse(time) <= after))) return [];
          return [
            {
              type: question ? 'question' : 'turn_finished',
              projectId: input.projectId,
              taskId: session.data.taskId,
              sessionId: session.id,
              subtaskId: session.data.subtaskId || null,
              profile: session.data.profile,
              status: question ? 'waiting_for_user' : status,
              at: time,
              ...(question
                ? { messageId: question.id }
                : { result: String(session.data.result || '').slice(0, 500), error: session.data.error || null }),
            },
          ];
        })
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
        .slice(0, 10);
    };
    const immediate = await snapshot();
    if (immediate.length) return { events: immediate, timedOut: false, observedAt: new Date().toISOString() };
    const timeoutMs = (input.timeoutSeconds || 30) * 1000;
    return new Promise<{ events: any[]; timedOut: boolean; observedAt: string }>((resolve, reject) => {
      let settled = false;
      let checking = false;
      const finish = (events: any[], timedOut: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.significantEvents.off('change', check);
        resolve({ events, timedOut, observedAt: new Date().toISOString() });
      };
      const fail = (error: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.significantEvents.off('change', check);
        reject(error);
      };
      const check = () => {
        if (settled || checking) return;
        checking = true;
        void snapshot()
          .then((events) => {
            if (events.length) finish(events, false);
          })
          .catch(fail)
          .finally(() => {
            checking = false;
          });
      };
      const timer = setTimeout(() => finish([], true), timeoutMs);
      this.significantEvents.on('change', check);
      check(); // Subscribe before checking again so an event at the boundary is not missed.
    });
  }
}
