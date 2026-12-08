import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isIP } from "node:net";
import { assertRemoteHost } from "./builtin";

export async function runSsh(input: {
  host: string;
  port: number;
  username: string;
  privateKey: string;
  command: string;
  allowPrivateNetwork: boolean;
}): Promise<string> {
  if (!input.host || !input.username || !input.command) throw new Error("SSH needs a host, a user, and a command.");
  if (!input.privateKey.includes("PRIVATE KEY")) throw new Error("Add an SSH private key on the credential.");
  const address = isIP(input.host) ? input.host : (await import("node:dns/promises")).lookup(input.host).then((result) => result.address);
  assertRemoteHost(input.host, await address, input.allowPrivateNetwork);
  const dir = await mkdtemp(join(tmpdir(), "tinkerflow-ssh-"));
  const keyPath = join(dir, "key");
  await writeFile(keyPath, input.privateKey.endsWith("\n") ? input.privateKey : `${input.privateKey}\n`, { mode: 0o600 });
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(
        "ssh",
        ["-i", keyPath, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new", "-p", String(input.port || 22), `${input.username}@${input.host}`, input.command],
        { timeout: 30_000 },
      );
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });
      child.on("error", () => reject(new Error("ssh is not installed on the worker.")));
      child.on("close", (code) => {
        if (code === 0) resolve(stdout.slice(0, 64_000));
        else reject(new Error(stderr.trim().slice(0, 500) || `SSH exited ${code}.`));
      });
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
