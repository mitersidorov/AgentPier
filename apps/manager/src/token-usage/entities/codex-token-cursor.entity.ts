import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('codex_token_cursors')
export class CodexTokenCursor {
  @PrimaryColumn({ name: 'path_hash', type: 'char', length: 64 }) pathHash!: string;
  @Column({ type: 'text' }) path!: string;
  @Column({ name: 'byte_offset', type: 'bigint', default: '0' }) byteOffset!: string;
  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' }) updatedAt!: Date;
}
