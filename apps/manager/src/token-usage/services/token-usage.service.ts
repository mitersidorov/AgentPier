import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TokenUsageQueryDto } from '../dto/token-usage-query.dto';
import { ManagerService } from '../../manager/services/manager.service';

// Returns compact, filtered aggregates from collected Codex token samples.
@Injectable()
export class TokenUsageService {
  constructor(
    private readonly database: DataSource,
    private readonly records: ManagerService,
  ) {}

  async summary(input: TokenUsageQueryDto) {
    // Apply one filter set to totals, trends, and every breakdown.
    const from = input.from ? new Date(input.from) : new Date(Date.now() - 30 * 86400000);
    const to = input.to ? new Date(input.to) : new Date();
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to)
      throw new BadRequestException('from must be before to');
    const filters = [`sample.observed_at >= ?`, `sample.observed_at <= ?`];
    const params: unknown[] = [from, to];
    for (const [field, value] of [
      ['session.project_id', input.projectId],
      ['session.application_id', input.applicationId],
      ['session.category', input.category],
      ['COALESCE(sample.model, session.model)', input.model],
    ] as Array<[string, string | undefined]>) {
      if (value) {
        if (value === 'unassigned') filters.push(`${field} IS NULL`);
        else {
          filters.push(`${field} = ?`);
          params.push(value);
        }
      }
    }
    if (input.agentRole === 'orchestrator' || input.agentRole === 'other') {
      filters.push('session.category = ?');
      params.push(input.agentRole);
    } else if (input.agentRole) {
      filters.push("session.category = 'managed_agent' AND session.agent_role = ?");
      params.push(input.agentRole);
    }
    const source = `FROM codex_token_samples sample JOIN codex_token_sessions session ON session.session_id = sample.session_id WHERE ${filters.join(' AND ')}`;
    const metrics = `SUM(sample.input_tokens) inputTokens, SUM(sample.cached_input_tokens) cachedInputTokens,
      SUM(sample.output_tokens) outputTokens, SUM(sample.reasoning_tokens) reasoningTokens,
      SUM(sample.total_tokens) totalTokens, COUNT(*) samples`;
    const query = async (select: string, group: string, order: string, limit?: number) => {
      const rows = await this.database.query(
        `SELECT ${select}, ${metrics} ${source} ${group} ${order} ${limit ? `LIMIT ${Math.min(limit, 100)}` : ''}`,
        params,
      );
      return rows.map((row: Record<string, unknown>) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => [
            key,
            ['inputTokens', 'cachedInputTokens', 'outputTokens', 'reasoningTokens', 'totalTokens', 'samples'].includes(
              key,
            ) && value !== null
              ? Number(value)
              : value,
          ]),
        ),
      );
    };
    const bucket = input.bucket || 'day';
    const bucketExpression = {
      hour: "DATE_FORMAT(sample.observed_at, '%Y-%m-%d %H:00:00')",
      day: 'DATE(sample.observed_at)',
      week: 'DATE_SUB(DATE(sample.observed_at), INTERVAL WEEKDAY(sample.observed_at) DAY)',
      month: "DATE_FORMAT(sample.observed_at, '%Y-%m-01')",
    }[bucket];
    const [
      totals,
      categories,
      projects,
      agents,
      models,
      applications,
      sessions,
      timeline,
      projectCategories,
      agentCategories,
    ] = await Promise.all([
      query('1 marker', '', '', 1),
      query('session.category category', 'GROUP BY session.category', 'ORDER BY totalTokens DESC'),
      query(
        'session.project_id projectId',
        'GROUP BY session.project_id',
        'ORDER BY totalTokens DESC',
        input.limit || 20,
      ),
      query(
        'session.agent_role agentRole',
        'GROUP BY session.agent_role',
        'ORDER BY totalTokens DESC',
        input.limit || 20,
      ),
      query(
        'COALESCE(sample.model, session.model) model',
        'GROUP BY COALESCE(sample.model, session.model)',
        'ORDER BY totalTokens DESC',
        input.limit || 20,
      ),
      query(
        'session.application_id applicationId',
        'GROUP BY session.application_id',
        'ORDER BY totalTokens DESC',
        input.limit || 20,
      ),
      query(
        'session.session_id sessionId, session.category category, session.project_id projectId, session.application_id applicationId, session.agent_role agentRole',
        'GROUP BY session.session_id, session.category, session.project_id, session.application_id, session.agent_role',
        'ORDER BY totalTokens DESC',
        input.limit || 20,
      ),
      query(
        `${bucketExpression} day, session.category category`,
        `GROUP BY ${bucketExpression}, session.category`,
        'ORDER BY day ASC',
      ),
      query(
        'session.project_id projectId, session.category category',
        'GROUP BY session.project_id, session.category',
        'ORDER BY totalTokens DESC',
      ),
      query(
        'session.category category, session.agent_role agentRole',
        'GROUP BY session.category, session.agent_role',
        'ORDER BY totalTokens DESC',
      ),
    ]);
    const managedStatuses = new Map<string, string>();
    for (const row of await this.records.list('session')) {
      if (row.data.codexSessionId)
        managedStatuses.set(String(row.data.codexSessionId), String(row.data.status || 'unknown'));
      if (row.data.threadId) managedStatuses.set(String(row.data.threadId), String(row.data.status || 'unknown'));
    }
    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      observedOnly: true,
      totals: totals[0] || {},
      categories,
      projects,
      agents,
      models,
      applications,
      sessions: sessions.map((row) => ({ ...row, status: managedStatuses.get(String(row.sessionId)) || 'unknown' })),
      timeline,
      projectCategories,
      agentCategories,
    };
  }
}
