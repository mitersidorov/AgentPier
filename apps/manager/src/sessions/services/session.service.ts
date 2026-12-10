import { Injectable } from '@nestjs/common';
import { ManagerService } from '../../manager/services/manager.service';

// Provides task-scoped session and message reads from persisted records.
@Injectable()
export class SessionService {
  constructor(private readonly records: ManagerService) {}

  async forTask(taskId: string, projectId?: string, limit = 500, phase?: string) {
    return this.records.listTaskSessions(taskId, projectId, limit, phase);
  }

  async messagesForTask(taskId: string) {
    return (await this.records.list('agent-message')).filter((row) => row.data.taskId === taskId);
  }
}
