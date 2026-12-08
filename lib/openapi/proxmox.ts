type PveProperty = { type?: string; description?: string; optional?: number | boolean; enum?: string[]; default?: unknown; minimum?: number; maximum?: number };
type PveMethod = { description?: string; name?: string; parameters?: { properties?: Record<string, PveProperty> }; protected?: number; allowtoken?: number };
type PveNode = { path?: string; info?: Record<string, PveMethod>; children?: PveNode[] };

const jsonTypes = new Set(["string", "integer", "number", "boolean", "array", "object"]);

function schemaOf(property: PveProperty) {
  const type = property.type && jsonTypes.has(property.type) ? property.type : "string";
  return {
    type,
    ...(property.description ? { description: property.description } : {}),
    ...(property.enum ? { enum: property.enum } : {}),
    ...(property.default !== undefined ? { default: property.default } : {}),
    ...(type === "array" ? { items: { type: "string" } } : {}),
  };
}

export function extractProxmoxSchema(source: string): PveNode[] {
  const start = source.indexOf("[", source.indexOf("apiSchema"));
  const end = source.search(/\n\];?\s*\n/);
  if (start < 0 || end < start) throw new Error("This does not look like the Proxmox apidoc.js file");
  return JSON.parse(source.slice(start, end + 2)) as PveNode[];
}

export function proxmoxToOpenApi(source: string, title = "Proxmox VE API") {
  const paths: Record<string, Record<string, unknown>> = {};
  const used = new Set<string>();
  const visit = (node: PveNode) => {
    if (node.path && node.info) {
      const pathParams = [...node.path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]!);
      for (const [verb, method] of Object.entries(node.info)) {
        const lower = verb.toLowerCase();
        const properties = method.parameters?.properties ?? {};
        const parameters: unknown[] = pathParams.map((name) => ({ name, in: "path", required: true, schema: schemaOf(properties[name] ?? {}) }));
        const bodyProperties: Record<string, unknown> = {};
        const required: string[] = [];
        for (const [name, property] of Object.entries(properties)) {
          if (pathParams.includes(name)) continue;
          if (lower === "get" || lower === "delete") {
            parameters.push({ name, in: "query", required: !property.optional, schema: schemaOf(property), ...(property.description ? { description: property.description } : {}) });
          } else {
            bodyProperties[name] = schemaOf(property);
            if (!property.optional) required.push(name);
          }
        }
        let operationId = method.name ? `${method.name}` : `${lower}_${node.path.replace(/[^a-zA-Z0-9]+/g, "_")}`;
        if (used.has(operationId)) operationId = `${operationId}_${node.path.replace(/[^a-zA-Z0-9]+/g, "_")}`;
        used.add(operationId);
        paths[node.path] ??= {};
        paths[node.path]![lower] = {
          operationId,
          summary: (method.description ?? "").split("\n")[0]?.slice(0, 160) ?? "",
          description: method.description ?? "",
          parameters,
          ...(Object.keys(bodyProperties).length > 0
            ? { requestBody: { content: { "application/json": { schema: { type: "object", properties: bodyProperties, ...(required.length ? { required } : {}) } } } } }
            : {}),
          responses: { "200": { description: "OK" } },
        };
      }
    }
    for (const child of node.children ?? []) visit(child);
  };
  for (const node of extractProxmoxSchema(source)) visit(node);
  return {
    openapi: "3.0.3",
    info: { title, version: "pve", description: "Converted by TinkerFlow from the Proxmox VE apidoc.js API viewer schema." },
    servers: [{ url: "/api2/json" }],
    components: {
      securitySchemes: { PVEAPIToken: { type: "apiKey", in: "header", name: "Authorization", description: "PVEAPIToken=USER@REALM!TOKENID=SECRET" } },
    },
    security: [{ PVEAPIToken: [] }],
    paths,
  };
}
