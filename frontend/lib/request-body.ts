// Count bytes during consumption, even for streams without a declared length.
export class BodyLimit extends Error {}

export async function boundedBytes(
  req: Request,
  max: number,
): Promise<ArrayBuffer> {
  if (Number(req.headers.get("content-length")) > max) throw new BodyLimit();
  const reader = req.body?.getReader();
  if (!reader) return new ArrayBuffer(0);
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        void reader.cancel().catch(() => {});
        throw new BodyLimit();
      }
      if (value.byteLength) parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes.buffer;
}

export async function boundedText(req: Request, max: number) {
  return new TextDecoder("utf-8", { fatal: true }).decode(
    await boundedBytes(req, max),
  );
}

export function sameOriginJson(req: Request, expected?: string) {
  const from = req.headers.get("origin");
  if (!from || !URL.canParse(from)) return false;
  const url = new URL(from);
  return (
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.origin === from &&
    url.host === req.headers.get("host") &&
    (!expected || expected === from) &&
    req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ===
      "application/json"
  );
}
