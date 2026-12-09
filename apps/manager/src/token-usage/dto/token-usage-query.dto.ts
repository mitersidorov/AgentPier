import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class TokenUsageQueryDto {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  @IsOptional()
  @Matches(/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|unassigned)$/i)
  projectId?: string;
  @IsOptional()
  @Matches(/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|unassigned)$/i)
  applicationId?: string;
  @IsOptional() @IsString() @MaxLength(64) agentRole?: string;
  @IsOptional() @IsIn(['orchestrator', 'managed_agent', 'other']) category?: string;
  @IsOptional() @IsString() @MaxLength(255) model?: string;
  @IsOptional() @IsIn(['hour', 'day', 'week', 'month']) bucket?: 'hour' | 'day' | 'week' | 'month';
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}
