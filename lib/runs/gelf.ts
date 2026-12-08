import dgram from "node:dgram";

export async function sendGelf(target: string, fields: Record<string, string | number>) {
  const payload = JSON.stringify({ version: "1.1", host: "tinkerflow", short_message: String(fields.short_message ?? "tinkerflow"), timestamp: Date.now() / 1000, level: fields.level ?? 6, ...prefixed(fields) });
  if (target.startsWith("udp://")) {
    const url = new URL(target);
    const socket = dgram.createSocket("udp4");
    await new Promise<void>((resolve, reject) => {
      socket.send(payload, Number(url.port) || 12201, url.hostname, (error) => {
        socket.close();
        if (error) reject(error);
        else resolve();
      });
    });
    return;
  }
  await fetch(target, { method: "POST", headers: { "content-type": "application/json" }, body: payload });
}

function prefixed(fields: Record<string, string | number>) {
  const extra: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key === "short_message" || key === "level") continue;
    extra[`_${key}`] = value;
  }
  return extra;
}
