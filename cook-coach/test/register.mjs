// Node 测试用：把 AIUI 内置模块 'language-model' 映射到可控制的桩，生产代码无需改动。
// 用法：node --import ./test/register.mjs --test test/*.test.mjs
import { register } from 'node:module';

register('./hooks.mjs', import.meta.url);
