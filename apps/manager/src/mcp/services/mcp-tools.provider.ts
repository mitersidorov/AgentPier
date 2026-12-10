import { Injectable } from '@nestjs/common';
import { McpRegistry } from '@nestjs/mcp';
import { fromJsonSchema, type CallToolResult } from '@modelcontextprotocol/server';
import { MCP_TOOLS } from '../catalog/mcp-tool-catalog';
import { McpToolService } from './mcp-tool.service';

// Registers the existing public catalog with the official NestJS MCP module.
@Injectable()
export class McpToolsProvider {
  constructor(
    registry: McpRegistry,
    private readonly tools: McpToolService,
  ) {
    for (const tool of MCP_TOOLS) {
      registry.register({
        host: McpToolsProvider,
        kind: 'tool',
        name: tool.name,
        options: {
          description: tool.description,
          annotations: tool.annotations,
          inputSchema: fromJsonSchema(tool.inputSchema),
        },
        handler: async (input: Record<string, unknown>): Promise<CallToolResult> => {
          try {
            const result = await this.tools.execute(tool.name, input);
            return { content: [{ type: 'text', text: JSON.stringify(result) ?? 'null' }] };
          } catch (error) {
            return {
              isError: true,
              content: [{ type: 'text', text: error instanceof Error ? error.message : 'Manager tool failed' }],
            };
          }
        },
      });
    }
  }
}
