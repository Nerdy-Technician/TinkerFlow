export function mailMark(name: string, color: string) {
  const fill = /^#[0-9a-f]{6}$/i.test(color) ? color : "#3f3f46";
  const letters = (name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2) || "M").toUpperCase();
  const ink = luminance(fill) > 0.62 ? "#1a1a1a" : "#ffffff";
  const size = letters.length > 1 ? 18 : 22;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${fill}"/>
  <text x="32" y="34" text-anchor="middle" dominant-baseline="middle" fill="${ink}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="${size}" font-weight="700">${letters}</text>
</svg>`;
}

function luminance(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const part = ((value >> shift) & 255) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}
