import net from "node:net";
import tls from "node:tls";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { assertRemoteHost } from "./builtin";

export async function sendSmtp(message: {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  allowPrivateNetwork?: boolean;
}): Promise<void> {
  if (!message.host || !message.from || !message.to) throw new Error("SMTP needs a host, a from address, and a recipient.");
  const address = isIP(message.host) ? message.host : (await lookup(message.host)).address;
  assertRemoteHost(message.host, address, message.allowPrivateNetwork === true);

  const implicit = message.secure || message.port === 465;
  let socket: net.Socket = implicit
    ? tls.connect({ host: message.host, port: message.port, servername: message.host })
    : net.connect({ host: message.host, port: message.port });
  const session = new SmtpSession(socket);
  await onceOpen(socket, implicit);
  await session.expect("220");
  session.write("EHLO tinkerflow");
  const hello = await session.expect("250");
  if (!implicit && /STARTTLS/i.test(hello)) {
    session.write("STARTTLS");
    await session.expect("220");
    const secure = tls.connect({ socket, servername: message.host });
    session.rebind(secure);
    await onceOpen(secure, true);
    socket = secure;
    session.write("EHLO tinkerflow");
    await session.expect("250");
  }
  if (message.username) {
    session.write("AUTH LOGIN");
    await session.expect("334");
    session.write(Buffer.from(message.username).toString("base64"));
    await session.expect("334");
    session.write(Buffer.from(message.password).toString("base64"));
    await session.expect("235");
  }
  session.write(`MAIL FROM:<${message.from}>`);
  await session.expect("250");
  session.write(`RCPT TO:<${message.to}>`);
  await session.expect("250");
  session.write("DATA");
  await session.expect("354");
  const subject = message.subject.replace(/[\r\n]/g, " ");
  const body = message.text.replace(/^\./gm, "..");
  socket.write(`Subject: ${subject}\r\nTo: ${message.to}\r\nFrom: ${message.from}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}\r\n.\r\n`);
  await session.expect("250");
  session.write("QUIT");
  socket.end();
}

class SmtpSession {
  private socket: net.Socket;
  private pending: string[] = [];
  private buffer = "";
  private wait: ((line: string) => void) | null = null;

  constructor(socket: net.Socket) {
    this.socket = socket;
    this.socket.setTimeout(20_000);
    this.listen();
  }

  rebind(socket: net.Socket) {
    this.socket.removeAllListeners("data");
    this.socket = socket;
    this.socket.setTimeout(20_000);
    this.buffer = "";
    this.listen();
  }

  write(line: string) {
    this.socket.write(`${line}\r\n`);
  }

  async expect(code: string) {
    const lines: string[] = [];
    for (;;) {
      const line = await this.readLine();
      lines.push(line);
      if (line.length < 4 || line[3] !== "-") break;
    }
    const last = lines.at(-1) ?? "";
    if (!last.startsWith(code)) throw new Error(`SMTP ${last.slice(0, 160)}`);
    return lines.join("\n");
  }

  private listen() {
    this.socket.on("data", (chunk: Buffer) => {
      this.buffer += chunk.toString();
      let end = this.buffer.indexOf("\n");
      while (end >= 0) {
        const line = this.buffer.slice(0, end).replace(/\r$/, "");
        this.buffer = this.buffer.slice(end + 1);
        if (this.wait) {
          const resolve = this.wait;
          this.wait = null;
          resolve(line);
        } else this.pending.push(line);
        end = this.buffer.indexOf("\n");
      }
    });
  }

  private readLine() {
    const queued = this.pending.shift();
    if (queued !== undefined) return Promise.resolve(queued);
    return new Promise<string>((resolve, reject) => {
      this.wait = resolve;
      this.socket.once("error", reject);
      this.socket.once("timeout", () => reject(new Error("The SMTP server did not answer.")));
    });
  }
}

function onceOpen(socket: net.Socket, tlsSocket: boolean) {
  return new Promise<void>((resolve, reject) => {
    socket.once(tlsSocket ? "secureConnect" : "connect", () => resolve());
    socket.once("error", reject);
  });
}
