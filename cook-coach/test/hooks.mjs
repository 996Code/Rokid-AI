// 解析钩子：仅拦截 'language-model'，其余交给 Node 默认解析。
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'language-model') {
    return { url: new URL('./stubs/language-model.mjs', import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
