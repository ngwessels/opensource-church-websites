/**
 * Resolves `@/` and `server-only` for node:test. Not used by the Next.js build.
 * @param {string} specifier
 * @param {object} context
 * @param {(specifier: string, context: object) => Promise<object>} nextResolve
 */
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return nextResolve(new URL("./server-only-stub.js", import.meta.url).href, context);
  }
  if (specifier.startsWith("@/")) {
    const target = specifier.slice(2).endsWith(".js") ? specifier.slice(2) : `${specifier.slice(2)}.js`;
    return nextResolve(new URL(`../../${target}`, import.meta.url).href, context);
  }
  return nextResolve(specifier, context);
}
