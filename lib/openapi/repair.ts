function quoteCount(text: string, quote: string): number {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (quote === '"' && text[index] === "\\") index += 1;
    else if (text[index] === quote) count += 1;
  }
  return count;
}

export function reindentQuotedContinuations(source: string): string {
  const lines = source.split("\n");
  let open: { indent: number; quote: string } | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (open) {
      const indent = line.length - line.trimStart().length;
      if (line.trim() && indent <= open.indent) lines[index] = " ".repeat(open.indent + 2) + line.trimStart();
      if (quoteCount(line, open.quote) % 2 === 1) open = null;
      continue;
    }
    const match = line.match(/^( *)(- )?[^"'#\s][^"'#]*?:\s+(["'])(.*)$/);
    if (match && quoteCount(match[4]!, match[3]!) % 2 === 0) open = { indent: match[1]!.length + (match[2] ? 2 : 0), quote: match[3]! };
  }
  return lines.join("\n");
}
