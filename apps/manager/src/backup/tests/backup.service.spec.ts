import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { gunzipSync, gzipSync } from 'node:zlib';
import { BackupService } from '../services/backup.service';

describe('BackupService', () => {
  it('starts reading an archive only after the restore database is ready', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'agentpier-backup-test-'));
    const path = join(directory, 'snapshot.jsonl.gz');
    await writeFile(path, gzipSync('{"format":"agentpier-logical-mysql-v2"}\n'));
    const source = { options: { database: 'agentpier' } };
    const testSource = {
      query: jest.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return [];
      }),
    };
    const service = new BackupService(source as any, {} as any, {} as any, {} as any);
    try {
      await expect((service as any).verifySnapshot(path, testSource)).resolves.toEqual({
        database: 'agentpier_restore_test',
        verified: true,
        tables: {},
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('streams a consistent snapshot without loading table rows into a query result', async () => {
    const rowCount = 10000;
    const queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      query: jest.fn(async (sql: string) => {
        if (sql.startsWith('SET TRANSACTION')) return [];
        if (sql.startsWith('SELECT TABLE_NAME')) return [{ TABLE_NAME: 'manager_records' }];
        if (sql.startsWith('SHOW CREATE TABLE'))
          return [
            {
              Table: 'manager_records',
              'Create Table': 'CREATE TABLE `manager_records` (`id` varchar(36) PRIMARY KEY)',
            },
          ];
        if (sql.startsWith('SHOW INDEX')) return [{ Seq_in_index: 1, Column_name: 'id' }];
        throw new Error(`Unexpected buffered query: ${sql}`);
      }),
      stream: jest.fn(async () =>
        Readable.from(
          (function* () {
            for (let index = 0; index < rowCount; index++)
              yield { id: String(index).padStart(36, '0'), data: { value: index } };
          })(),
          { objectMode: true },
        ),
      ),
    };
    let uploaded: Buffer | undefined;
    const s3 = {
      bucketName: 'test-bucket',
      uploadFromFile: jest.fn(async ({ path, metadata }: { path: string; metadata: { sha256: string } }) => {
        uploaded = await readFile(path);
        expect(createHash('sha256').update(uploaded).digest('hex')).toBe(metadata.sha256);
      }),
      listFiles: jest.fn(async () => []),
    };
    const manager = {
      create: jest.fn(async (_kind, data) => ({ id: 'operation', data })),
      update: jest.fn(async (_id, data) => ({ id: 'operation', data })),
    };
    const logger = { info: jest.fn(), error: jest.fn() };
    const source = { options: { database: 'agentpier' }, createQueryRunner: () => queryRunner };
    const service = new BackupService(source as any, s3 as any, manager as any, logger as any);

    const result = await service.createBackup('manual');

    expect(result.data.status).toBe('succeeded');
    expect(result.data.tableCounts).toEqual({ manager_records: rowCount });
    expect(queryRunner.stream).toHaveBeenCalledWith('SELECT * FROM `manager_records` ORDER BY `id`');
    expect(queryRunner.commitTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
    const lines = gunzipSync(uploaded!).toString('utf8').trim().split('\n');
    expect(JSON.parse(lines[0]).format).toBe('agentpier-logical-mysql-v2');
    expect(JSON.parse(lines[1]).type).toBe('table');
    expect(JSON.parse(lines.at(-1)!).count).toBe(rowCount);
    expect(lines).toHaveLength(rowCount + 3);
  });
});
