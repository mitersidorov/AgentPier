import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('codex_token_samples')
export class CodexTokenSample {
  @PrimaryGeneratedColumn({ type: 'bigint' }) id!: string;
  @Index() @Column({ name: 'session_id', type: 'varchar', length: 64 }) sessionId!: string;
  @Index() @Column({ name: 'observed_at', type: 'datetime', precision: 3 }) observedAt!: Date;
  @Column({ type: 'varchar', length: 255, nullable: true }) model!: string | null;
  @Column({ name: 'input_tokens', type: 'bigint', nullable: true }) inputTokens!: string | null;
  @Column({ name: 'cached_input_tokens', type: 'bigint', nullable: true }) cachedInputTokens!: string | null;
  @Column({ name: 'output_tokens', type: 'bigint', nullable: true }) outputTokens!: string | null;
  @Column({ name: 'reasoning_tokens', type: 'bigint', nullable: true }) reasoningTokens!: string | null;
  @Column({ name: 'total_tokens', type: 'bigint', nullable: true }) totalTokens!: string | null;
}
