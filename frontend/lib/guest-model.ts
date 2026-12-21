export const guestModel = "gemini-3.5-flash-lite";
const secondary = "gemini-3.1-flash-lite";

export class Upstream extends Error {
  status = 502;
}

// Retry only a rejected generation, never a partially delivered stream or
// a quota, credential or input error. Both models use the same guest project.
export async function guestGeneration<T>(
  generate: (model: string) => Promise<T>,
  signal: AbortSignal,
) {
  try {
    return { model: guestModel, result: await generate(guestModel) };
  } catch (error) {
    if (!(error instanceof Upstream) || ![502, 503, 504].includes(error.status))
      throw error;
    signal.throwIfAborted();
    return { model: secondary, result: await generate(secondary) };
  }
}
