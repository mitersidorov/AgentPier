import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { CodexAppServerService } from '../../integrations/codex/services/codex-app-server.service';
import { ManagerRecord } from '../entities/manager-record.entity';

// Stops verified active turns before removing a project's records transactionally.
@Injectable()
export class ManagerProjectDeletionService {
  constructor(
    @InjectRepository(ManagerRecord) private readonly records: Repository<ManagerRecord>,
    @Optional() private readonly codex?: CodexAppServerService,
  ) {}

  private async get(id: string) {
    const row = await this.records.findOneBy({ id });
    if (!row) throw new NotFoundException(`Record ${id} not found`);
    return row;
  }

  private list(projectId: string) {
    return this.records.find({ where: { projectId }, order: { createdAt: 'DESC' } });
  }

  private async updateTask(id: string, patch: Record<string, any>) {
    const task = await this.get(id);
    if (task.kind !== 'task') throw new BadRequestException('taskId must refer to a task');
    task.data = { ...task.data, ...patch };
    return this.records.save(task);
  }

  async deleteProjectCascade(projectId: string) {
    // External turns must stop before the database transaction can remove records.
    const project = await this.get(projectId);
    if (project.kind !== 'project') throw new BadRequestException('projectId must refer to a project');
    await this.stopProjectTurns(projectId);
    return this.records.manager.transaction(async (transaction) => {
      const records = transaction.getRepository(ManagerRecord);
      const project = await records.findOneBy({ id: projectId });
      if (!project) throw new NotFoundException(`Record ${projectId} not found`);
      if (project.kind !== 'project') throw new BadRequestException('projectId must refer to a project');

      const dependents = await records.delete({ projectId, kind: Not(In(['project', 'agent-profile'])) });
      const deletedProject = await records.delete({ id: projectId, kind: 'project' });
      return {
        deleted: true,
        projectId,
        deletedRecords: (dependents.affected || 0) + (deletedProject.affected || 0),
      };
    });
  }

  private async stopProjectTurns(projectId: string) {
    // Refuse deletion when an active task has no verifiable thread and turn.
    const owned = await this.list(projectId);
    const activeStatuses = ['analysis_running', 'executing', 'execution_running', 'running', 'waiting_for_user'];
    const tasks = owned.filter((row) => row.kind === 'task' && activeStatuses.includes(row.data.status));
    const sessions = owned.filter((row) => row.kind === 'session');
    const candidates = sessions.filter(
      (row) =>
        activeStatuses.includes(row.data.status) ||
        tasks.some((task) => task.id === row.data.taskId) ||
        (row.data.turnId && row.data.status !== 'completed'),
    );
    if (tasks.some((task) => !sessions.some((session) => session.data.taskId === task.id)))
      throw new BadRequestException('Cannot delete project: active task has no verifiable session');
    if (candidates.some((session) => !session.data.threadId || !session.data.turnId))
      throw new BadRequestException('Cannot delete project: active session has no verifiable turn');
    if (!candidates.length) return;
    if (!this.codex) throw new BadRequestException('Cannot delete project: Codex app-server is unavailable');
    // Stop scheduling dependent work, but retain every record until external termination is confirmed.
    for (const task of tasks)
      await this.updateTask(task.id, { status: 'cancelled', cancelledAt: new Date().toISOString() });
    const verified = new Set<string>();
    for (const session of candidates) {
      const key = `${session.data.threadId}:${session.data.turnId}`;
      if (verified.has(key)) continue;
      await this.codex.stopTurnAndWait(session.data.threadId, session.data.turnId);
      verified.add(key);
    }
  }
}
