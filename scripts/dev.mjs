import { spawn } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const tsxBin = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

const server = spawn(process.execPath, [tsxBin, 'watch', 'server/index.ts'], {
  stdio: ['ignore', 'inherit', 'inherit'],
});
const client = spawn(process.execPath, [viteBin, '--host'], {
  stdio: ['ignore', 'inherit', 'inherit'],
});

function shutdown(signal) {
  if (!server.killed) server.kill(signal);
  if (!client.killed) client.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.on('exit', (code) => {
  if (code !== null && code !== 0) {
    client.kill();
    process.exit(code);
  }
});

client.on('exit', (code) => {
  if (code !== null && code !== 0) {
    server.kill();
    process.exit(code);
  }
});
