import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isAbsolute, relative, resolve } from 'node:path';
import { Repository } from 'typeorm';
import { CodexAppServerService } from '../../integrations/codex/services/codex-app-server.service';
import { ManagerRecord } from '../entities/manager-record.entity';

// Validates Manager record data and host paths before persistence.
@Injectable()
export class ManagerRecordPolicyService {
  constructor(
    @InjectRepository(ManagerRecord) private readonly records: Repository<ManagerRecord>,
    @Optional() private readonly codex?: CodexAppServerService,
  ) {}

  private async getProject(id: string) {
    const row = await this.records.findOneBy({ id });
    if (!row) throw new NotFoundException(`Record ${id} not found`);
    return row;
  }

  validateKind(kind: string) {
    const allowed = [
      'project',
      'app',
      'repository',
      'task',
      'instruction',
      'skill',
      'memory',
      'backup',
      'session',
      'subtask',
      'agent-message',
      'agent-event',
    ];
    if (!allowed.includes(kind)) throw new BadRequestException(`Unsupported record kind: ${kind}`);
  }

  validateRemoteUrl(value: unknown) {
    if (
      typeof value !== 'string' ||
      value.length > 2048 ||
      !/^(https?:\/\/|ssh:\/\/|git@[\w.-]+:)[^\s]+$/.test(value)
    ) {
      throw new BadRequestException('remoteUrl must be an HTTPS, SSH or git@ remote URL');
    }
    if (/^https?:\/\/[^/]*@/.test(value))
      throw new BadRequestException('Remote URLs must not contain embedded credentials');
  }

  containsCredential(value: string) {
    return /(\bsk-[A-Za-z0-9_-]{12,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bAKIA[A-Z0-9]{16}\b|\b(?:password|passwd|secret|token|api[_-]?key|authorization)\s*[:=]\s*\S+)/i.test(
      value,
    );
  }

  assertNoSecrets(value: unknown, kind?: string, path: string[] = []): void {
    // Traverse nested JSON because Manager records can store arbitrary data objects.
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      const backupTableName =
        kind === 'backup' &&
        ((path.length === 1 && path[0] === 'tableCounts') ||
          (path.length === 2 && path[0] === 'restore' && path[1] === 'tables'));
      if (!backupTableName && /(password|secret|token|api[_-]?key|credential|private[_-]?key)/i.test(key))
        throw new BadRequestException(`Sensitive field "${key}" cannot be stored in Manager records`);
      if (typeof child === 'string' && this.containsCredential(child))
        throw new BadRequestException('A value resembling a credential cannot be stored in Manager records');
      if (child && typeof child === 'object') this.assertNoSecrets(child, kind, [...path, key]);
    }
  }

  async validateLocalPath(path: unknown, projectId?: string) {
    // Resolve on the host before checking containment in the registered project root.
    if (typeof path !== 'string' || !isAbsolute(path))
      throw new BadRequestException('Local path must be an absolute path');
    const actualPath = await this.resolveHostPath(path);
    if (projectId) {
      const project = await this.getProject(projectId);
      const root = project.data.path;
      if (typeof root !== 'string' || !isAbsolute(root))
        throw new BadRequestException('Register an absolute project path before adding applications');
      const actualRoot = await this.resolveHostPath(root);
      const rel = relative(resolve(actualRoot), resolve(actualPath));
      if (rel.startsWith('..') || isAbsolute(rel))
        throw new BadRequestException('Application path must stay inside the registered project directory');
    }
  }

  private async resolveHostPath(path: string) {
    try {
      return this.codex ? await this.codex.resolveHostPath(path) : resolve(path);
    } catch (error) {
      throw new BadRequestException(
        `Local path must exist and be accessible on the Mac host through Codex app-server: ${error instanceof Error ? error.message : 'path check failed'}`,
      );
    }
  }
}
