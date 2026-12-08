export type FolderNode = { path: string; name: string; count: number; children: FolderNode[] };

const SEPARATOR = " / ";

// "Customers/Acme" and "Customers / Acme " are the same folder.
export function normalizeFolder(value: string): string {
  return value
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .join(SEPARATOR);
}

export function folderTree(folders: string[]): FolderNode[] {
  const root: FolderNode[] = [];
  for (const folder of folders.map(normalizeFolder).filter(Boolean)) {
    let level = root;
    const parts = folder.split(SEPARATOR);
    parts.forEach((name, index) => {
      const path = parts.slice(0, index + 1).join(SEPARATOR);
      let node = level.find((item) => item.path === path);
      if (!node) {
        node = { path, name, count: 0, children: [] };
        level.push(node);
      }
      node.count += 1;
      level = node.children;
    });
  }
  const sort = (nodes: FolderNode[]) => {
    nodes.sort((left, right) => left.name.localeCompare(right.name));
    for (const node of nodes) sort(node.children);
    return nodes;
  };
  return sort(root);
}

// null means every folder, "" means workflows with no folder.
export function inFolder(folder: string, selected: string | null): boolean {
  if (selected === null) return true;
  const normalized = normalizeFolder(folder);
  if (selected === "") return normalized === "";
  return normalized === selected || normalized.startsWith(`${selected}${SEPARATOR}`);
}
