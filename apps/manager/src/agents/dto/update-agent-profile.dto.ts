import { IsOptional, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateAgentProfileDto {
  @IsString() @Matches(/^(backend-nestjs|frontend-angular|code-reviewer|qa-engineer)$/) role!: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(255) model?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(40) defaultReasoningEffort?: string;
}
