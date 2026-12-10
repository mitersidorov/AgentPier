// Shared schemas keep related tool declarations consistent; DTOs enforce inputs at runtime.
const taskPlanSchema = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    steps: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string', minLength: 1, maxLength: 255 },
          description: { type: 'string', minLength: 1, maxLength: 20000 },
          targetBranch: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$' },
          profile: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,40}$' },
          appId: { type: 'string', format: 'uuid' },
          repositoryId: { type: 'string', format: 'uuid' },
          dependsOn: { type: 'array', items: { type: 'string' } },
          checks: { type: 'array', items: { type: 'string' } },
          executionCapabilities: { type: 'array', uniqueItems: true, items: { type: 'string', enum: ['docker'] } },
          workingDirectory: { type: 'string', enum: ['application', 'repository'] },
          skills: { type: 'array', uniqueItems: true, items: { type: 'string' } },
          releaseOperations: {
            type: 'array',
            minItems: 1,
            maxItems: 20,
            items: {
              oneOf: [
                {
                  type: 'object',
                  properties: {
                    type: { const: 'commit' },
                    paths: { type: 'array', minItems: 1, items: { type: 'string' } },
                  },
                  required: ['type', 'paths'],
                  additionalProperties: false,
                },
                {
                  type: 'object',
                  properties: { type: { const: 'push' }, remote: { type: 'string' }, ref: { type: 'string' } },
                  required: ['type', 'remote', 'ref'],
                  additionalProperties: false,
                },
                {
                  type: 'object',
                  properties: {
                    type: { const: 'pr' },
                    head: { type: 'string' },
                    base: { type: 'string' },
                    action: { enum: ['create', 'update'] },
                  },
                  required: ['type', 'head', 'base', 'action'],
                  additionalProperties: false,
                },
                {
                  type: 'object',
                  properties: {
                    type: { const: 'review' },
                    pr: { type: 'string' },
                    action: { enum: ['comment', 'approve', 'request-changes'] },
                  },
                  required: ['type', 'pr', 'action'],
                  additionalProperties: false,
                },
                {
                  type: 'object',
                  properties: {
                    type: { const: 'merge' },
                    pr: { type: 'string' },
                    method: { enum: ['merge', 'squash', 'rebase'] },
                  },
                  required: ['type', 'pr', 'method'],
                  additionalProperties: false,
                },
              ],
            },
          },
        },
        required: ['title', 'description', 'workingDirectory'],
        additionalProperties: false,
      },
    },
    decisions: { type: 'array', items: { type: 'string' } },
    constraints: { type: 'array', items: { type: 'string' } },
    acceptanceCriteria: { type: 'array', items: { type: 'string' } },
  },
  required: ['steps'],
  additionalProperties: false,
};

// Fields accepted for project instructions and confirmed memory records.
const contextDataSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', maxLength: 255 },
    title: { type: 'string', maxLength: 255 },
    category: { type: 'string', enum: ['architecture', 'stack', 'application'] },
    content: { type: 'string', maxLength: 50000 },
    instructions: { type: 'string', maxLength: 50000 },
    description: { type: 'string', maxLength: 20000 },
    rationale: { type: 'string', maxLength: 20000 },
    source: { type: 'string', maxLength: 20000 },
    status: { type: 'string', enum: ['draft', 'confirmed'] },
    constraints: { type: 'array', items: { type: 'string' } },
    decisions: { type: 'array', items: { type: 'string' } },
    acceptanceCriteria: { type: 'array', items: { type: 'string' } },
  },
  minProperties: 1,
  additionalProperties: false,
};

// Common action payload; manage_applications narrows it by record kind below.
const applicationDataSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 255 },
    purpose: { type: 'string' },
    description: { type: 'string', maxLength: 20000 },
    path: { type: 'string', minLength: 1, maxLength: 4096 },
    repositoryId: { type: 'string', format: 'uuid' },
    localPort: { type: 'integer', minimum: 1, maximum: 65535 },
    remoteUrl: { type: 'string', maxLength: 2048 },
  },
  minProperties: 1,
  additionalProperties: false,
};

// App-only fields, including the configured local run port.
const appDataSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 255 },
    purpose: { type: 'string' },
    description: { type: 'string', maxLength: 20000 },
    path: { type: 'string', minLength: 1, maxLength: 4096 },
    repositoryId: { type: 'string', format: 'uuid' },
    localPort: { type: 'integer', minimum: 1, maximum: 65535 },
  },
  minProperties: 1,
  additionalProperties: false,
};

