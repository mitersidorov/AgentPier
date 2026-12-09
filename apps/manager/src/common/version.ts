import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// package.json is the single source of truth for the AgentPier release version.
export const AGENTPIER_VERSION: string = JSON.parse(
  readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'),
).version;
