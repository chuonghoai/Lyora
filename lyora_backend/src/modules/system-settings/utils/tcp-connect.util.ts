import { connect } from 'node:net';

export interface TcpEndpoint {
  host: string;
  port: number;
}

/** Đo thời gian mở một kết nối TCP mới (gồm phân giải DNS); trả về null nếu không kết nối được. */
export function measureTcpConnectMs(
  endpoint: TcpEndpoint,
  timeoutMs = 5000,
): Promise<number | null> {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    const socket = connect(endpoint);
    const finish = (value: number | null) => {
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs, () => finish(null));
    socket.once('connect', () => finish(performance.now() - startedAt));
    socket.once('error', () => finish(null));
  });
}

export function parseEndpoint(
  url: string | undefined,
  defaultPort: number,
): TcpEndpoint | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.hostname
      ? { host: parsed.hostname, port: Number(parsed.port) || defaultPort }
      : null;
  } catch {
    return null;
  }
}
