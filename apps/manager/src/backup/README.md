# Database backups

AgentPier backs up its MySQL data to a configured remote S3-compatible bucket. Backups cover AgentPier's records and token-usage tables; they do not copy local project checkouts or Codex journal files.

## Current behavior

- A scheduled job and the MCP `backup_database` tool create a consistent logical MySQL snapshot, compress it as gzip, calculate a SHA-256 checksum, and upload it to S3-compatible storage.
- `verifyRestore: true` downloads the uploaded object, checks its digest, restores it into an isolated test database, and compares row counts and contents. This is an optional verification, not an automatic production restore.
- The configured retention count keeps the newest backup objects; the default is five. Each operation records status, timestamps, object key, checksum, verification result, and sanitized errors.
- The dashboard shows backup storage connectivity. MCP exposes backup operation records for inspection.

A successful upload does not by itself prove that a restore was tested; request `verifyRestore` for that evidence. This feature does not provide point-in-time recovery or back up Git repositories. See [backup and restore operations](../../../../docs/backup-restore.md).

Implementation: `BackupService` owns snapshots, verification, scheduling, and retention; `S3StorageService` owns object transport.
