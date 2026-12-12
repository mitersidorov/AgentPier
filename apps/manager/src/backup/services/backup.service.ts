import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { createGzip, createGunzip } from 'node:zlib';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { S3StorageService } from '../../common/s3/services/s3-storage.service';
import { LoggingService } from '../../common/logging/services/logging.service';
import { ManagerService } from '../../manager/services/manager.service';

// Creates logical MySQL backups, verifies isolated restores, and applies retention.
@Injectable()
export class BackupService {
  private readonly prefix = (process.env.S3_PREFIX || 'agentpier/').replace(/^\/+|\/*$/g, '') + '/';
  private readonly retentionCount = Math.max(1, Number(process.env.BACKUP_RETENTION_COUNT) || 5);
  private readonly restoreDatabase = process.env.RESTORE_TEST_DB || 'agentpier_restore_test';

  constructor(
    private readonly source: DataSource,
    private readonly s3: S3StorageService,
    private readonly manager: ManagerService,
    private readonly logger: LoggingService,
  ) {}

  @Cron(process.env.BACKUP_SCHEDULE || '0 2 * * *')
  async scheduledBackup() {
    const result = await this.createBackup('scheduled');
    if (result.data.status === 'failed')
      this.logger.error('Scheduled database backup failed', undefined, { error: result.data.error });
  }

  async createBackup(type: string, verifyRestore = false) {
    // Persist an operation record before snapshotting so failures remain visible.
    const startedAt = new Date().toISOString();
    this.logger.info('Starting database backup', { type, verifyRestore });
    const operation = await this.manager.create('backup', {
      type,
      status: 'running',
      startedAt,
      verifyRestore,
      bucket: this.s3.bucketName,
    });
    let key: string | undefined;
    let sizeBytes: number | undefined;
    let sha256: string | undefined;
    let temporaryDirectory: string | undefined;
    try {
      temporaryDirectory = await mkdtemp(join(tmpdir(), 'agentpier-backup-'));
      const path = join(temporaryDirectory, 'snapshot.jsonl.gz');
      const tableCounts = await this.captureSnapshot(path);
      sha256 = await this.fileDigest(path);
      sizeBytes = (await stat(path)).size;
      key = `${this.prefix}${new Date().toISOString().slice(0, 10)}/agentpier-${Date.now()}-${randomUUID()}.jsonl.gz`;
      await this.s3.uploadFromFile({ key, path, contentType: 'application/gzip', metadata: { sha256 } });
      let restore: any;
      if (verifyRestore) restore = await this.restoreAndVerify(key, sha256);
      const removed = await this.applyRetention();
      const completed = await this.manager.update(operation.id, {
        ...operation.data,
        status: 'succeeded',
        key,
        sizeBytes,
        sha256,
        tableCounts,
        restore,
        prunedObjects: removed,
        finishedAt: new Date().toISOString(),
      });
      this.logger.info('Database backup completed', { key, sizeBytes, verifyRestore });
      return completed;
    } catch (error) {
      const failed = await this.manager.update(operation.id, {
        ...operation.data,
        status: 'failed',
        ...(key ? { key, sizeBytes, sha256, uploaded: true } : {}),
        error: this.safeError(error),
        finishedAt: new Date().toISOString(),
      });
      this.logger.error('Database backup failed', undefined, { error: failed.data.error, key });
      return failed;
    } finally {
      if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
    }
  }

  async status() {
    return this.manager.list('backup');
  }

  storageStatus() {
    return this.s3.status();
  }

  private async captureSnapshot(path: string): Promise<Record<string, number>> {
    // Keep one consistent transaction, but stream rows through gzip to disk.
    const queryRunner = this.source.createQueryRunner();
    const tableCounts: Record<string, number> = {};
    await queryRunner.connect();
    await queryRunner.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await queryRunner.startTransaction();
    try {
      await pipeline(
        Readable.from(this.snapshotLines(queryRunner, tableCounts)),
        createGzip(),
        createWriteStream(path),
      );
      await queryRunner.commitTransaction();
      return tableCounts;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async *snapshotLines(
    queryRunner: ReturnType<DataSource['createQueryRunner']>,
    counts: Record<string, number>,
  ) {
    yield JSON.stringify({
      format: 'agentpier-logical-mysql-v2',
      createdAt: new Date().toISOString(),
      database: this.source.options.database,
    }) + '\n';
    const tableRows = await queryRunner.query(
      'SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = "BASE TABLE" ORDER BY TABLE_NAME',
    );
    for (const tableRow of tableRows) {
      const name = String(Object.values(tableRow)[0]);
      if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error('Database contains an unsupported table identifier');
      const schemaRows = await queryRunner.query(`SHOW CREATE TABLE \`${name}\``);
      const createSql = String(Object.values(schemaRows[0])[1]);
      const indexRows = await queryRunner.query(`SHOW INDEX FROM \`${name}\` WHERE Key_name = 'PRIMARY'`);
      const primaryColumns = indexRows
        .sort((left: any, right: any) => Number(left.Seq_in_index) - Number(right.Seq_in_index))
        .map((row: any) => String(row.Column_name));
      if (!primaryColumns.length || primaryColumns.some((column: string) => !/^[A-Za-z0-9_]+$/.test(column)))
        throw new Error(`Table ${name} has no supported primary key for a consistent backup`);
      yield JSON.stringify({ type: 'table', name, createSql, primaryColumns }) + '\n';
      const checksum = createHash('sha256');
      let count = 0;
      const orderBy = primaryColumns.map((column: string) => `\`${column}\``).join(', ');
      const rows = await queryRunner.stream(`SELECT * FROM \`${name}\` ORDER BY ${orderBy}`);
      for await (const row of rows) {
        const encoded = JSON.stringify(this.encode(row));
        checksum.update(encoded).update('\n');
        yield `{"type":"row","value":${encoded}}\n`;
        count++;
      }
      counts[name] = count;
      yield JSON.stringify({ type: 'table_end', name, count, sha256: checksum.digest('hex') }) + '\n';
    }
  }

  private async fileDigest(path: string): Promise<string> {
    const digest = createHash('sha256');
    for await (const chunk of createReadStream(path)) digest.update(chunk);
    return digest.digest('hex');
  }

  private async restoreAndVerify(key: string, expectedDigest: string) {
    // Restore only into the designated test database, without buffering the archive or tables.
    if (
      !/^agentpier_restore_test(?:_[a-z0-9]+)?$/.test(this.restoreDatabase) ||
      this.restoreDatabase === this.source.options.database
    ) {
      throw new Error('RESTORE_TEST_DB must be an isolated agentpier_restore_test database name');
    }
    const temporaryDirectory = await mkdtemp(join(tmpdir(), 'agentpier-restore-'));
    try {
      const path = join(temporaryDirectory, 'snapshot.jsonl.gz');
      await this.s3.downloadToFile(key, path);
      if ((await this.fileDigest(path)) !== expectedDigest) throw new Error('Uploaded backup checksum does not match');
      const testSource = new DataSource({
        ...(this.source.options as any),
        database: this.restoreDatabase,
        entities: [],
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await testSource.initialize();
      try {
        return await this.verifySnapshot(path, testSource);
      } finally {
        await testSource.destroy();
      }
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  }

  private async verifySnapshot(path: string, testSource: DataSource) {
    let input: ReturnType<typeof createInterface> | undefined;
    const tables: Record<string, { expectedRows: number; restoredRows: number; checksumMatches: boolean }> = {};
    let headerSeen = false;
    let current: {
      name: string;
      primaryColumns: string[];
      count: number;
      checksum: ReturnType<typeof createHash>;
      columns?: string[];
      insertSql?: string;
    } | null = null;
    try {
      const tableNames = await testSource.query(
        'SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE()',
      );
      for (const row of tableNames) {
        const name = String(Object.values(row)[0]);
        if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error('Restore database contains an unsupported table identifier');
        await testSource.query(`DROP TABLE \`${name}\``);
      }
      input = createInterface({ input: createReadStream(path).pipe(createGunzip()), crlfDelay: Infinity });
      for await (const line of input) {
        if (!line) continue;
        const entry = JSON.parse(line);
        if (!headerSeen) {
          if (entry.format !== 'agentpier-logical-mysql-v2') throw new Error('Unsupported backup format');
          headerSeen = true;
          continue;
        }
        if (entry.type === 'table') {
          if (
            current ||
            !/^[A-Za-z0-9_]+$/.test(entry.name) ||
            !Array.isArray(entry.primaryColumns) ||
            !entry.primaryColumns.length ||
            entry.primaryColumns.some(
              (column: unknown) => typeof column !== 'string' || !/^[A-Za-z0-9_]+$/.test(column),
            )
          )
            throw new Error('Backup contains an invalid table definition');
          await testSource.query(entry.createSql);
          current = {
            name: entry.name,
            primaryColumns: entry.primaryColumns,
            count: 0,
            checksum: createHash('sha256'),
          };
          continue;
        }
        if (!current) throw new Error('Backup contains a row outside a table');
        if (entry.type === 'row') {
          const encoded = JSON.stringify(entry.value);
          current.checksum.update(encoded).update('\n');
          const row = this.decode(entry.value);
          if (!current.columns) {
            current.columns = Object.keys(row);
            if (!current.columns.length || current.columns.some((column) => !/^[A-Za-z0-9_]+$/.test(column)))
              throw new Error('Backup contains an invalid column name');
            const columnSql = current.columns.map((column) => `\`${column}\``).join(',');
            current.insertSql = `INSERT INTO \`${current.name}\` (${columnSql}) VALUES (${current.columns.map(() => '?').join(',')})`;
          }
          await testSource.query(
            current.insertSql!,
            current.columns.map((column) => {
              const value = row[column];
              return value && typeof value === 'object' && !(value instanceof Date) && !Buffer.isBuffer(value)
                ? JSON.stringify(value)
                : value;
            }),
          );
          current.count++;
          continue;
        }
        if (
          entry.type !== 'table_end' ||
          entry.name !== current.name ||
          entry.count !== current.count ||
          entry.sha256 !== current.checksum.digest('hex')
        )
          throw new Error(`Backup checksum failed for table ${current.name}`);
        const restored = await this.restoredDigest(testSource, current.name, current.primaryColumns);
        const checksumMatches = restored.sha256 === entry.sha256;
        tables[current.name] = { expectedRows: current.count, restoredRows: restored.count, checksumMatches };
        if (!checksumMatches || restored.count !== current.count)
          throw new Error(`Restore verification failed for table ${current.name}`);
        current = null;
      }
      if (!headerSeen || current) throw new Error('Backup archive is incomplete');
      return { database: this.restoreDatabase, verified: true, tables };
    } finally {
      input?.close();
    }
  }

  private async restoredDigest(testSource: DataSource, table: string, primaryColumns: string[]) {
    const queryRunner = testSource.createQueryRunner();
    const checksum = createHash('sha256');
    let count = 0;
    try {
      const orderBy = primaryColumns.map((column) => `\`${column}\``).join(', ');
      const rows = await queryRunner.stream(`SELECT * FROM \`${table}\` ORDER BY ${orderBy}`);
      for await (const row of rows) {
        checksum.update(JSON.stringify(this.encode(row))).update('\n');
        count++;
      }
      return { count, sha256: checksum.digest('hex') };
    } finally {
      await queryRunner.release();
    }
  }

  private async applyRetention() {
    const files = await this.s3.listFiles(this.prefix);
    files.sort((left, right) => {
      const byDate = (right.lastModified?.getTime() || 0) - (left.lastModified?.getTime() || 0);
      return byDate || right.key.localeCompare(left.key);
    });
    const expired = files.slice(this.retentionCount);
    for (const file of expired) await this.s3.deleteFile(file.key);
    return expired.length;
  }

  private encode(value: any): any {
    if (value instanceof Date) return { __agentpierType: 'date', value: value.toISOString() };
    if (Buffer.isBuffer(value)) return { __agentpierType: 'buffer', value: value.toString('base64') };
    if (typeof value === 'bigint') return { __agentpierType: 'bigint', value: value.toString() };
    if (Array.isArray(value)) return value.map((child) => this.encode(child));
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, this.encode(child)]));
    return value;
  }

  private decode(value: any): any {
    if (Array.isArray(value)) return value.map((child) => this.decode(child));
    if (!value || typeof value !== 'object') return value;
    if (value.__agentpierType === 'date') return new Date(value.value);
    if (value.__agentpierType === 'buffer') return Buffer.from(value.value, 'base64');
    if (value.__agentpierType === 'bigint') return value.value;
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, this.decode(child)]));
  }

  private safeError(error: unknown) {
    return this.errorMessage(error)
      .replace(/(password|secret|token|credential)[=: ]+[^\s,;]+/gi, '$1=[REDACTED]')
      .slice(0, 1500);
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'Unknown backup error';
  }
}
