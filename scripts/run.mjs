import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const commands = process.argv[2] === 'check'
  ? [['backend', 'build'], ['frontend', 'build'], ['backend', 'lint'], ['frontend', 'lint'], ['frontend', 'test'], ['backend', 'test', '--runInBand'], ['backend', 'test:e2e', '--runInBand']]
  : [['backend', 'build'], ['frontend', 'build']];
for (const [project, command, ...args] of commands) {
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [process.env.npm_execpath, '--prefix', project, 'run', command, ...(args.length ? ['--', ...args] : [])], { cwd: root, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', resolve);
  });
  if (exitCode !== 0) process.exit(exitCode ?? 1);
}
