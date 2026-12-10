jest.mock('../../backup/services/backup.service', () => ({ BackupService: class BackupService {} }));

import { McpController } from '../controllers/mcp.controller';
import { McpProtocolService } from '../services/mcp-protocol.service';

describe('MCP HTTP and JSON-RPC boundary', () => {
  const toolService = { execute: jest.fn() };
  const controller = new McpController(new McpProtocolService(toolService as any));

  beforeEach(() => jest.clearAllMocks());

  const send = (message: object) => {
    const response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn((body) => body),
      send: jest.fn(),
    };
    return { result: controller.handle(message as any, response as any), response };
  };

  it('keeps initialization and method errors in their existing JSON-RPC envelopes', async () => {
    const initialized = send({
      jsonrpc: '2.0',
      id: 7,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26' },
    });
    expect(await initialized.result).toMatchObject({
      jsonrpc: '2.0',
      id: 7,
      result: { protocolVersion: '2025-03-26', capabilities: { tools: {} } },
    });
    expect(initialized.response.status).toHaveBeenCalledWith(200);

    expect(await send({ jsonrpc: '2.0', id: [], method: 'tools/list' }).result).toMatchObject({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid JSON-RPC id' },
    });
    expect(await send({ jsonrpc: '2.0', id: 8, method: 'missing' }).result).toMatchObject({
      jsonrpc: '2.0',
      id: 8,
      error: { code: -32601, message: 'Unknown method: missing' },
    });
    expect(toolService.execute).not.toHaveBeenCalled();
  });

  it('keeps initialized notifications as an empty HTTP 202 response', async () => {
    const { result, response } = send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    await result;
    expect(response.status).toHaveBeenCalledWith(202);
    expect(response.send).toHaveBeenCalledWith();
    expect(response.json).not.toHaveBeenCalled();
  });
});
