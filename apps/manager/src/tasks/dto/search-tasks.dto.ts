import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class SearchTasksDto {
  @IsUUID() projectId!: string;
  @IsOptional() @IsString() @MaxLength(200) query?: string;
  @IsOptional() @IsUUID() applicationId?: string;
  @IsOptional()
  @IsIn([
    'pending_action',
    'analysis_running',
    'analysis_complete',
    'plan_draft',
    'approved',
    'executing',
    'review_ready',
    'completed',
    'blocked',
    'cancelled',
  ])
  status?: string;
  @IsOptional() @IsInt() @Min(1) @Max(50) limit?: number;
}