// Repository-only fields; remote URLs do not belong to app records.
const repositoryDataSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 255 },
    description: { type: 'string', maxLength: 20000 },
    path: { type: 'string', minLength: 1, maxLength: 4096 },
    remoteUrl: { type: 'string', maxLength: 2048 },
  },
  minProperties: 1,
  additionalProperties: false,
};

// MCP client hints are descriptive and do not replace server authorization.
type ToolAnnotations = {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
};

type McpTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: ToolAnnotations;
};

const usageAssignmentPattern =
  '^(?:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|[uU][nN][aA][sS][sS][iI][gG][nN][eE][dD])$';

// Public tools returned by tools/list, grouped by the capability they expose.
export const MCP_TOOLS: McpTool[] = [
  // Manager and dependency status.
  {
    name: 'manager_status',
    description: 'Check Manager, MySQL and the live Codex app-server WebSocket',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  // Project and application configuration.
  {
    name: 'list_projects',
    description: 'List registered projects',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'register_project',
    description: 'Register a project and its absolute Mac checkout path',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 255 },
        path: { type: 'string', minLength: 1, maxLength: 4096 },
        description: { type: 'string', maxLength: 20000 },
        instructions: { type: 'string', maxLength: 20000 },
        constraints: { type: 'string', maxLength: 20000 },
      },
      required: ['name', 'path'],
    },
  },
  {
    name: 'update_project',
    description: 'Edit an existing project record: name, checkout path, description, instructions, or constraints',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', format: 'uuid' },
        data: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: 255, minLength: 1 },
            path: { type: 'string', maxLength: 4096, minLength: 1 },
            description: { type: 'string', maxLength: 20000 },
            instructions: { type: 'string', maxLength: 20000 },
            constraints: { type: 'string', maxLength: 20000 },
          },
          minProperties: 1,
          additionalProperties: false,
        },
      },
      required: ['projectId', 'data'],
    },
  },
  {
    name: 'delete_project',
    description:
      'Confirm active turns have stopped, then transactionally delete project records; errors preserve records and checkout files are kept',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: { projectId: { type: 'string', format: 'uuid' } },
      required: ['projectId'],
    },
  },
  {
    name: 'manage_applications',
    description: 'List, create, or edit application and repository records linked to a project',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'register', 'update'] },
        projectId: { type: 'string', format: 'uuid' },
        recordId: { type: 'string', format: 'uuid' },
        kind: { type: 'string', enum: ['app', 'repository'] },
        data: applicationDataSchema,
      },
      required: ['action', 'projectId'],
      allOf: [
        {
          if: { required: ['kind'], properties: { kind: { const: 'app' } } },
          then: { properties: { data: appDataSchema } },
        },
        {
          if: { required: ['kind'], properties: { kind: { const: 'repository' } } },
          then: { properties: { data: repositoryDataSchema } },
        },
        {
          if: { properties: { action: { const: 'register' } } },
          then: { required: ['kind', 'data'] },
        },
        {
          if: { properties: { action: { const: 'update' } } },
          then: { required: ['recordId', 'data'] },
        },
        {
          if: { properties: { action: { const: 'list' } } },
          then: { not: { anyOf: [{ required: ['kind'] }, { required: ['recordId'] }, { required: ['data'] }] } },
        },
      ],
    },
  },
  // Universal profiles and the live Codex model catalog.
  {
    name: 'list_agents',
    description: 'List the available stack profiles, instruction/skill versions, and persisted default models',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_agent_profiles',
    description: 'List compact agent profile names, models, effort, versions, and skill names',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_models',
    description: 'List models available from the live Codex app-server model catalog',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'update_agent_profile',
    description: 'Set the default model and/or supported reasoning effort for a built-in stack profile',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', enum: ['backend-nestjs', 'frontend-angular', 'code-reviewer', 'qa-engineer'] },
        model: { type: 'string', minLength: 1, maxLength: 255 },
        defaultReasoningEffort: { type: 'string', minLength: 1, maxLength: 40 },
      },
      required: ['role'],
      anyOf: [{ required: ['model'] }, { required: ['defaultReasoningEffort'] }],
      additionalProperties: false,
    },
  },
  // Confirmed project instructions and memory.
  {
    name: 'get_project_context',
    description: 'Read project instructions, registered apps and confirmed project memory',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: { projectId: { type: 'string', format: 'uuid' } },
      required: ['projectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_project_context',
    description: 'Create or update a project instruction or memory record with provenance',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', format: 'uuid' },
        kind: { type: 'string', enum: ['instruction', 'memory'] },
        recordId: { type: 'string', format: 'uuid' },
        data: contextDataSchema,
        userConfirmed: { type: 'boolean' },
      },
      required: ['projectId', 'kind', 'data'],
    },
  },
  // Task creation and optional read-only analysis.
  {
    name: 'analyze_task',
    description:
      'Create a task record for the LLM orchestrator; it selects and dispatches read-only analysis sessions explicitly',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', format: 'uuid' },
        request: { type: 'string', minLength: 1, maxLength: 20000 },
      },
      required: ['projectId', 'request'],
    },
  },
  {
    name: 'get_analysis_results',
    description: 'Read saved analysis session results and session IDs',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: 'object', properties: { taskId: { type: 'string', format: 'uuid' } }, required: ['taskId'] },
  },
  {
    name: 'dispatch_orchestration_analysis',
    description:
      'Start one read-only analysis session selected by the LLM orchestrator for an explicit profile and application',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', format: 'uuid' },
        appId: { type: 'string', format: 'uuid' },
        repositoryId: { type: 'string', format: 'uuid' },
        profile: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,40}$' },
        workingDirectory: { type: 'string', enum: ['application', 'repository'] },
        focus: { type: 'string', minLength: 1, maxLength: 20000 },
        skills: { type: 'array', uniqueItems: true, items: { type: 'string' } },
      },
      required: ['taskId', 'appId', 'profile', 'workingDirectory', 'focus'],
      additionalProperties: false,
    },
  },
  // User-confirmed plans and explicit execution decisions.
  {
    name: 'save_plan',
    description: 'Save or replace a draft plan after discussion of analysis results',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: { taskId: { type: 'string', format: 'uuid' }, plan: taskPlanSchema },
      required: ['taskId', 'plan'],
    },
  },
  {
    name: 'approve_plan',
    description: 'Persist the final plan after the user explicitly confirms it',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: { taskId: { type: 'string', format: 'uuid' }, plan: taskPlanSchema, userConfirmed: { const: true } },
      required: ['taskId', 'plan', 'userConfirmed'],
    },
  },
  {
    name: 'execute_task',
    description: 'Record the LLM orchestrator decision to begin an approved plan; dispatch chosen steps individually',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', format: 'uuid' },
        decision: { type: 'string', minLength: 1, maxLength: 20000 },
      },
      required: ['taskId', 'decision'],
      additionalProperties: false,
    },
  },
  {
    name: 'complete_task_from_evidence',
    description:
      'Complete a blocked or cancelled approved subtask from user-confirmed checks already run outside the managed session; does not rerun implementation or tests',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', format: 'uuid' },
        subtaskId: { type: 'string', format: 'uuid' },
        result: { type: 'string', minLength: 1, maxLength: 20000 },
        evidence: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1, maxLength: 2000 } },
        userConfirmed: { const: true },
      },
      required: ['taskId', 'subtaskId', 'result', 'evidence', 'userConfirmed'],
    },
  },
  // Compact status and history reads.
  {
    name: 'get_task_status',
    description: 'Get task, subtask, Codex session and reconnect state',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { taskId: { type: 'string', format: 'uuid' } }, required: ['taskId'] },
  },
  {
    name: 'get_task_summary',
    description: 'Get compact task, assignment, and session status; may reconnect detached Codex sessions',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { taskId: { type: 'string', format: 'uuid' } }, required: ['taskId'] },
  },
  {
    name: 'search_tasks',
    description: 'Search project task titles, descriptions, decisions, and assignment outcomes; return compact matches',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', format: 'uuid' },
        query: { type: 'string', maxLength: 200 },
        applicationId: { type: 'string', format: 'uuid' },
        status: {
          type: 'string',
          enum: [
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
          ],
        },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
      required: ['projectId'],
    },
  },
  // Meaningful agent events without active model polling.
  {
    name: 'wait_for_agent_events',
    description:
      'Wait up to 45 seconds for agent completion, interruption, error, or a pending question; returns compact events',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', format: 'uuid' },
        taskId: { type: 'string', format: 'uuid' },
        sessionIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        after: { type: 'string', format: 'date-time' },
        timeoutSeconds: { type: 'integer', minimum: 1, maximum: 45 },
      },
      required: ['projectId'],
    },
  },
  // Task-owned messages, follow-ups, and cancellation.
  {
    name: 'get_agent_messages',
    description: 'Read agent questions, streamed messages and user replies',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: 'object', properties: { taskId: { type: 'string', format: 'uuid' } }, required: ['taskId'] },
  },
  {
    name: 'send_agent_message',
    description: 'Answer an agent question or send additional direction to a managed thread',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', format: 'uuid' },
        sessionId: { type: 'string', format: 'uuid' },
        message: { type: 'string' },
        questionMessageId: { type: 'string', format: 'uuid' },
        answers: { type: 'object', additionalProperties: { type: 'array', minItems: 1, items: { type: 'string' } } },
      },
      required: ['taskId', 'sessionId'],
      oneOf: [
        { required: ['message'], not: { required: ['questionMessageId'] } },
        { required: ['questionMessageId', 'answers'], not: { required: ['message'] } },
      ],
    },
  },
  {
    name: 'cancel_task',
    description: 'Interrupt active task turns while keeping saved task history',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    inputSchema: { type: 'object', properties: { taskId: { type: 'string', format: 'uuid' } }, required: ['taskId'] },
  },
  {
    name: 'get_task_results',
    description: 'Return Codex results, local branches, changed files and checks',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { taskId: { type: 'string', format: 'uuid' } }, required: ['taskId'] },
  },
  {
    name: 'read_orchestration_task',
    description: 'Read one task-scoped record including its selected plan, analysis and recorded decisions',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: 'object', properties: { taskId: { type: 'string', format: 'uuid' } }, required: ['taskId'] },
  },
  // Orchestrator-selected decisions and individual assignments.
  {
    name: 'record_orchestration_decision',
    description: 'Append an orchestrator-selected decision to a task record; this does not execute work',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', format: 'uuid' },
        decision: { type: 'string', minLength: 1, maxLength: 20000 },
      },
      required: ['taskId', 'decision'],
      additionalProperties: false,
    },
  },
  {
    name: 'dispatch_orchestration_assignment',
    description: 'Dispatch exactly one explicitly approved assignment selected by the orchestrator with its context',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', format: 'uuid' },
        stepId: { type: 'string', minLength: 1, maxLength: 255 },
        dependencies: { type: 'object', additionalProperties: true },
      },
      required: ['taskId', 'stepId', 'dependencies'],
      additionalProperties: false,
    },
  },
  {
    name: 'record_orchestration_task_status',
    description: 'Persist the orchestrator-selected task status and decision independently of assignment outcomes',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', format: 'uuid' },
        status: {
          type: 'string',
          enum: [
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
          ],
        },
        decision: { type: 'string', minLength: 1, maxLength: 20000 },
      },
      required: ['taskId', 'status', 'decision'],
      additionalProperties: false,
    },
  },
  {
    name: 'record_assignment_outcome',
    description: 'Persist the orchestrator-selected assignment status, outcome, and evidence',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', format: 'uuid' },
        subtaskId: { type: 'string', format: 'uuid' },
        status: { type: 'string', enum: ['completed', 'partial', 'blocked'] },
        outcome: { type: 'string', minLength: 1, maxLength: 20000 },
        evidence: { type: 'array', items: { type: 'string', minLength: 1, maxLength: 2000 }, minItems: 1 },
      },
      required: ['taskId', 'subtaskId', 'status', 'outcome', 'evidence'],
      additionalProperties: false,
    },
  },
  // Database backup operations.
  {
    name: 'backup_database',
    description:
      'Upload a consistent MySQL backup to the configured remote S3 bucket and optionally verify an isolated restore',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { verifyRestore: { type: 'boolean' } } },
  },
  {
    name: 'get_backup_status',
    description: 'List backup/restore operation journal records',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: 'object', properties: {} },
  },
  // Observed local Codex token aggregates.
  {
    name: 'get_token_usage',
    description: 'Get compact observed Codex token totals, categories, trends, projects, agents, models, and sessions',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', format: 'date-time' },
        to: { type: 'string', format: 'date-time' },
        projectId: { type: 'string', pattern: usageAssignmentPattern },
        applicationId: { type: 'string', pattern: usageAssignmentPattern },
        agentRole: { type: 'string', maxLength: 64 },
        category: { type: 'string', enum: ['orchestrator', 'managed_agent', 'other'] },
        model: { type: 'string', maxLength: 255 },
        bucket: { type: 'string', enum: ['hour', 'day', 'week', 'month'] },
        limit: { type: 'integer', minimum: 1, maximum: 100 },
      },
    },
  },
];

// Reject unknown top-level arguments unless a tool schema explicitly says otherwise.
for (const tool of MCP_TOOLS) tool.inputSchema.additionalProperties ??= false;
