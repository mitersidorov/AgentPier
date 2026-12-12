import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { DataSource } from 'typeorm';
import { BackupService } from '../services/backup.service';

const integration = process.env.AGENTPIER_BACKUP_INTEGRATION === '1' ? it : it.skip;

describe('BackupService with isolated MySQL', () => {
  integration('uploads and verifies a streamed archive', async () => {
    if (process.env.DB_NAME !== 'agentpier_oom_test') throw new Error('Use the isolated backup test database');
    const source = new DataSource({
      type: 'mysql',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      username: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      synchronize: false,
    });
    await source.initialize();
    try {
      await source.query(
        'CREATE TABLE backup_fixture (`id` int PRIMARY KEY, `payload` json NOT NULL, `created_at` datetime NOT NULL)',
      );
      for (let index = 0; index < 100; index++)
        await source.query('INSERT INTO backup_fixture (`id`, `payload`, `created_at`) VALUES (?, ?, ?)', [
          index,
          JSON.stringify({ index, text: 'sample'.repeat(100) }),
          new Date('2026-01-01T00:00:00Z'),
        ]);
      let uploaded: Buffer | undefined;
      const s3 = {
        bucketName: 'isolated-test',
        uploadFromFile: async ({ path, metadata }: { path: string; metadata: { sha256: string } }) => {
          uploaded = await readFile(path);
          expect(createHash('sha256').update(uploaded).digest('hex')).toBe(metadata.sha256);
        },
        downloadToFile: async (_key: string, path: string) => writeFile(path, uploaded!),
        listFiles: async () => [],
      };
      const manager = {
        create: async (_kind: string, data: object) => ({ id: 'operation', data }),
        update: async (_id: string, data: object) => ({ id: 'operation', data }),
      };
      const logger = { info: jest.fn(), error: jest.fn() };
      const service = new BackupService(source, s3 as any, manager as any, logger as any);

      const result = await service.createBackup('integration-test', true);

      expect(result.data.status).toBe('succeeded');
      expect(result.data.tableCounts.backup_fixture).toBe(100);
      expect(result.data.restore.verified).toBe(true);
      expect(result.data.restore.tables.backup_fixture).toEqual({
        expectedRows: 100,
        restoredRows: 100,
        checksumMatches: true,
      });
    } finally {
      await source.destroy();
    }
  });
});
