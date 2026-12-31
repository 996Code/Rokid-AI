// 导出清单与「import 闭合」校验：纯计算、无副作用，给 export-studio.mjs 和 test/export-plan.test.mjs 共用。
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

// 与 aix pack 的收录范围一致：按 app.json 的声明 + lib / data 目录推导，新增页面 / 组件 / 菜谱时无需改这里。
// data/ 以下划线开头的文件（_template.js）和 .js 以外的文件（README.md）不导出，与 .aixignore 保持一致。
export function runtimeFiles(projectDir) {
  const app = JSON.parse(readFileSync(join(projectDir, 'app.json'), 'utf8'));
  const files = ['app.js', 'app.json'];
  for (const page of app.pages || []) files.push(`${page}.ink`);
  for (const widget of app.widgets || []) files.push(`${widget.path}.ink`);
  for (const entry of readdirSync(join(projectDir, 'lib'))) if (entry.endsWith('.js')) files.push(`lib/${entry}`);
  walkJs(projectDir, 'data', files);
  return files;
}

function walkJs(projectDir, dir, out) {
  for (const entry of readdirSync(join(projectDir, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walkJs(projectDir, rel, out);
    else if (entry.name.endsWith('.js') && !entry.name.startsWith('_')) out.push(rel);
  }
}

// 一行里紧跟在 from / import / import( 后面的引号串 = 模块说明符
const SPECIFIER = /\b(?:from|import)\s*\(?\s*['"]([^'"\n]+)['"]/g;

// 导出清单必须对 import 闭合：源码树里被引用的文件如果没进清单（例如 data/ 里下划线开头的模板），
// 本地 preview / 测试照样能跑，但 Studio 导入后一加载就缺模块。返回 [{ file, specifier }]。
export function missingImports(files, projectDir) {
  const exported = new Set(files);
  const missing = [];
  for (const rel of files) {
    if (!/\.(js|ink)$/.test(rel)) continue;
    for (const line of readFileSync(join(projectDir, rel), 'utf8').split('\n')) {
      const text = line.trim();
      if (text.startsWith('//') || text.startsWith('*')) continue; // 注释里的 import 不算
      for (const [, specifier] of line.matchAll(SPECIFIER)) {
        if (!specifier.startsWith('.') && !specifier.startsWith('/')) continue; // 裸模块名（平台内置）不归导出管
        const target = posix.normalize(specifier.startsWith('/') ? specifier.slice(1) : posix.join(posix.dirname(rel), specifier));
        if (!exported.has(target)) missing.push({ file: rel, specifier });
      }
    }
  }
  return missing;
}
