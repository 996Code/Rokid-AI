// 菜谱数据体检：npm run data:check [-- --strict] [-- --only <id>]
//   1) schema 校验（运行时也会跑，坏数据直接起不来）
//   2) 内容 lint：有计时没写怎么判断到位、食材列了没用到、总时长盖不住计时、字数超限、标签不在词表……
//   3) 清单核对：data/recipes/ 下每个菜谱文件都要在 index.js 登记
// 输出汇总表 + 逐条告警。error 退出码 1；--strict 下 warning 也算失败（50 道菜齐了之后开）。
// --only <id>：只体检 data/recipes/<id>.js 这一个文件（不查清单）——加菜时先查这一道，再登记。
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RECIPES } from '../data/recipes/index.js';
import { CONFIG } from '../data/config.js';
import { lintRecipe, lintRecipeList, totalSeconds, timersOf } from '../lib/recipes.js';

const dataDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'recipes');
const argv = process.argv.slice(2);

// ───────── 单文件模式：--only <id> ─────────
const onlyAt = argv.indexOf('--only');
if (onlyAt >= 0) {
  const id = argv[onlyAt + 1];
  if (!id || !/^[a-z0-9-]+$/.test(id)) {
    console.error('用法：npm run data:check -- --only <菜谱 id>，例如 --only mapo-tofu');
    process.exit(2);
  }
  let recipe;
  try {
    recipe = (await import(pathToFileURL(join(dataDir, `${id}.js`)).href)).default;
  } catch (error) {
    console.error(`读不到 data/recipes/${id}.js：${error.message}`);
    process.exit(2);
  }
  const { errors, warnings } = lintRecipe(recipe);
  console.log(`${recipe.name}（${id}）· ${recipe.minutes} 分钟 · ${recipe.steps.length} 步 · 计时 ${Math.round(totalSeconds(recipe) / 60)} 分钟 · 食材 ${recipe.ingredients.length} 种 · qa ${(recipe.qa || []).length}`);
  for (const w of warnings) console.log(`  告警：${w}`);
  for (const e of errors) console.error(`  错误：${e}`);
  console.log(errors.length ? `\n失败：${errors.length} error，${warnings.length} warning` : `\n通过：0 error，${warnings.length} warning`);
  process.exit(errors.length || (argv.includes('--strict') && warnings.length) ? 1 : 0);
}

const strict = argv.includes('--strict');

// 3) 清单核对
const files = readdirSync(dataDir).filter((f) => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_'));
const registered = new Set([...readFileSync(join(dataDir, 'index.js'), 'utf8').matchAll(/from '\.\/([\w-]+)\.js'/g)].map((m) => `${m[1]}.js`));
const errors = [];
for (const f of files) if (!registered.has(f)) errors.push(`data/recipes/${f} 没有在 index.js 里登记`);
for (const f of registered) if (!files.includes(f)) errors.push(`index.js 登记了不存在的文件 ./${f}`);

// 1 + 2) schema + lint
const lint = lintRecipeList(RECIPES);
errors.push(...lint.errors);

// 汇总表
const pad = (s, n) => String(s).padEnd(n);
console.log(`菜谱 ${RECIPES.length} 道（目标 50）；config.step.advanceOnDone = ${CONFIG.step.advanceOnDone}（简写步骤到点${CONFIG.step.advanceOnDone ? '自动' : '不自动'}推进）`);
console.log(`${pad('id', 18)}${pad('菜名', 10)}${pad('分钟', 6)}${pad('步骤', 6)}${pad('计时步', 8)}${pad('自动推进', 10)}${pad('qa', 4)}告警`);
for (const r of RECIPES) {
  const timed = r.steps.filter((s) => timersOf(s).length > 0).length;
  const auto = r.steps.filter((s) => timersOf(s).some((t) => t.advanceOnDone)).length;
  const warns = lint.warnings.filter((w) => w.id === r.id).length;
  console.log(`${pad(r.id, 18)}${pad(r.name, 10)}${pad(r.minutes, 6)}${pad(r.steps.length, 6)}${pad(timed, 8)}${pad(auto, 10)}${pad((r.qa || []).length, 4)}${warns || ''}`);
}
const byId = new Map(RECIPES.map((r) => [r.id, r]));
console.log(`\n计时总和（秒）：${RECIPES.map((r) => `${r.id}=${totalSeconds(r)}`).join('  ')}`);

if (lint.warnings.length) {
  console.log('\n告警（warning）：');
  for (const w of lint.warnings) console.log(`  ${w.id}（${byId.get(w.id)?.name ?? '?'}）${w.message}`);
}
if (errors.length) {
  console.log('\n错误（error）：');
  for (const e of errors) console.log(`  ${e}`);
  process.exit(1);
}
if (strict && lint.warnings.length) {
  console.error('\n--strict：有告警即失败');
  process.exit(1);
}
console.log(`\n通过：0 error，${lint.warnings.length} warning`);
