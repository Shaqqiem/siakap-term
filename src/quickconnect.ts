import type { RedactedSession } from "./api";

/** Parse a destination only; never accept passwords or URL syntax. */
export function parseQuickConnect(value: string): { user: string; host: string; port: number } | null {
  const match = /^([^@\s\x00-\x1f\x7f:/]+)@(\[[0-9a-fA-F:.]+\]|[a-zA-Z0-9_.-]+)(?::([0-9]{1,5}))?$/.exec(value.trim());
  if (!match) return null;
  const [, user, rawHost, rawPort] = match;
  const host = rawHost.replace(/^\[|\]$/g, "");
  const port = rawPort === undefined ? 22 : Number(rawPort);
  if (user.length > 64 || host.length > 253 || host.startsWith("-") || port < 1 || port > 65535) return null;
  return { user, host, port };
}

export function quickSession(target: NonNullable<ReturnType<typeof parseQuickConnect>>): RedactedSession {
  const host = target.host.includes(":") ? `[${target.host}]` : target.host;
  return { ...target, id: "", name: `${target.user}@${host}:${target.port}`, folder: "", kind: "ssh", auth: "auto", keyPath: "", shell: "", postConnectMacro: null, serial: { port: "", baud: 9600, dataBits: 8, parity: "none", stopBits: 1, flow: "none" }, startupScript: "", startupEnabled: false, startupDir: "", hasPassword: false };
}
