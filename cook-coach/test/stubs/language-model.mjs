// 'language-model' 模块桩：行为由测试文件通过 globals 控制。
//   __lmAvailability = 'available' | 'unavailable'；__lmAvailabilityThrow / __lmCreateThrow 让对应步骤抛错
//   __lmPrompt = string | (input, options) => string | Promise<string>：session.prompt() 的返回（缺省返回空串）
//   __lmPrompts：每次 prompt 的输入都会 push 进来，供断言提示词内容；__lmDestroyed：destroy() 被调用的次数
export const LanguageModel = {
  async availability() {
    const g = globalThis;
    if (g.__lmAvailabilityThrow) throw new Error('boom');
    return g.__lmAvailability || 'available';
  },
  async create(options) {
    const g = globalThis;
    if (g.__lmCreateThrow) throw new Error('create failed');
    g.__lmCreateOptions = options;
    g.__lmDestroyed = g.__lmDestroyed || 0;
    g.__lmPrompts = g.__lmPrompts || [];
    return {
      __stub: true,
      options,
      async prompt(input) {
        g.__lmPrompts.push(input);
        return typeof g.__lmPrompt === 'function' ? g.__lmPrompt(input, options) : (g.__lmPrompt ?? '');
      },
      destroy() { g.__lmDestroyed += 1; },
    };
  },
};
