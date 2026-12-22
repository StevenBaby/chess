import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// 版本号唯一来源：根目录 package.json 的 version
// 构建 / 开发时通过 Tauri CLI 的 --config 传入，不修改任何受版本控制的文件
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const version = String(pkg.version || '').trim();
if (!/^\d+\.\d+\.\d+/.test(version)) {
  console.error(`Invalid version in package.json: ${version}`);
  process.exit(1);
}

const [command = 'build', ...rest] = process.argv.slice(2);
const cli = resolve(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
if (!existsSync(cli)) {
  console.error(`Tauri CLI not found: ${cli} (run npm install first)`);
  process.exit(1);
}
const overrides = { version };
if (command === 'build') overrides.mainBinaryName = `chess-v${version}`;
const res = spawnSync(process.execPath, [cli, command, '--config', JSON.stringify(overrides), ...rest], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(res.status ?? 1);
