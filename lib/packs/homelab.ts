import type { CatalogApp } from "../store/catalog";

type Param = { name: string; in: "path" | "query" | "header"; required?: boolean; description?: string; schema?: Record<string, unknown> };
type Op = { method: string; path: string; operationId: string; summary: string; parameters?: Param[]; body?: Record<string, unknown>; bodyType?: string };

// Builds the small OpenAPI document a pack carries when its app publishes none.
function inlineSpec(title: string, scheme: Record<string, unknown>, ops: Op[]): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const op of ops) {
    paths[op.path] ??= {};
    paths[op.path]![op.method] = {
      operationId: op.operationId,
      summary: op.summary,
      parameters: op.parameters ?? [],
      ...(op.body ? { requestBody: { required: true, content: { [op.bodyType ?? "application/json"]: { schema: op.body } } } } : {}),
      responses: { "200": { description: "OK" } },
    };
  }
  return {
    openapi: "3.0.3",
    info: { title, version: "pack-1" },
    components: { securitySchemes: { auth: scheme } },
    security: [{ auth: [] }],
    paths,
  };
}

const path = (name: string, description?: string): Param => ({ name, in: "path", required: true, description, schema: { type: "string" } });
const query = (name: string, description?: string): Param => ({ name, in: "query", description, schema: { type: "string" } });
// OpenAPI 3.0 rejects an empty required list, so it's left out when nothing is required.
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, ...(required.length > 0 ? { required } : {}) });
const header = (name: string, description?: string): Param => ({ name, in: "header", description, schema: { type: "string" } });

const homeAssistant: CatalogApp = {
  slug: "home-assistant",
  name: "Home Assistant",
  category: "Home & productivity",
  summary: "Read entity states, call services, fire events, and render templates.",
  icon: { source: "dashboard", slug: "home-assistant", format: "svg" },
  spec: {
    kind: "inline",
    document: inlineSpec("Home Assistant REST API", { type: "http", scheme: "bearer" }, [
      { method: "get", path: "/api/", operationId: "ping", summary: "Check the API is running" },
      { method: "get", path: "/api/config", operationId: "get_config", summary: "Get the configuration" },
      { method: "get", path: "/api/states", operationId: "list_states", summary: "List every entity's state" },
      { method: "get", path: "/api/states/{entity_id}", operationId: "get_state", summary: "Get one entity's state", parameters: [path("entity_id", "For example light.kitchen")] },
      {
        method: "post",
        path: "/api/states/{entity_id}",
        operationId: "set_state",
        summary: "Set an entity's state in Home Assistant (not the device)",
        parameters: [path("entity_id")],
        body: obj({ state: { type: "string" }, attributes: { type: "object" } }, ["state"]),
      },
      { method: "get", path: "/api/services", operationId: "list_services", summary: "List services by domain" },
      {
        method: "post",
        path: "/api/services/{domain}/{service}",
        operationId: "call_service",
        summary: "Call a service",
        parameters: [path("domain", "For example light"), path("service", "For example turn_on")],
        body: obj({ entity_id: { type: "string" } }),
      },
      { method: "post", path: "/api/events/{event_type}", operationId: "fire_event", summary: "Fire an event", parameters: [path("event_type")], body: obj({}) },
      { method: "post", path: "/api/template", operationId: "render_template", summary: "Render a template", body: obj({ template: { type: "string" } }, ["template"]) },
      {
        method: "get",
        path: "/api/history/period/{timestamp}",
        operationId: "get_history",
        summary: "Get state history since a time",
        parameters: [path("timestamp", "ISO time, for example 2026-12-08T00:00:00Z"), query("filter_entity_id", "Comma-separated entity ids")],
      },
      { method: "get", path: "/api/logbook/{timestamp}", operationId: "get_logbook", summary: "Get logbook entries since a time", parameters: [path("timestamp"), query("entity")] },
    ]),
  },
  auth: { type: "bearer", hint: "Your profile → Security → Long-lived access tokens → Create token." },
  hostExample: "http://homeassistant.local:8123",
  audience: ["homelab"],
  actions: {
    call_service: { label: "Call a service", description: "Turn things on and off, run scripts and scenes. Domain and service name it, for example light / turn_on.", featured: true },
    get_state: { label: "Get entity state", description: "The current state and attributes of one entity.", featured: true },
    list_states: { label: "List all states", description: "Every entity with its state and attributes.", featured: true },
    render_template: { label: "Render template", description: "Evaluate a Jinja template in Home Assistant and get the text back.", featured: true },
    fire_event: { label: "Fire event", description: "Send a custom event automations can listen for." },
    set_state: { label: "Set entity state", description: "Changes Home Assistant's record only. Use Call a service to control a device." },
    get_history: { label: "Get history", description: "State changes since a time, optionally for some entities." },
    get_logbook: { label: "Get logbook", description: "Logbook entries since a time." },
    list_services: { label: "List services", description: "Every service you can call, by domain." },
    get_config: { label: "Get configuration", description: "Version, location, units and loaded components." },
    ping: { label: "Check connection", description: "Answers when the API is reachable and the token works." },
  },
};

