# Database backups

AgentPier backs up its MySQL data to a configured remote S3-compatible bucket. Backups cover AgentPier's records and token-usage tables; they do not copy local project checkouts or Codex journal files.

## Current behavior

- A scheduled job and the MCP `backup_database` tool stream a consistent logical MySQL snapshot into a temporary gzip file, calculate a SHA-256 checksum, and upload it to S3-compatible storage. The snapshot uses line-delimited JSON so table rows do not accumulate in the Manager heap.
- `verifyRestore: true` downloads the uploaded object, checks its digest, restores it into an isolated test database, and compares row counts and contents. This is an optional verification, not an automatic production restore.
- The configured retention count keeps the newest backup objects; the default is five. Each operation records status, timestamps, object key, checksum, verification result, and sanitized errors.
- The dashboard shows backup storage connectivity. MCP exposes backup operation records for inspection.

A successful upload does not by itself prove that a restore was tested; request `verifyRestore` for that evidence. This feature does not provide point-in-time recovery or back up Git repositories. See [backup and restore operations](../../../../docs/backup-restore.md).

## Backup and verification path

The scheduled job or MCP `backup_database` call enters `BackupService`. It creates a `backup` operation record, opens a repeatable-read MySQL transaction, reads table definitions and rows, compresses the logical snapshot, computes a SHA-256 digest, and uploads the object through `S3StorageService`. It records the object key, digest, size, and result. Retention removes older objects after a successful upload. Errors are sanitized in the saved operation record.

With `verifyRestore`, the service downloads the uploaded object to a temporary file, verifies its digest, recreates its tables in the configured isolated test database, and compares restored row content and counts by streaming rows. This test database must have a permitted name distinct from the production database. Verification does not overwrite production data or automatically restore a backup for users.

| File | Responsibility |
| --- | --- |
| `backup.module.ts` | Registers scheduling, backup logic, and storage dependencies. |
| `services/backup.service.ts` | Captures snapshots, verifies restores, applies retention, and records outcomes. |
| `types/snapshot-table.type.ts` | Describes a table in the logical snapshot. |
| `../common/s3/services/s3-storage.service.ts` | Uploads, downloads, lists, and removes S3 objects. |
| `../manager/services/manager.service.ts` | Persists backup operation records. |
| `../mcp/services/mcp-tool.service.ts` | Exposes backup creation and operation status over MCP. |

`get_backup_status` reads operation history; it does not itself run a restore. For configuration, recovery steps, and limitations see [backup and restore operations](../../../../docs/backup-restore.md).
