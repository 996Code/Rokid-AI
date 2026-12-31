// 统计提审材料里各文案块的字符数（去空白），核对赛事字数上限。
import fs from 'node:fs';

const file = process.argv[2];
const md = fs.readFileSync(file, 'utf8');
const blocks = [...md.matchAll(/```\n([\s\S]*?)```/g)].map((m) => m[1].trim());
const count = (s) => s.replace(/\s+/g, '').length;
const lines = (s) => s.split('\n').length;
blocks.forEach((b, i) => {
  const first = b.split('\n')[0].slice(0, 18);
  console.log(`#${i + 1} chars=${count(b)} lines=${lines(b)}  ${first}…`);
});
