import { IsArray, IsInt, IsISO8601, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class WaitAgentEventsDto {
  @IsUUID() projectId!: string;
  @IsOptional() @IsUUID() taskId?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) sessionIds?: string[];
  @IsOptional() @IsISO8601() after?: string;
  @IsOptional() @IsInt() @Min(1) @Max(45) timeoutSeconds?: number;
}
