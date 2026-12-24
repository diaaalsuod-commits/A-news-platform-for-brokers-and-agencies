import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';

/**
 * The web server of playwright.config.ts: `pnpm dev`, with every line and its UTC time in the file
 * named by the first argument. Errors also go to Playwright's output, as before. Written line by line,
 * because Playwright ends it without a warning. The assistant gets the fake language model here, whatever .env
 * says: Node keeps a variable that is already set (docs/plans/ai-assistant.md, C3).
 */
const file = process.argv[2];
if (!file) throw new Error('Usage: node dev-server.ts <log file>');
mkdirSync(dirname(file), { recursive: true });
const write = (line: string) => appendFileSync(file, `${new Date().toISOString()} ${line}\n`);

write('pnpm dev, started by the e2e run');
const dev = spawn('pnpm dev', {
  shell: true,
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, ASSISTANT_PROVIDER: 'fake' },
});
createInterface({ input: dev.stdout }).on('line', write);
createInterface({ input: dev.stderr }).on('line', (line) => {
  write(line);
  process.stderr.write(`${line}\n`);
});
dev.on('close', (code) => {
  write(`pnpm dev ended with code ${code}`);
  process.exit(code ?? 1);
});
