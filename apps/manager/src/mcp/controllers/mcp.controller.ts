import { Body, Controller, HttpCode, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { McpRequestDto } from '../dto/mcp-request.dto';
import { McpProtocolService } from '../services/mcp-protocol.service';

// Adapts the local HTTP route to MCP protocol responses only.
@Controller('mcp')
export class McpController {
  constructor(private readonly protocol: McpProtocolService) {}

  @Post()
  @HttpCode(200)
  async handle(@Body() message: McpRequestDto, @Res() response: Response) {
    const result = await this.protocol.handle(message);
    return 'body' in result ? response.status(result.status).json(result.body) : response.status(result.status).send();
  }
}
