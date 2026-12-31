// 导出给 AIUI Studio 的干净工程：只含 aix pack 会打进包里的运行文件（app.js / app.json / lib / pages / widgets / data），
// 不带 node_modules、测试、文档、skill。两种用途：
//   node docs/export-studio.mjs          → 复制到 ../cook-coach-studio/（仓库外），供 Studio「本地导入」或手工检查
//   node docs/export-studio.mjs --push   → 另外把这棵树作为孤儿分支 studio 提交并推送，供 Studio「GitHub 导入」
//                                          地址填 https://github.com/996Code/Rokid-AI/tree/studio
// Studio 的 GitHub 导入是只读快照（不会回写），所以每次要更新云端工程就重跑 --push 再导入一次。
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimeFiles, missingImports } from './export-plan.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = resolve(projectDir, '..');
const outDir = resolve(projectDir, '..', '..', 'cook-coach-studio');
const branch = 'studio';

const files = runtimeFiles(projectDir);
// 导出树必须自洽：引用了没导出的文件（典型：data/ 里下划线开头的模板），Studio 导入后一加载就缺模块
const missing = missingImports(files, projectDir);
if (missing.length) {
  throw new Error(`导出清单里有解析不到的 import（补进导出范围，或改掉引用）：\n  ${missing.map((m) => `${m.file} → ${m.specifier}`).join('\n  ')}`);
}
rmSync(outDir, { recursive: true, force: true });
for (const rel of files) {
  const src = join(projectDir, rel);
  if (!existsSync(src)) throw new Error(`app.json 声明的文件不存在：${rel}`);
  mkdirSync(dirname(join(outDir, rel)), { recursive: true });
  cpSync(src, join(outDir, rel));
}
console.log(`[export-studio] ${files.length} 个运行文件 → ${outDir}`);

if (process.argv.includes('--push')) {
  // 用临时索引 + 指定 work-tree 提交，不碰主工作区的索引和分支；studio 每次在上一提交之上追加，不需要 force push
  const indexPath = join(repoDir, '.git', 'studio-index');
  const git = (args) => execFileSync('git', args, { cwd: repoDir, env: { ...process.env, GIT_INDEX_FILE: indexPath }, encoding: 'utf8' }).trim();
  rmSync(indexPath, { force: true });
  git(['read-tree', '--empty']);
  git(['--work-tree', outDir, 'add', '-A']);
  const tree = git(['write-tree']);
  // 分支首次推送时不存在，rev-parse 会以非零退出——用 spawnSync 容错
  const parent = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: repoDir, encoding: 'utf8' }).stdout.trim();
  const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoDir, encoding: 'utf8' }).trim();
  const message = `studio: 导出 cook-coach 运行文件（对应 main@${head}）——供 AIUI Studio GitHub 导入`;
  const commitArgs = ['commit-tree', tree, '-m', message];
  if (parent) commitArgs.push('-p', parent);
  const commit = git(commitArgs);
  git(['update-ref', `refs/heads/${branch}`, commit]);
  execFileSync('git', ['push', 'origin', `${branch}:${branch}`], { cwd: repoDir, stdio: 'inherit', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  rmSync(indexPath, { force: true });
  console.log(`[export-studio] 已推送 ${branch} → ${commit.slice(0, 7)}（对应 main@${head}）；Studio 导入地址：https://github.com/996Code/Rokid-AI/tree/${branch}`);
}
