import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import tls from "node:tls";
import { assertRemoteHost } from "./builtin";

export type MailMessage = { uid: string; from: string; subject: string; text: string };

export async function fetchUnseenMail(input: {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  mailbox: string;
  allowPrivateNetwork: boolean;
  limit?: number;
}): Promise<MailMessage[]> {
  if (!input.host || !input.username || !input.password) throw new Error("IMAP needs a host, a username, and a password.");
  const address = isIP(input.host) ? input.host : (await lookup(input.host)).address;
  assertRemoteHost(input.host, address, input.allowPrivateNetwork);
  const socket = tls.connect({ host: input.host, port: input.port || 993, servername: input.host, rejectUnauthorized: true });
  const client = new ImapSession(socket);
  try {
    await client.ready();
    await client.command(`LOGIN ${quote(input.username)} ${quote(input.password)}`);
    await client.command(`SELECT ${quote(input.mailbox || "INBOX")}`);
    const search = await client.command("UID SEARCH UNSEEN");
    const uids = parseSearch(search).slice(0, input.limit ?? 10);
    const messages: MailMessage[] = [];
    for (const uid of uids) {
      const fetched = await client.command(`UID FETCH ${uid} (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)] BODY.PEEK[TEXT]<0.8000>)`);
      messages.push({ uid, ...parseFetched(fetched) });
      await client.command(`UID STORE ${uid} +FLAGS (\\Seen)`);
    }
    await client.command("LOGOUT");
    return messages;
  } finally {
    socket.end();
  }
}

export function parseSearch(text: string): string[] {
  const line = text.split(/\r?\n/).find((item) => item.toUpperCase().startsWith("* SEARCH"));
  if (!line) return [];
  return line.slice(8).trim().split(/\s+/).filter((item) => /^\d+$/.test(item));
}

export function parseFetched(text: string): { from: string; subject: string; text: string } {
  const from = text.match(/^From:\s*(.+)$/im)?.[1]?.trim() ?? "";
  const subject = text.match(/^Subject:\s*(.+)$/im)?.[1]?.trim() ?? "";
  const parts = text.split(/\r?\n\r?\n/);
  const body = parts.length > 1 ? parts.slice(1).join("\n\n") : "";
  return { from, subject, text: body.replace(/\r/g, "").slice(0, 8000) };
}

function quote(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

class ImapSession {
  private buffer = "";
  private waiters: { test: (buffer: string) => boolean; resolve: (buffer: string) => void }[] = [];
  private tag = 0;

  constructor(private readonly socket: tls.TLSSocket) {
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      this.buffer += chunk;
      this.pump();
    });
  }

  ready() {
    return this.waitFor((buffer) => buffer.includes("\n"));
  }

  command(line: string) {
    const tag = `A${++this.tag}`;
    this.socket.write(`${tag} ${line}\r\n`);
    return this.waitFor((buffer) => new RegExp(`(?:^|\\n)${tag} (OK|NO|BAD)`, "i").test(buffer)).then((buffer) => {
      if (new RegExp(`(?:^|\\n)${tag} (NO|BAD)`, "i").test(buffer)) throw new Error(buffer.trim().split("\n").at(-1) || "IMAP refused the command.");
      const result = this.buffer;
      this.buffer = "";
      return result;
    });
  }

  private waitFor(test: (buffer: string) => boolean) {
    if (test(this.buffer)) return Promise.resolve(this.buffer);
    return new Promise<string>((resolve) => {
      this.waiters.push({ test, resolve });
    });
  }

  private pump() {
    this.waiters = this.waiters.filter((waiter) => {
      if (!waiter.test(this.buffer)) return true;
      waiter.resolve(this.buffer);
      return false;
    });
  }
}
