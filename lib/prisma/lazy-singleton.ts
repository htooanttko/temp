/** Create a lazily initialized singleton that can be reused across requests. */
export function createLazySingleton<T>(factory: () => T): () => T {
  let instance: T | undefined;

  return () => {
    if (instance === undefined) instance = factory();
    return instance;
  };
}
