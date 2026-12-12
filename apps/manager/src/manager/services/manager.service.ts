import { validReleaseOperations } from '../../tasks/types/release-operation.type';
import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import { ManagerRecord } from '../entities/manager-record.entity';
import { CodexAppServerService } from '../../integrations/codex/services/codex-app-server.service';
import { ManagerRecordPolicyService } from './manager-record-policy.service';
import { ManagerProjectDeletionService } from './manager-project-deletion.service';

// Provides shared record persistence and task/profile reads to domain services.
@Injectable()
export class ManagerService {
  constructor(
    @InjectRepository(ManagerRecord) private readonly records: Repository<ManagerRecord>,
    @Optional() private readonly codex?: CodexAppServerService,
    @Optional() policy?: ManagerRecordPolicyService,
    @Optional() projectDeletion?: ManagerProjectDeletionService,
  ) {
    this.policy = policy || new ManagerRecordPolicyService(records, codex);
    this.projectDeletion = projectDeletion || new ManagerProjectDeletionService(records, codex);
  }

  private readonly policy: ManagerRecordPolicyService;
  private readonly projectDeletion: ManagerProjectDeletionService;

  list(kind?: string, projectId?: string) {
    return this.records.find({
      where: { ...(kind ? { kind } : {}), ...(projectId ? { projectId } : {}) },
      order: { createdAt: 'DESC' },
    });
  }

  findSessionByThreadId(threadId: string) {
    return this.records
      .createQueryBuilder('record')
      .where('record.kind = :kind', { kind: 'session' })
      .andWhere("JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.threadId')) = :threadId", { threadId })
      .getOne();
  }

  listActiveSessions(limit = 1000) {
    return this.records
      .createQueryBuilder('record')
      .where('record.kind = :kind', { kind: 'session' })
      .andWhere("JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.status')) IN (:...statuses)", {
        statuses: ['starting', 'running', 'waiting_for_user'],
      })
      .take(limit)
      .getMany();
  }

  listTaskSessions(taskId: string, projectId?: string, limit = 500, phase?: string) {
    const query = this.records
      .createQueryBuilder('record')
      .where('record.kind = :kind', { kind: 'session' })
      .andWhere("JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.taskId')) = :taskId", { taskId });
    if (projectId) query.andWhere('record.projectId = :projectId', { projectId });
    if (phase) query.andWhere("JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.phase')) = :phase", { phase });
    return query.take(limit).getMany();
  }

  listTaskMessages(taskId: string) {
    return this.records
      .createQueryBuilder('record')
      .where('record.kind = :kind', { kind: 'agent-message' })
      .andWhere("JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.taskId')) = :taskId", { taskId })
      .andWhere("COALESCE(JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.kind')), '') <> 'delta'")
      .orderBy('record.createdAt', 'ASC')
      .getMany();
  }

  listPendingQuestions(projectId: string) {
    return this.records
      .createQueryBuilder('record')
      .where('record.kind = :kind', { kind: 'agent-message' })
      .andWhere('record.projectId = :projectId', { projectId })
      .andWhere("JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.kind')) = 'question'")
      .andWhere("JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.status')) = 'pending'")
      .getMany();
  }

  async searchTasks(input: {
    projectId: string;
    query?: string;
    applicationId?: string;
    status?: string;
    limit?: number;
  }) {
    // Search task JSON and related assignment records within one project.
    const project = await this.get(input.projectId);
    if (project.kind !== 'project') throw new BadRequestException('projectId must identify a project');
    const query = this.records
      .createQueryBuilder('record')
      .where('record.kind = :kind', { kind: 'task' })
      .andWhere('record.projectId = :projectId', { projectId: input.projectId });
    if (input.status)
      query.andWhere("JSON_UNQUOTE(JSON_EXTRACT(record.data, '$.status')) = :status", { status: input.status });
    if (input.applicationId)
      query.andWhere(
        `(
      CAST(JSON_EXTRACT(record.data, '$.approvedPlan.steps') AS CHAR) LIKE :applicationId
      OR EXISTS (SELECT 1 FROM manager_records work WHERE work.kind = 'subtask'
        AND JSON_UNQUOTE(JSON_EXTRACT(work.data, '$.taskId')) = record.id
        AND JSON_UNQUOTE(JSON_EXTRACT(work.data, '$.applicationId')) = :exactApplicationId)
    )`,
        { applicationId: `%${input.applicationId}%`, exactApplicationId: input.applicationId },
      );
    if (input.query?.trim()) {
      const escaped = input.query.trim().replace(/[\\%_]/g, '\\$&');
      query.andWhere(
        `(
        record.name LIKE :search OR CAST(record.data AS CHAR) LIKE :search
        OR EXISTS (SELECT 1 FROM manager_records work WHERE work.kind = 'subtask'
          AND JSON_UNQUOTE(JSON_EXTRACT(work.data, '$.taskId')) = record.id
          AND CAST(work.data AS CHAR) LIKE :search)
      )`,
        { search: `%${escaped}%` },
      );
    }
    const rows = await query
      .orderBy('record.createdAt', 'DESC')
      .take(input.limit || 20)
      .getMany();
    return rows.map((row) => ({
      taskId: row.id,
      projectId: row.projectId,
      title: row.name,
      status: row.data.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      outcome: String(row.data.statusDecision || row.data.results?.at(-1)?.summary || '').slice(0, 500),
    }));
  }

