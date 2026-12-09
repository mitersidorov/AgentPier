import { Column, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('codex_token_sessions')
export class CodexTokenSession {
  @PrimaryColumn({ name: 'session_id', type: 'varchar', length: 64 }) sessionId!: string;
  @Index() @Column({ type: 'varchar', length: 32, default: 'other' }) category!: string;
  @Index() @Column({ name: 'project_id', type: 'varchar', length: 36, nullable: true }) projectId!: string | null;
  @Column({ name: 'application_id', type: 'varchar', length: 36, nullable: true }) applicationId!: string | null;
  @Column({ name: 'agent_role', type: 'varchar', length: 64, nullable: true }) agentRole!: string | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) model!: string | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) effort!: string | null;
  @Column({ type: 'varchar', length: 128, nullable: true }) originator!: string | null;
  @Column({ name: 'observed_project_ids', type: 'json', nullable: true }) observedProjectIds!: string[] | null;
  @Column({ name: 'input_tokens', type: 'bigint', nullable: true }) inputTokens!: string | null;
  @Column({ name: 'cached_input_tokens', type: 'bigint', nullable: true }) cachedInputTokens!: string | null;
  @Column({ name: 'output_tokens', type: 'bigint', nullable: true }) outputTokens!: string | null;
  @Column({ name: 'reasoning_tokens', type: 'bigint', nullable: true }) reasoningTokens!: string | null;
  @Column({ name: 'total_tokens', type: 'bigint', nullable: true }) totalTokens!: string | null;
  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' }) updatedAt!: Date;
}
