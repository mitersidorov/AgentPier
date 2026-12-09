import { copyFile, mkdtemp, mkdir, rm, writeFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { TokenCollectorService } from '../services/token-collector.service';
import { CodexTokenCursor } from '../entities/codex-token-cursor.entity';
import { CodexTokenSession } from '../entities/codex-token-session.entity';

describe('TokenCollectorService journal accounting', () => {
  let root: string;
  const priorPath = process.env.CODEX_LOG_PATHS;
  const sessionId = '00000000-0000-4000-8000-000000000001';
  const line = (payload: any, timestamp: string, type = 'event_msg') =>
    JSON.stringify({ type, timestamp, payload }) + '\n';
  const count = (total: number, timestamp: string) =>
    line(
      {
        type: 'token_count',
        info: {
          total_token_usage: {
            input_tokens: total - 10,
            cached_input_tokens: 20,
            output_tokens: 10,
            reasoning_output_tokens: 2,
            total_tokens: total,
          },
        },
      },
      timestamp,
    );

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'agentpier-token-test-'));
  });
  afterEach(async () => {
    if (priorPath === undefined) delete process.env.CODEX_LOG_PATHS;
    else process.env.CODEX_LOG_PATHS = priorPath;
    await rm(root, { recursive: true, force: true });
  });

  it('handles partial lines, resumes after restart, and ignores an archived duplicate', async () => {
    const active = join(root, 'sessions');
    const archive = join(root, 'archive');
    await mkdir(active);
    await mkdir(archive);
    process.env.CODEX_LOG_PATHS = `${active},${archive}`;
    const path = join(active, 'session.jsonl');
    const partial = count(180, '2026-12-09T12:02:00.000Z');
    await writeFile(
      path,
      line({ id: sessionId, originator: 'Codex Desktop' }, '2026-12-09T12:00:00.000Z', 'session_meta') +
        line(
          { type: 'custom_tool_call', input: 'tools.mcp__agentpier__list_projects({})' },
          '2026-12-09T12:00:05.000Z',
          'response_item',
        ) +
        count(100, '2026-12-09T12:00:10.000Z') +
        count(150, '2026-12-09T12:01:00.000Z') +
        partial.slice(0, -1),
    );
    const sessions = new Map<string, any>();
    const cursors = new Map<string, any>();
    const samples: any[] = [];
    const sessionRepo = {
      findOne: jest.fn(async ({ where }: any) => sessions.get(where.sessionId) || null),
      findOneBy: jest.fn(async ({ sessionId }: any) => sessions.get(sessionId) || null),
      create: jest.fn((value: any) => value),
      save: jest.fn(async (value: any) => {
        sessions.set(value.sessionId, value);
        return value;
      }),
    };
    const cursorRepo = {
      findOneBy: jest.fn(async ({ pathHash }: any) => cursors.get(pathHash) || null),
      save: jest.fn(async (value: any) => {
        cursors.set(value.pathHash, value);
        return value;
      }),
    };
    const sampleRepo = {
      insert: jest.fn(async (value: any) => {
        samples.push(value);
      }),
    };
    const database = {
      getRepository: (entity: any) =>
        entity === CodexTokenCursor ? cursorRepo : entity === CodexTokenSession ? sessionRepo : sampleRepo,
      transaction: async (run: any) => run(database),
    };
    const records = { list: jest.fn().mockResolvedValue([]) };
    const collector = new TokenCollectorService(database as any, records as any);
    await collector.scanOnce();
    expect(sessions.get(sessionId)).toMatchObject({ category: 'orchestrator', totalTokens: '150' });
    expect(samples.map((sample) => sample.totalTokens)).toEqual(['100', '50']);
    await appendFile(path, '\n');
    const restarted = new TokenCollectorService(database as any, records as any);
    await restarted.scanOnce();
    expect(samples.map((sample) => sample.totalTokens)).toEqual(['100', '50', '30']);
    await copyFile(path, join(archive, 'session.jsonl'));
    await restarted.scanOnce();
    expect(samples.map((sample) => sample.totalTokens)).toEqual(['100', '50', '30']);
    expect(sessions.get(sessionId).totalTokens).toBe('180');

    const cursor = [...cursors.values()].find((item) => item.path === path);
    const savedOffset = cursor.byteOffset;
    await appendFile(path, count(210, '2026-12-09T12:03:00.000Z'));
    database.transaction = jest
      .fn()
      .mockRejectedValueOnce(new Error('temporary database outage'))
      .mockImplementation(async (run: any) => run(database));
    await restarted.scanOnce();
    expect(cursor.byteOffset).toBe(savedOffset);
    await restarted.scanOnce();
    expect(samples.map((sample) => sample.totalTokens)).toEqual(['100', '50', '30', '30']);
    expect(sessions.get(sessionId).totalTokens).toBe('210');
  });
});