  async databaseStatus() {
    try {
      await this.records.count();
      return { connected: true as const };
    } catch (error) {
      return { connected: false as const, reason: error instanceof Error ? error.message : 'MySQL query failed' };
    }
  }

  async get(id: string) {
    const row = await this.records.findOneBy({ id });
    if (!row) throw new NotFoundException(`Record ${id} not found`);
    return row;
  }

  async create(kind: string, body: Record<string, any>, projectId?: string) {
    this.policy.validateKind(kind);
    const data = { ...body };
    this.policy.assertNoSecrets(data, kind);
    const name = typeof data.name === 'string' ? data.name : null;
    if (kind === 'app' || kind === 'repository') await this.policy.validateLocalPath(data.path, projectId);
    if (kind === 'project' && data.path) await this.policy.validateLocalPath(data.path);
    if (kind === 'repository' && data.remoteUrl) this.policy.validateRemoteUrl(data.remoteUrl);
    const row = this.records.create({ id: randomUUID(), kind, projectId: projectId || null, name, data });
    return this.records.save(row);
  }

  async update(id: string, body: Record<string, any>) {
    const row = await this.get(id);
    if (row.kind === 'agent-profile') throw new BadRequestException('Built-in agent profiles cannot be edited');
    // class-transformer DTO instances contain declared fields with undefined values.
    // Ignore those fields so a partial MCP update cannot erase existing JSON properties.
    const data = {
      ...row.data,
      ...Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined)),
    };
    this.policy.assertNoSecrets(data, row.kind);
    if (['app', 'repository', 'project'].includes(row.kind) && data.path)
      await this.policy.validateLocalPath(data.path, row.projectId || undefined);
    if (row.kind === 'repository' && data.remoteUrl) this.policy.validateRemoteUrl(data.remoteUrl);
    row.data = data;
    row.name = typeof data.name === 'string' ? data.name : row.name;
    return this.records.save(row);
  }

  async updateProfileDefaultModel(role: string, defaultModel: string, defaultReasoningEffort = 'medium') {
    const profile = (await this.list('agent-profile')).find((candidate) => candidate.data.role === role);
    if (!profile) throw new NotFoundException(`Agent profile ${role} not found`);
    profile.data = { ...profile.data, defaultModel, defaultReasoningEffort };
    return this.records.save(profile);
  }

  deleteProjectCascade(projectId: string) {
    return this.projectDeletion.deleteProjectCascade(projectId);
  }

  async saveAnalysis(projectId: string, request: string) {
    if (!request?.trim()) throw new BadRequestException('The original user request is required');
    if (this.policy.containsCredential(request)) {
      throw new BadRequestException('The request appears to contain a credential. Remove secrets and try again.');
    }
    const project = await this.get(projectId);
    if (project.kind !== 'project') throw new BadRequestException('projectId must refer to a project');
    const agents = await this.list('agent-profile');
    return this.create(
      'task',
      {
        name: request.slice(0, 240),
        originalRequest: request,
        status: 'analysis_pending',
        approvedPlan: null,
        draftPlan: null,
        results: [],
        sessions: [],
        profiles: agents.map((a) => a.data.role),
        createdAt: new Date().toISOString(),
      },
      projectId,
    );
  }

  async approvePlan(taskId: string, plan: Record<string, any>) {
    // Persist only explicitly confirmed plans with a selected branch per step.
    const task = await this.get(taskId);
    if (task.kind !== 'task') throw new BadRequestException('taskId must refer to a task');
    if (plan.explicitlyConfirmed !== true)
      throw new BadRequestException(
        'The plan can only be approved after explicit user confirmation (explicitlyConfirmed: true)',
      );
    for (const step of plan.steps || []) {
      if (step.releaseOperations !== undefined && !validReleaseOperations(step.releaseOperations))
        throw new BadRequestException('Invalid releaseOperations scope');
    }
    const missingBranches = (Array.isArray(plan.steps) ? plan.steps : [])
      .map((step: any, index: number) => (!this.isSafeTargetBranch(step?.targetBranch) ? index + 1 : null))
      .filter((index: number | null): index is number => index !== null);
    if (missingBranches.length)
      throw new BadRequestException(
        `Specify targetBranch explicitly for every plan step before approval (steps: ${missingBranches.join(', ')}); ask the user and wait for the answer, do not choose a branch automatically`,
      );
    task.data = { ...task.data, approvedPlan: plan, status: 'approved', approvedAt: new Date().toISOString() };
    return this.records.save(task);
  }

  private isSafeTargetBranch(value: unknown) {
    return (
      typeof value === 'string' &&
      /^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/.test(value) &&
      !value.includes('..') &&
      !value.includes('//') &&
      !value.endsWith('/') &&
      !value.endsWith('.') &&
      !value.includes('@{')
    );
  }

  async saveDraftPlan(taskId: string, plan: Record<string, any>) {
    const task = await this.get(taskId);
    if (task.kind !== 'task') throw new BadRequestException('taskId must refer to a task');
    task.data = { ...task.data, draftPlan: plan, status: 'plan_draft', draftUpdatedAt: new Date().toISOString() };
    return this.records.save(task);
  }

  async updateTask(taskId: string, patch: Record<string, any>) {
    const task = await this.get(taskId);
    if (task.kind !== 'task') throw new BadRequestException('taskId must refer to a task');
    task.data = { ...task.data, ...patch };
    return this.records.save(task);
  }

  async getProjectContext(projectId: string) {
    // Keep drafts out of the context passed to new agent sessions.
    const project = await this.get(projectId);
    if (project.kind !== 'project') throw new BadRequestException('projectId must refer to a project');
    const [instructions, memories, applications, repositories] = await Promise.all([
      this.list('instruction', projectId),
      this.list('memory', projectId),
      this.list('app', projectId),
      this.list('repository', projectId),
    ]);
    return {
      project,
      instructions: instructions.filter((x) => x.data.status === 'confirmed'),
      confirmedMemory: memories.filter((x) => x.data.status === 'confirmed'),
      applications,
      repositories,
    };
  }

  async seedProfiles(
    definitions: Array<{ role: string; instructions: string; version: string; defaultModel?: string }>,
  ) {
    // Refresh file-backed instructions without replacing a user's model choice.
    const existing = await this.list('agent-profile');
    const legacyRoles: Record<string, string[]> = {
      'backend-nestjs': ['backend'],
      'frontend-angular': ['frontend'],
    };
    const claimed = new Set<string>();
    for (const definition of definitions) {
      const profile = existing.find(
        (candidate) =>
          !claimed.has(candidate.id) &&
          (candidate.data.role === definition.role || legacyRoles[definition.role]?.includes(candidate.data.role)),
      );
      const name =
        definition.role === 'backend-nestjs'
          ? 'Backend NestJS'
          : definition.role === 'frontend-angular'
            ? 'Frontend Angular'
            : definition.role;
      const data = {
        ...profile?.data,
        name,
        role: definition.role,
        instructions: definition.instructions,
        version: definition.version,
        defaultModel: profile?.data.defaultModel || definition.defaultModel || null,
        defaultReasoningEffort: profile?.data.defaultReasoningEffort || 'medium',
      };
      if (profile) {
        claimed.add(profile.id);
        profile.name = name;
        profile.projectId = null;
        profile.data = data;
        await this.records.save(profile);
      } else {
        await this.records.save(
          this.records.create({ id: randomUUID(), kind: 'agent-profile', projectId: null, name, data }),
        );
      }
    }
    for (const profile of existing) if (!claimed.has(profile.id)) await this.records.delete(profile.id);
  }
}
