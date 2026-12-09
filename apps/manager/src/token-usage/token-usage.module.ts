import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ManagerModule } from '../manager/manager.module';
import { TokenCollectorService } from './services/token-collector.service';
import { TokenUsageService } from './services/token-usage.service';
import { CodexTokenSession } from './entities/codex-token-session.entity';
import { CodexTokenSample } from './entities/codex-token-sample.entity';
import { CodexTokenCursor } from './entities/codex-token-cursor.entity';

// Collects local Codex usage without participating in task dispatch.
@Module({
  imports: [ManagerModule, TypeOrmModule.forFeature([CodexTokenSession, CodexTokenSample, CodexTokenCursor])],
  providers: [TokenCollectorService, TokenUsageService],
  exports: [TokenUsageService],
})
export class TokenUsageModule {}
