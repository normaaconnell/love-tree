// 仅启动已初始化的 Windows 项目本地 PostgreSQL 集群。
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const ctl = 'data/pg-runtime/node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe';
if (!existsSync(ctl) || !existsSync('data/pg17/PG_VERSION')) {
  throw Error('未找到 Windows 本地集群，请启动自己的 PostgreSQL 服务并配置 .env。');
}
function run(...args) {
  const result = spawnSync(ctl, ['-D', 'data/pg17', ...args], { stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  return result.status;
}
if (run('status') !== 0) {
  process.exitCode = run('start', '-l', 'data/pg.log', '-o', '-h 127.0.0.1 -p 5432', '-w') ?? 1;
}