const ntfy: CatalogApp = {
  slug: "ntfy",
  name: "ntfy",
  category: "Home & productivity",
  summary: "Push notifications to phones and desktops, with priority, tags, links and actions.",
  icon: { source: "dashboard", slug: "ntfy", format: "svg" },
  spec: {
    kind: "inline",
    document: inlineSpec("ntfy", { type: "http", scheme: "bearer" }, [
      {
        method: "post",
        path: "/",
        operationId: "publish",
        summary: "Publish a message",
        body: obj(
          {
            topic: { type: "string" },
            message: { type: "string" },
            title: { type: "string" },
            priority: { type: "integer", minimum: 1, maximum: 5, description: "1 min, 3 default, 5 max" },
            tags: { type: "array", items: { type: "string" }, description: "Emoji short codes or labels, for example warning" },
            click: { type: "string", description: "URL to open when the notification is tapped" },
            markdown: { type: "boolean" },
            actions: { type: "array", items: { type: "object" }, description: "Up to three buttons: view, http or broadcast" },
          },
          ["topic"],
        ),
      },
      {
        method: "post",
        path: "/{topic}",
        operationId: "publish_text",
        summary: "Publish plain text to a topic",
        parameters: [path("topic"), header("X-Title"), header("X-Priority", "1 to 5"), header("X-Tags", "Comma-separated")],
        body: { type: "string" },
        bodyType: "text/plain",
      },
    ]),
  },
  auth: { type: "bearer", hint: "Only for protected topics: Account → Access tokens. Leave blank for public topics." },
  hostExample: "https://ntfy.sh",
  audience: ["homelab", "msp"],
  authOptional: true,
  actions: {
    publish: { label: "Send notification", description: "Topic and message, with optional title, priority 1–5, tags, a click URL and up to three action buttons.", featured: true },
    publish_text: { label: "Send plain text", description: "Posts the body as the message. Title, priority and tags go in headers." },
  },
};

const healthchecks: CatalogApp = {
  slug: "healthchecks",
  name: "Healthchecks",
  category: "Infrastructure",
  summary: "Cron and heartbeat monitoring: ping checks from workflows, and pause, resume or list them.",
  icon: { source: "dashboard", slug: "healthchecks", format: "svg" },
  spec: {
    kind: "inline",
    document: inlineSpec("Healthchecks", { type: "apiKey", in: "header", name: "X-Api-Key" }, [
      { method: "get", path: "/api/v3/checks/", operationId: "list_checks", summary: "List checks", parameters: [query("tag"), query("slug")] },
      { method: "get", path: "/api/v3/checks/{uuid}", operationId: "get_check", summary: "Get a check", parameters: [path("uuid")] },
      {
        method: "post",
        path: "/api/v3/checks/",
        operationId: "create_check",
        summary: "Create a check",
        body: obj({ name: { type: "string" }, tags: { type: "string" }, timeout: { type: "integer" }, grace: { type: "integer" }, schedule: { type: "string" }, tz: { type: "string" }, unique: { type: "array", items: { type: "string" } } }),
      },
      { method: "post", path: "/api/v3/checks/{uuid}/pause", operationId: "pause_check", summary: "Pause a check", parameters: [path("uuid")] },
      { method: "post", path: "/api/v3/checks/{uuid}/resume", operationId: "resume_check", summary: "Resume a check", parameters: [path("uuid")] },
      { method: "get", path: "/api/v3/checks/{uuid}/pings/", operationId: "list_pings", summary: "List a check's pings", parameters: [path("uuid")] },
      { method: "post", path: "/ping/{uuid}", operationId: "ping_success", summary: "Ping: success", parameters: [path("uuid")], body: { type: "string" }, bodyType: "text/plain" },
      { method: "post", path: "/ping/{uuid}/start", operationId: "ping_start", summary: "Ping: started", parameters: [path("uuid")] },
      { method: "post", path: "/ping/{uuid}/fail", operationId: "ping_fail", summary: "Ping: failed", parameters: [path("uuid")], body: { type: "string" }, bodyType: "text/plain" },
    ]),
  },
  auth: { type: "apiKey", header: "X-Api-Key", hint: "Project → Settings → API Access → Create API key. Pings need no key." },
  hostExample: "https://healthchecks.io",
  audience: ["homelab", "msp"],
  authOptional: true,
  actions: {
    ping_success: { label: "Ping success", description: "Tell Healthchecks this job ran. The body is kept as the log.", featured: true },
    ping_fail: { label: "Ping failure", description: "Mark the check down now, with an optional log in the body.", featured: true },
    ping_start: { label: "Ping start", description: "Start the timer so Healthchecks can measure how long the job takes." },
    list_checks: { label: "List checks", description: "Every check in the project, optionally by tag or slug.", featured: true },
    get_check: { label: "Get check", description: "Status, last ping and schedule for one check." },
    create_check: { label: "Create check", description: "Pass unique: [\"name\"] to get the existing check back instead of a duplicate." },
    pause_check: { label: "Pause check", description: "Stop alerts until the next ping." },
    resume_check: { label: "Resume check", description: "Resume a paused check." },
    list_pings: { label: "List pings", description: "Recent pings for one check." },
  },
};

export const homelabPacks: CatalogApp[] = [homeAssistant, ntfy, healthchecks];
