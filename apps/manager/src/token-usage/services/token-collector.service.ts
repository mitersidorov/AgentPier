import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { ManagerService } from '../../manager/services/manager.service';
import { CodexTokenCursor } from '../entities/codex-token-cursor.entity';
import { CodexTokenSample } from '../entities/codex-token-sample.entity';
import { CodexTokenSession } from '../entities/codex-token-session.entity';

type Usage = {
  inputTokens?: number;
  cachedInputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  totalTokens?: number;
};
type FileContext = {
  sessionId?: string;
  originator?: string;
  model?: string;
  effort?: string;
  usesAgentPier: boolean;
  projectIds: Set<string>;
};
const fields = ['inputTokens', 'cachedInputTokens', 'outputTokens', 'reasoningTokens', 'totalTokens'] as const;

// Reads Codex JSONL journals independently of managed task execution.
@Injectable()
export class TokenCollectorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TokenCollectorService.name);
  private readonly paths = (process.env.CODEX_LOG_PATHS || '/codex-logs/sessions')
    .split(',')
    .map((path) => path.trim())
    .filter(Boolean);
  private readonly intervalMs = Math.max(10000, Number(process.env.CODEX_TOKEN_SCAN_INTERVAL_MS) || 60000);
  private timer?: NodeJS.Timeout;
  private scanning = false;

  constructor(
    private readonly database: DataSource,
    private readonly records: ManagerService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.scanOnce(), this.intervalMs);
    this.timer.unref();
    setImmediate(() => void this.scanOnce());
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async scanOnce() {
    // Scan journals independently; a bad file must not block agent execution.
    if (this.scanning) return;
    this.scanning = true;
    try {
      const managed = new Map<string, any>();
      for (const row of await this.records.list('session')) {
        if (row.data.codexSessionId) managed.set(String(row.data.codexSessionId), row);
        if (row.data.threadId) managed.set(String(row.data.threadId), row);
      }
      const files = (await Promise.all(this.paths.map((path) => this.findJournals(path)))).flat();
      const dated = (
        await Promise.all(
          files.map(async (path) => {
            try {
              return { path, time: await this.journalStart(path) };
            } catch {
              this.logger.warn(`Token journal disappeared before scan: ${path}`);
              return null;
            }
          }),
        )
      ).filter((file): file is { path: string; time: number } => file !== null);
      for (const file of dated.sort((a, b) => a.time - b.time)) {
        try {
          await this.scanFile(file.path, managed);
        } catch (error) {
          this.logger.warn(
            `Token journal unavailable: ${file.path}: ${error instanceof Error ? error.message : 'unknown error'}`,
          );
        }
      }
      await this.reconcileManaged(managed);
    } catch (error) {
      this.logger.warn(`Token collection failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    } finally {
      this.scanning = false;
    }
  }

  private async findJournals(root: string): Promise<string[]> {
    let entries;
    try {
      entries = await readdir(root, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        this.logger.warn(`Token log directory unavailable: ${root}`);
      return [];
    }
    const nested = await Promise.all(
      entries.map((entry) =>
        entry.isDirectory()
          ? this.findJournals(join(root, entry.name))
          : Promise.resolve(entry.isFile() && entry.name.endsWith('.jsonl') ? [join(root, entry.name)] : []),
      ),
    );
    return nested.flat();
  }

  private async journalStart(path: string) {
    const handle = await open(path, 'r');
    try {
      const buffer = Buffer.alloc(8192);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      const newline = buffer.subarray(0, bytesRead).indexOf(10);
      if (newline >= 0) {
        try {
          const time = Date.parse(JSON.parse(buffer.subarray(0, newline).toString('utf8')).timestamp);
          if (Number.isFinite(time)) return time;
        } catch {
          /* Fall back to the file modification time. */
        }
      }
      return (await handle.stat()).mtimeMs;
    } finally {
      await handle.close();
    }
  }

  private async scanFile(path: string, managed: Map<string, any>) {
    // Persist byte offsets only through complete JSONL lines so partial writes can resume.
    const hash = createHash('sha256').update(path).digest('hex');
    const cursors = this.database.getRepository(CodexTokenCursor);
    const saved = await cursors.findOneBy({ pathHash: hash });
    const size = (await stat(path)).size;
    let offset = saved && Number(saved.byteOffset) <= size ? Number(saved.byteOffset) : 0;
    if (offset === size) return;
    const context: FileContext = { usesAgentPier: false, projectIds: new Set() };
    // A resumed file needs its metadata without rereading dialogue bodies.
    if (offset) {
      await this.readMetadataPrefix(path, context);
      if (context.sessionId) {
        const current = await this.database
          .getRepository(CodexTokenSession)
          .findOneBy({ sessionId: context.sessionId });
        context.model = current?.model || undefined;
        context.effort = current?.effort || undefined;
      }
    }
    let pending = Buffer.alloc(0);
    const stream = createReadStream(path, { start: offset });
    for await (const chunk of stream) {
      pending = Buffer.concat([pending, chunk as Buffer]);
      let newline;
      while ((newline = pending.indexOf(10)) >= 0) {
        const line = pending.subarray(0, newline);
        pending = pending.subarray(newline + 1);
        const nextOffset = offset + newline + 1;
        let entry: any;
        try {
          entry = JSON.parse(line.toString('utf8'));
        } catch {
          this.logger.warn('Skipped malformed token journal entry');
          offset = nextOffset;
          continue;
        }
        await this.handleEntry(entry, context, managed);
        offset = nextOffset;
      }
    }
    if (context.sessionId) await this.updateMetadata(context, managed);
    await cursors.save({ pathHash: hash, path, byteOffset: String(offset) });
  }

  private async readMetadataPrefix(path: string, context: FileContext) {
    const stream = createReadStream(path, { start: 0, end: 65535 });
    let data = '';
    for await (const chunk of stream) data += (chunk as Buffer).toString('utf8');
    for (const line of data.split('\n')) {
      try {
        const entry = JSON.parse(line);
        if (entry.type === 'session_meta') this.applyMetadata(entry.payload, context);
      } catch {
        /* An incomplete prefix line contains no reliable metadata. */
      }
    }
  }

  private async handleEntry(entry: any, context: FileContext, managed: Map<string, any>) {
    // Extract only session metadata, AgentPier use, and cumulative token counters.
    if (!entry || typeof entry !== 'object') return;
    const payload = entry.payload || {};
    if (entry.type === 'session_meta') this.applyMetadata(payload, context);
    if (entry.type === 'turn_context') this.applyTurnContext(payload, context);
    if (entry.type === 'response_item' && ['custom_tool_call', 'function_call'].includes(payload.type)) {
      const call = String(payload.input || payload.arguments || '');
      if (/mcp__agentpier(?:__|\b)/.test(call)) {
        context.usesAgentPier = true;
        for (const match of call.matchAll(/projectId["'\s:]+([0-9a-f]{8}-[0-9a-f-]{27,})/gi))
          context.projectIds.add(match[1]);
      }
    }
    if (entry.type !== 'event_msg' || payload.type !== 'token_count' || !context.sessionId) return;
    const raw = payload.info?.total_token_usage || {};
    const usage: Usage = {
      inputTokens: this.counter(raw.input_tokens),
      cachedInputTokens: this.counter(raw.cached_input_tokens),
      outputTokens: this.counter(raw.output_tokens),
      reasoningTokens: this.counter(raw.reasoning_output_tokens),
      totalTokens: this.counter(raw.total_tokens),
    };
    const at = new Date(entry.timestamp);
    if (Number.isNaN(at.getTime())) return;
    await this.persistUsage(context, managed, usage, at);
  }

  private applyMetadata(payload: any, context: FileContext) {
    if (typeof payload?.id === 'string') context.sessionId = payload.id;
    if (typeof payload?.originator === 'string') context.originator = payload.originator;
  }

  private applyTurnContext(payload: any, context: FileContext) {
    if (typeof payload?.model === 'string') context.model = payload.model;
    if (typeof payload?.effort === 'string') context.effort = payload.effort;
  }

  private counter(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  }

  private category(context: FileContext, managed: Map<string, any>, previous?: CodexTokenSession | null) {
    // Attribute a session only when saved links or journal evidence identify its role.
    if (managed.has(context.sessionId || '') || context.originator === 'agentpier-manager') return 'managed_agent';
    if (context.originator === 'Codex Desktop' && (context.usesAgentPier || previous?.category === 'orchestrator'))
      return 'orchestrator';
    return 'other';
  }

  private async persistUsage(context: FileContext, managed: Map<string, any>, raw: Usage, observedAt: Date) {
    // Lock the session counter and save only positive deltas to avoid double counting.
    await this.database.transaction(async (manager) => {
      const sessions = manager.getRepository(CodexTokenSession);
      const samples = manager.getRepository(CodexTokenSample);
      const previous = await sessions.findOne({
        where: { sessionId: context.sessionId! },
        lock: { mode: 'pessimistic_write' },
      });
      const row =
        previous ||
        sessions.create({
          sessionId: context.sessionId!,
          category: this.category(context, managed),
          projectId: null,
          applicationId: null,
          agentRole: null,
          model: null,
          effort: null,
          originator: null,
          observedProjectIds: null,
          inputTokens: null,
          cachedInputTokens: null,
          outputTokens: null,
          reasoningTokens: null,
          totalTokens: null,
        });
      const delta: Usage = {};
      for (const field of fields) {
        const value = raw[field];
        if (value === undefined) continue;
        const prior = row[field] === null ? 0 : Number(row[field]);
        if (value > prior) {
          delta[field] = value - prior;
          row[field] = String(value);
        }
      }
      row.model = context.model || row.model;
      row.effort = context.effort || row.effort;
      row.originator = context.originator || row.originator;
      if (this.category(context, managed, previous) === 'managed_agent') {
        const linked = managed.get(context.sessionId!);
        row.category = 'managed_agent';
        row.projectId = linked?.projectId || row.projectId;
        row.applicationId = linked?.data.applicationId || row.applicationId;
        row.agentRole = linked?.data.profile || row.agentRole;
      }
      await sessions.save(row);
      if (Object.values(delta).some((value) => value && value > 0)) {
        await samples.insert({
          sessionId: context.sessionId!,
          observedAt,
          model: context.model || null,
          inputTokens: delta.inputTokens === undefined ? null : String(delta.inputTokens),
          cachedInputTokens: delta.cachedInputTokens === undefined ? null : String(delta.cachedInputTokens),
          outputTokens: delta.outputTokens === undefined ? null : String(delta.outputTokens),
          reasoningTokens: delta.reasoningTokens === undefined ? null : String(delta.reasoningTokens),
          totalTokens: delta.totalTokens === undefined ? null : String(delta.totalTokens),
        });
      }
    });
  }

  private async updateMetadata(context: FileContext, managed: Map<string, any>) {
    // Preserve uncertain project ownership instead of distributing usage heuristically.
    const sessions = this.database.getRepository(CodexTokenSession);
    const row = await sessions.findOneBy({ sessionId: context.sessionId! });
    if (!row) return;
    row.category = this.category(context, managed, row);
    const linked = managed.get(context.sessionId!);
    if (linked) {
      row.projectId = linked.projectId || null;
      row.applicationId = linked.data.applicationId || null;
      row.agentRole = linked.data.profile || null;
    } else if (row.category === 'orchestrator') {
      const observed = new Set([...(row.observedProjectIds || []), ...context.projectIds]);
      row.observedProjectIds = [...observed];
      row.projectId = observed.size === 1 ? [...observed][0] : null;
    }
    row.model = context.model || row.model;
    row.effort = context.effort || row.effort;
    await sessions.save(row);
  }

  private async reconcileManaged(managed: Map<string, any>) {
    const sessions = this.database.getRepository(CodexTokenSession);
    for (const [id, linked] of managed) {
      const row = await sessions.findOneBy({ sessionId: id });
      if (
        !row ||
        (row.category === 'managed_agent' &&
          row.projectId === linked.projectId &&
          row.applicationId === (linked.data.applicationId || null) &&
          row.agentRole === (linked.data.profile || null))
      )
        continue;
      row.category = 'managed_agent';
      row.projectId = linked.projectId || null;
      row.applicationId = linked.data.applicationId || null;
      row.agentRole = linked.data.profile || null;
      await sessions.save(row);
    }
  }
}
