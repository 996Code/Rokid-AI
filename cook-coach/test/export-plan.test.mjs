import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimeFiles, missingImports } from '../docs/export-plan.mjs';

const projectDir = fileURLToPath(new URL('..', import.meta.url));

// 和真实工程同构的最小样本：app + lib + data 两层 + 页面；data 里带一个不导出的模板和一份非 .js 文件
function makeProject() {
  const dir = mkdtempSync(join(tmpdir(), 'cc-export-'));
  const write = (rel, content) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), content);
  };
  write('app.json', JSON.stringify({ pages: ['pages/index/index'], widgets: [] }));
  write('app.js', "import { CONFIG } from './data/config.js';\nconsole.log(CONFIG);");
  write('pages/index/index.ink', "<script>import { a } from '../../lib/a.js';\nexport default {}</script>");
  write('lib/a.js', "import { b } from './b.js';\nimport { session } from 'aiui';\nexport const a = () => b(session);");
  write('lib/b.js', 'export const b = 1;');
  write('data/config.js', 'export const CONFIG = { x: 1 };');
  write('data/recipes/index.js', "import x from './x.js';\nexport const RECIPES = [x];");
  write('data/recipes/x.js', "export default { id: 'x' };");
  write('data/recipes/_template.js', "export default { id: 'template' };");
  write('data/README.md', '# 作者指南，不进包');
  return dir;
}

test('runtimeFiles：按 app.json + lib + data 推导导出清单；data 里下划线开头与非 .js 不导出', () => {
  const dir = makeProject();
  try {
    assert.deepEqual(runtimeFiles(dir).sort(), [
      'app.js', 'app.json',
      'data/config.js', 'data/recipes/index.js', 'data/recipes/x.js',
      'lib/a.js', 'lib/b.js',
      'pages/index/index.ink',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('missingImports：相对 import（含动态）必须落在导出清单里；裸模块名与注释不管', () => {
  const dir = makeProject();
  try {
    assert.deepEqual(missingImports(runtimeFiles(dir), dir), []);
    // 引用了不导出的 _template.js：本地源码树里文件在、preview 照跑，但 Studio 导入后缺模块——必须在这里拦下
    writeFileSync(join(dir, 'data/recipes/index.js'), [
      "import t from './_template.js';",
      "import { late } from './late.js';",
      "const m = () => import('./dyn.js');",
      "// import './in-comment.js'",
      "import x from './x.js';",
      'export const RECIPES = [t, late, m, x];',
      '',
    ].join('\n'));
    assert.deepEqual(missingImports(runtimeFiles(dir), dir), [
      { file: 'data/recipes/index.js', specifier: './_template.js' },
      { file: 'data/recipes/index.js', specifier: './late.js' },
      { file: 'data/recipes/index.js', specifier: './dyn.js' },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('真实工程：导出清单对 import 闭合（studio 分支 / .aix 包里不会缺模块）', () => {
  const files = runtimeFiles(projectDir);
  assert.ok(files.includes('data/recipes/index.js'), '菜谱数据要进导出清单');
  assert.ok(!files.some((f) => f.includes('_template')), '模板不导出');
  assert.deepEqual(missingImports(files, projectDir), []);
});
