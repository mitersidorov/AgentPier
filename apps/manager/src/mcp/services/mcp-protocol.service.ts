import { BadRequestException, Injectable } from '@nestjs/common';
import { AGENTPIER_VERSION } from '../../common/version';
import { McpRequestDto } from '../dto/mcp-request.dto';
import { MCP_TOOLS } from '../catalog/mcp-tool-catalog';
import { McpToolService } from './mcp-tool.service';

// Handles the JSON-RPC envelope while tool behavior stays in McpToolService.
@Injectable()
export class McpProtocolService {
  constructor(private readonly toolService: McpToolService) {}

  async handle(message: McpRequestDto) {
    // Separate JSON-RPC method errors from tool-level isError results.
    const send = (payload: Record<string, any>) => ({ status: 200, body: payload });
    const id = message.id ?? null;
    if (message.id !== undefined && message.id !== null && !['string', 'number'].includes(typeof message.id)) {
      return send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC id' } });
    }
    if (message.method === 'initialize')
      return send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: message.params?.protocolVersion || '2025-03-26',
          capabilities: { tools: {} },
          serverInfo: { name: 'agentpier-manager', version: AGENTPIER_VERSION },
        },
      });
    if (message.method === 'notifications/initialized') return { status: 202 };
    if (message.method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
    if (message.method === 'tools/call') {
      const name = message.params?.name;
      const rawArgs = message.params?.arguments;
      try {
        if (typeof name !== 'string') throw new BadRequestException('Tool name must be a string');
        if (rawArgs !== undefined && (!rawArgs || typeof rawArgs !== 'object' || Array.isArray(rawArgs)))
          throw new BadRequestException('Tool arguments must be an object');
        const args = (rawArgs || {}) as Record<string, any>;
        const result = await this.toolService.execute(name, args);
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } });
      } catch (error) {
        return send({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: error instanceof Error ? error.message : 'Manager tool failed' }],
          },
        });
      }
    }
    return send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown method: ${message.method}` } });
  }
}
