import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCodexTokenUsage1790000000000 implements MigrationInterface {
  name = 'CreateCodexTokenUsage1790000000000';
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE codex_token_sessions (
      session_id varchar(64) NOT NULL PRIMARY KEY,
      category varchar(32) NOT NULL DEFAULT 'other',
      project_id varchar(36) NULL,
      application_id varchar(36) NULL,
      agent_role varchar(64) NULL,
      model varchar(255) NULL,
      effort varchar(40) NULL,
      originator varchar(128) NULL,
      observed_project_ids json NULL,
      input_tokens bigint NULL,
      cached_input_tokens bigint NULL,
      output_tokens bigint NULL,
      reasoning_tokens bigint NULL,
      total_tokens bigint NULL,
      updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX IDX_codex_token_session_category (category),
      INDEX IDX_codex_token_session_project (project_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await queryRunner.query(`CREATE TABLE codex_token_samples (
      id bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
      session_id varchar(64) NOT NULL,
      observed_at datetime(3) NOT NULL,
      model varchar(255) NULL,
      input_tokens bigint NULL,
      cached_input_tokens bigint NULL,
      output_tokens bigint NULL,
      reasoning_tokens bigint NULL,
      total_tokens bigint NULL,
      INDEX IDX_codex_token_sample_session (session_id),
      INDEX IDX_codex_token_sample_time (observed_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await queryRunner.query(`CREATE TABLE codex_token_cursors (
      path_hash char(64) NOT NULL PRIMARY KEY,
      path text NOT NULL,
      byte_offset bigint NOT NULL DEFAULT 0,
      updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE codex_token_cursors');
    await queryRunner.query('DROP TABLE codex_token_samples');
    await queryRunner.query('DROP TABLE codex_token_sessions');
  }
}
