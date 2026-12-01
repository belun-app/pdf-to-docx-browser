/** zlib and raw DEFLATE through the Compression Streams API of browsers and Node. */

type Transform = CompressionStream | DecompressionStream;

async function through(stream: Transform, data: Uint8Array): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // A bad stream fails on both ends: the reader reports it, the writer's copy is dropped.
  writer.write(data as Uint8Array<ArrayBuffer>).catch(() => undefined);
  writer.close().catch(() => undefined);
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

const isBlank = (byte: number) => byte === 0x0a || byte === 0x0d || byte === 0x20 || byte === 0;

/**
 * Inflates a PDF stream. Most are zlib-wrapped; a few writers emit raw DEFLATE, and a few count
 * the line end after the data as part of it, which DecompressionStream takes for junk.
 */
export async function inflate(data: Uint8Array): Promise<Uint8Array> {
  for (let end = data.length; ; end--) {
    try {
      return await through(new DecompressionStream("deflate"), data.subarray(0, end));
    } catch {
      if (end <= data.length - 4 || end === 0 || !isBlank(data[end - 1])) break;
    }
  }
  return through(new DecompressionStream("deflate-raw"), data);
}

export const deflate = (data: Uint8Array) => through(new CompressionStream("deflate"), data);

export const deflateRaw = (data: Uint8Array) => through(new CompressionStream("deflate-raw"), data);
