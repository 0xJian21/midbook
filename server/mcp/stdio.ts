// MCP stdio transport: Content-Length framed JSON-RPC, same as the protocol spec.
import { handleMcpRequest, type JsonRpcReq, type RpcDeps } from "./rpc.ts"

export function encodeFrame(msg: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(msg), "utf8")
  return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "utf8"), body])
}

export async function* readFrames(input: AsyncIterable<Buffer | string>): AsyncGenerator<JsonRpcReq> {
  let buf = Buffer.alloc(0)
  for await (const chunk of input) {
    buf = Buffer.concat([buf, typeof chunk === "string" ? Buffer.from(chunk) : chunk])
    while (true) {
      const headerEnd = buf.indexOf("\r\n\r\n")
      if (headerEnd < 0) break
      const header = buf.subarray(0, headerEnd).toString("utf8")
      const m = /Content-Length:\s*(\d+)/i.exec(header)
      if (!m) {
        buf = buf.subarray(headerEnd + 4)
        continue
      }
      const len = Number(m[1])
      const start = headerEnd + 4
      if (buf.length < start + len) break
      const text = buf.subarray(start, start + len).toString("utf8")
      buf = buf.subarray(start + len)
      yield JSON.parse(text) as JsonRpcReq
    }
  }
}

export async function serveStdio(
  stdin: AsyncIterable<Buffer | string>,
  stdout: { write: (buf: Buffer) => void },
  deps: RpcDeps = {},
): Promise<void> {
  for await (const msg of readFrames(stdin)) {
    const out = await handleMcpRequest(msg, deps)
    if (out) stdout.write(encodeFrame(out))
  }
}
