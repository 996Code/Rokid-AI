// 'language-model' 模块桩：行为由测试文件通过 globals 控制。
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
    return { __stub: true, options };
  },
};
