import type { CatalogApp } from "../store/catalog";
import { header, inlineSpec, obj, path, query } from "./inline";

// Curated packs for the PSA, RMM, documentation and distribution tools MSPs run. Each carries the
// handful of endpoints workflows reach for most: tickets and notes, companies and contacts,
// devices and alerts, licences and users.

const bearer = { type: "http", scheme: "bearer" };
const basic = { type: "http", scheme: "basic" };
const apiKey = (name: string) => ({ type: "apiKey", in: "header", name });
const str = { type: "string" };
const int = { type: "integer" };
const anyObject = { type: "object" };
const icon = (slug: string) => ({ source: "dashboard" as const, slug, format: "svg" as const });

const microsoftGraph: CatalogApp = {
  slug: "microsoft-graph",
  name: "Microsoft 365 (Graph)",
  category: "MSP tools",
  summary: "Users, groups, licences, sign-ins and Intune devices in a customer's Microsoft 365 tenant.",
  icon: icon("microsoft-365"),
  spec: {
    kind: "inline",
    document: inlineSpec("Microsoft Graph", bearer, [
      { method: "get", path: "/users", operationId: "list_users", summary: "List users", parameters: [query("$filter", "For example startswith(displayName,'A')"), query("$select", "For example id,displayName,mail"), query("$top")] },
      { method: "get", path: "/users/{id}", operationId: "get_user", summary: "Get a user", parameters: [path("id", "Object id or user principal name")] },
      {
        method: "post",
        path: "/users",
        operationId: "create_user",
        summary: "Create a user",
        body: obj(
          {
            accountEnabled: { type: "boolean" },
            displayName: str,
            mailNickname: str,
            userPrincipalName: str,
            usageLocation: { type: "string", description: "Two-letter country code, needed before assigning licences" },
            passwordProfile: obj({ password: str, forceChangePasswordNextSignIn: { type: "boolean" } }, ["password"]),
          },
          ["accountEnabled", "displayName", "mailNickname", "userPrincipalName", "passwordProfile"],
        ),
      },
      { method: "patch", path: "/users/{id}", operationId: "update_user", summary: "Update a user", parameters: [path("id")], body: obj({ accountEnabled: { type: "boolean" }, jobTitle: str, department: str, usageLocation: str }) },
      { method: "delete", path: "/users/{id}", operationId: "delete_user", summary: "Delete a user", parameters: [path("id")] },
      { method: "post", path: "/users/{id}/revokeSignInSessions", operationId: "revoke_sessions", summary: "Sign a user out everywhere", parameters: [path("id")] },
      { method: "get", path: "/subscribedSkus", operationId: "list_skus", summary: "List licences the tenant owns" },
      {
        method: "post",
        path: "/users/{id}/assignLicense",
        operationId: "assign_license",
        summary: "Add or remove licences",
        parameters: [path("id")],
        body: obj({ addLicenses: { type: "array", items: obj({ skuId: str }) }, removeLicenses: { type: "array", items: str } }, ["addLicenses", "removeLicenses"]),
      },
      { method: "get", path: "/users/{id}/memberOf", operationId: "list_user_groups", summary: "List a user's groups", parameters: [path("id")] },
      { method: "get", path: "/groups", operationId: "list_groups", summary: "List groups", parameters: [query("$filter"), query("$top")] },
      { method: "post", path: "/groups/{id}/members/$ref", operationId: "add_group_member", summary: "Add a member to a group", parameters: [path("id")], body: obj({ "@odata.id": { type: "string", description: "https://graph.microsoft.com/v1.0/directoryObjects/{user id}" } }, ["@odata.id"]) },
      { method: "delete", path: "/groups/{id}/members/{memberId}/$ref", operationId: "remove_group_member", summary: "Remove a member from a group", parameters: [path("id"), path("memberId")] },
      { method: "get", path: "/auditLogs/signIns", operationId: "list_sign_ins", summary: "List recent sign-ins", parameters: [query("$filter"), query("$top")] },
      { method: "get", path: "/deviceManagement/managedDevices", operationId: "list_devices", summary: "List Intune devices", parameters: [query("$filter"), query("$top")] },
    ]),
  },
  auth: {
    type: "oauth2_client_credentials",
    tokenUrl: "https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token",
    scope: "https://graph.microsoft.com/.default",
    hint: "Register a multi-tenant app in Entra ID with application permissions (User.ReadWrite.All, Group.ReadWrite.All, Directory.Read.All, AuditLog.Read.All). Replace {tenant} in the token URL with your tenant id, then add a credential per customer with their tenant id once they've consented.",
  },
  hostExample: "https://graph.microsoft.com",
  apiPath: "/v1.0",
  audience: ["msp"],
  notes: ["Each customer consents once at https://login.microsoftonline.com/<their tenant id>/adminconsent?client_id=<your app id>.", "Add a per-tenant credential with that customer's token URL so runs for a tenant use their directory."],
  actions: {
    list_users: { label: "List users", description: "Filter with $filter and pick fields with $select.", featured: true },
    get_user: { label: "Get user", description: "By object id or user principal name." },
    create_user: { label: "Create user", description: "Onboarding: display name, UPN, mail nickname, a password and usage location.", featured: true },
    update_user: { label: "Update user", description: "Change details, or set accountEnabled to false to block sign-in." },
    delete_user: { label: "Delete user", description: "Moves the user to deleted items for 30 days." },
    revoke_sessions: { label: "Sign out everywhere", description: "Offboarding: ends every session and refresh token.", featured: true },
    list_skus: { label: "List licences", description: "Each SKU with how many are bought and assigned." },
    assign_license: { label: "Assign or remove licences", description: "SKU ids to add and remove. The user needs a usage location first.", featured: true },
    list_user_groups: { label: "List user's groups", description: "Groups and roles the user belongs to." },
    list_groups: { label: "List groups" },
    add_group_member: { label: "Add to group", description: "Point @odata.id at the user's directory object." },
    remove_group_member: { label: "Remove from group" },
    list_sign_ins: { label: "List sign-ins", description: "Recent sign-ins with location and result. Needs Entra ID P1." },
    list_devices: { label: "List Intune devices", description: "Managed devices with compliance and last check-in." },
  },
};

const connectwise: CatalogApp = {
  slug: "connectwise-psa",
  name: "ConnectWise PSA",
  category: "MSP tools",
  summary: "Service tickets and notes, companies, contacts, boards and time entries.",
  icon: icon("connectwise"),
  spec: {
    kind: "inline",
    document: inlineSpec("ConnectWise PSA", basic, [
      { method: "get", path: "/service/tickets", operationId: "list_tickets", summary: "List tickets", parameters: [header("clientId", "Your ConnectWise developer client id"), query("conditions", "For example status/name='New' and board/name='Help Desk'"), query("orderBy"), query("pageSize")] },
      { method: "get", path: "/service/tickets/{id}", operationId: "get_ticket", summary: "Get a ticket", parameters: [path("id"), header("clientId")] },
      {
        method: "post",
        path: "/service/tickets",
        operationId: "create_ticket",
        summary: "Create a ticket",
        parameters: [header("clientId")],
        body: obj({ summary: str, initialDescription: str, board: obj({ name: str }), company: obj({ identifier: str }), priority: obj({ name: str }) }, ["summary", "company"]),
      },
      {
        method: "patch",
        path: "/service/tickets/{id}",
        operationId: "update_ticket",
        summary: "Update a ticket",
        parameters: [path("id"), header("clientId")],
        body: { type: "array", description: 'JSON Patch, for example [{"op":"replace","path":"status/name","value":"Closed"}]', items: obj({ op: str, path: str, value: {} }, ["op", "path"]) },
      },
      { method: "post", path: "/service/tickets/{id}/notes", operationId: "add_note", summary: "Add a note to a ticket", parameters: [path("id"), header("clientId")], body: obj({ text: str, detailDescriptionFlag: { type: "boolean" }, internalAnalysisFlag: { type: "boolean" } }, ["text"]) },
      { method: "get", path: "/company/companies", operationId: "list_companies", summary: "List companies", parameters: [header("clientId"), query("conditions"), query("pageSize")] },
      { method: "get", path: "/company/contacts", operationId: "list_contacts", summary: "List contacts", parameters: [header("clientId"), query("conditions"), query("childConditions", "For example communicationItems/value='a@b.com'")] },
      { method: "get", path: "/service/boards", operationId: "list_boards", summary: "List service boards", parameters: [header("clientId")] },
      { method: "post", path: "/time/entries", operationId: "add_time", summary: "Add a time entry", parameters: [header("clientId")], body: obj({ chargeToId: int, chargeToType: str, timeStart: str, timeEnd: str, notes: str }, ["chargeToId", "chargeToType", "timeStart"]) },
    ]),
  },
  auth: { type: "basic", hint: "Username is company+publicKey (for example acme+AbC123), password is the private key, from an API member's API keys. Put your developer clientId in the clientId header (a variable works well)." },
  hostExample: "https://api-na.myconnectwise.net",
  apiPath: "/v4_6_release/apis/3.0",
  audience: ["msp"],
  actions: {
    list_tickets: { label: "List tickets", description: "Narrow with conditions, such as status/name='New'.", featured: true },
    get_ticket: { label: "Get ticket" },
    create_ticket: { label: "Create ticket", description: "Summary, company identifier, and optionally board, priority and description.", featured: true },
    update_ticket: { label: "Update ticket", description: "A JSON Patch list, such as replacing status/name.", featured: true },
    add_note: { label: "Add ticket note", description: "Discussion, internal or resolution note.", featured: true },
    list_companies: { label: "List companies" },
    list_contacts: { label: "List contacts", description: "Find a contact by email with childConditions." },
    list_boards: { label: "List boards" },
    add_time: { label: "Add time entry" },
  },
};

const autotaskHeaders = [header("ApiIntegrationcode", "Your Autotask API tracking identifier"), header("UserName", "The API user's username")];
const autotask: CatalogApp = {
  slug: "autotask",
  name: "Autotask PSA",
  category: "MSP tools",
  summary: "Query and create tickets, notes, companies, contacts and time entries.",
  icon: icon("autotask"),
  spec: {
    kind: "inline",
    document: inlineSpec("Autotask REST", apiKey("Secret"), [
      { method: "post", path: "/Tickets/query", operationId: "query_tickets", summary: "Find tickets", parameters: autotaskHeaders, body: obj({ filter: { type: "array", description: 'For example [{"op":"eq","field":"status","value":1}]', items: anyObject }, MaxRecords: int }, ["filter"]) },
      { method: "get", path: "/Tickets/{id}", operationId: "get_ticket", summary: "Get a ticket", parameters: [path("id"), ...autotaskHeaders] },
      { method: "post", path: "/Tickets", operationId: "create_ticket", summary: "Create a ticket", parameters: autotaskHeaders, body: obj({ companyID: int, title: str, description: str, status: int, priority: int, queueID: int }, ["companyID", "title", "status", "priority"]) },
      { method: "patch", path: "/Tickets", operationId: "update_ticket", summary: "Update a ticket", parameters: autotaskHeaders, body: obj({ id: int, status: int, priority: int, assignedResourceID: int }, ["id"]) },
      { method: "post", path: "/Tickets/{parentId}/Notes", operationId: "add_note", summary: "Add a note to a ticket", parameters: [path("parentId"), ...autotaskHeaders], body: obj({ title: str, description: str, noteType: int, publish: int }, ["description", "noteType", "publish"]) },
      { method: "post", path: "/Companies/query", operationId: "query_companies", summary: "Find companies", parameters: autotaskHeaders, body: obj({ filter: { type: "array", items: anyObject } }, ["filter"]) },
      { method: "post", path: "/Contacts/query", operationId: "query_contacts", summary: "Find contacts", parameters: autotaskHeaders, body: obj({ filter: { type: "array", items: anyObject } }, ["filter"]) },
      { method: "post", path: "/TimeEntries", operationId: "add_time", summary: "Add a time entry", parameters: autotaskHeaders, body: obj({ ticketID: int, resourceID: int, dateWorked: str, hoursWorked: { type: "number" }, summaryNotes: str }, ["resourceID", "dateWorked"]) },
    ]),
  },
  auth: { type: "apiKey", header: "Secret", hint: "Create an API user (API Only) in Admin → Resources. The secret goes here; the username and API tracking identifier go in each step's UserName and ApiIntegrationcode headers, best kept as variables." },
  hostExample: "https://webservices5.autotask.net",
  apiPath: "/ATServicesRest/V1.0",
  audience: ["msp"],
  notes: ["Your zone's host is in the response of https://webservices.autotask.net/ATServicesRest/V1.0/zoneInformation?user=<api username>."],
  actions: {
    query_tickets: { label: "Find tickets", description: "A filter list, such as status equals 1 (New).", featured: true },
    get_ticket: { label: "Get ticket" },
    create_ticket: { label: "Create ticket", description: "Company, title, status and priority ids.", featured: true },
    update_ticket: { label: "Update ticket", description: "The ticket id plus the fields to change.", featured: true },
    add_note: { label: "Add ticket note", featured: true },
    query_companies: { label: "Find companies" },
    query_contacts: { label: "Find contacts" },
    add_time: { label: "Add time entry" },
  },
};

const halo: CatalogApp = {
  slug: "halopsa",
  name: "HaloPSA",
  category: "MSP tools",
  summary: "Tickets, actions (notes), clients, users, agents and assets.",
  icon: icon("halopsa"),
  spec: {
    kind: "inline",
    document: inlineSpec("HaloPSA", bearer, [
      { method: "get", path: "/Tickets", operationId: "list_tickets", summary: "List tickets", parameters: [query("search"), query("client_id"), query("status_id"), query("open_only", "true for open tickets"), query("page_size")] },
      { method: "get", path: "/Tickets/{id}", operationId: "get_ticket", summary: "Get a ticket", parameters: [path("id"), query("includedetails", "true for the full record")] },
      { method: "post", path: "/Tickets", operationId: "save_tickets", summary: "Create or update tickets", body: { type: "array", description: "Leave id out to create, include it to update", items: obj({ id: int, summary: str, details: str, client_id: int, tickettype_id: int, priority_id: int, status_id: int }) } },
      { method: "post", path: "/Actions", operationId: "add_action", summary: "Add an action (note) to a ticket", body: { type: "array", items: obj({ ticket_id: int, note: str, outcome: str, hiddenfromuser: { type: "boolean" } }, ["ticket_id", "note"]) } },
      { method: "get", path: "/Client", operationId: "list_clients", summary: "List clients", parameters: [query("search"), query("page_size")] },
      { method: "get", path: "/Users", operationId: "list_users", summary: "List end users", parameters: [query("search"), query("client_id")] },
      { method: "get", path: "/Agent", operationId: "list_agents", summary: "List agents" },
      { method: "get", path: "/Asset", operationId: "list_assets", summary: "List assets", parameters: [query("search"), query("client_id")] },
    ]),
  },
  auth: { type: "oauth2_client_credentials", tokenUrl: "{host}/auth/token", scope: "all", hint: "Configuration → Integrations → HaloPSA API → View Applications → New, with Client ID and Secret (services) and the permissions your workflows need." },
  hostExample: "https://yourcompany.halopsa.com",
  apiPath: "/api",
  audience: ["msp"],
  actions: {
    list_tickets: { label: "List tickets", description: "Search, or filter by client and status.", featured: true },
    get_ticket: { label: "Get ticket" },
    save_tickets: { label: "Create or update ticket", description: "A list of tickets; include id to update one.", featured: true },
    add_action: { label: "Add ticket note", description: "Adds an action with a note, hidden from the user if you like.", featured: true },
    list_clients: { label: "List clients" },
    list_users: { label: "List users" },
    list_agents: { label: "List agents" },
    list_assets: { label: "List assets" },
  },
};

const syncro: CatalogApp = {
  slug: "syncro",
  name: "Syncro",
  category: "MSP tools",
  summary: "Tickets and comments, customers, contacts and assets.",
  icon: icon("syncro"),
  spec: {
    kind: "inline",
    document: inlineSpec("Syncro", apiKey("Authorization"), [
      { method: "get", path: "/tickets", operationId: "list_tickets", summary: "List tickets", parameters: [query("customer_id"), query("status", "For example Not Closed"), query("query")] },
      { method: "get", path: "/tickets/{id}", operationId: "get_ticket", summary: "Get a ticket", parameters: [path("id")] },
      { method: "post", path: "/tickets", operationId: "create_ticket", summary: "Create a ticket", body: obj({ customer_id: int, subject: str, problem_type: str, status: str, comments_attributes: { type: "array", items: obj({ subject: str, body: str, hidden: { type: "boolean" } }) } }, ["customer_id", "subject"]) },
      { method: "post", path: "/tickets/{id}/comment", operationId: "add_comment", summary: "Comment on a ticket", parameters: [path("id")], body: obj({ subject: str, body: str, hidden: { type: "boolean" }, do_not_email: { type: "boolean" } }, ["body"]) },
      { method: "get", path: "/customers", operationId: "list_customers", summary: "List customers", parameters: [query("query"), query("email")] },
      { method: "get", path: "/customers/{id}", operationId: "get_customer", summary: "Get a customer", parameters: [path("id")] },
      { method: "get", path: "/contacts", operationId: "list_contacts", summary: "List contacts", parameters: [query("customer_id")] },
      { method: "get", path: "/customer_assets", operationId: "list_assets", summary: "List assets", parameters: [query("customer_id"), query("query")] },
    ]),
  },
  auth: { type: "apiKey", header: "Authorization", hint: "Admin → API Tokens → New Token, with the permissions your workflows need." },
  hostExample: "https://yourcompany.syncromsp.com",
  apiPath: "/api/v1",
  audience: ["msp"],
  actions: {
    list_tickets: { label: "List tickets", featured: true },
    get_ticket: { label: "Get ticket" },
    create_ticket: { label: "Create ticket", description: "Customer, subject, and optionally a first comment.", featured: true },
    add_comment: { label: "Comment on ticket", description: "Hidden comments stay internal.", featured: true },
    list_customers: { label: "List customers" },
    get_customer: { label: "Get customer" },
    list_contacts: { label: "List contacts" },
    list_assets: { label: "List assets" },
  },
};

const ninja: CatalogApp = {
  slug: "ninjaone",
  name: "NinjaOne",
  category: "MSP tools",
  summary: "Organisations, devices, alerts, patches, scripts and tickets.",
  icon: icon("ninjaone"),
  spec: {
    kind: "inline",
    document: inlineSpec("NinjaOne", bearer, [
      { method: "get", path: "/v2/organizations", operationId: "list_organizations", summary: "List organisations" },
      { method: "get", path: "/v2/devices", operationId: "list_devices", summary: "List devices", parameters: [query("df", "Device filter, for example org=12 or status=APPROVED")] },
      { method: "get", path: "/v2/device/{id}", operationId: "get_device", summary: "Get a device", parameters: [path("id")] },
      { method: "get", path: "/v2/organization/{id}/devices", operationId: "list_org_devices", summary: "List an organisation's devices", parameters: [path("id")] },
      { method: "get", path: "/v2/alerts", operationId: "list_alerts", summary: "List active alerts", parameters: [query("df")] },
      { method: "delete", path: "/v2/alert/{uid}", operationId: "reset_alert", summary: "Reset an alert", parameters: [path("uid")] },
      { method: "get", path: "/v2/queries/os-patches", operationId: "list_os_patches", summary: "Report OS patches", parameters: [query("df"), query("status", "For example PENDING")] },
      { method: "post", path: "/v2/device/{id}/script/run", operationId: "run_script", summary: "Run a script on a device", parameters: [path("id")], body: obj({ type: { type: "string", description: "SCRIPT or ACTION" }, id: int, parameters: str, runAs: str }, ["type", "id"]) },
      { method: "post", path: "/v2/ticketing/ticket", operationId: "create_ticket", summary: "Create a ticket", body: obj({ clientId: int, ticketFormId: int, subject: str, description: obj({ public: { type: "boolean" }, body: str }), status: str }, ["clientId", "ticketFormId", "subject"]) },
    ]),
  },
  auth: { type: "oauth2_client_credentials", tokenUrl: "{host}/ws/oauth/token", scope: "monitoring management", hint: "Administration → Apps → API → Client App IDs → Add, as an API Services (machine-to-machine) app with Monitoring and Management scopes and the Client Credentials grant." },
  hostExample: "https://app.ninjarmm.com",
  audience: ["msp"],
  notes: ["Use your region's host: app., eu., oc. or ca.ninjarmm.com."],
  actions: {
    list_organizations: { label: "List organisations", featured: true },
    list_devices: { label: "List devices", description: "Filter with df, such as org=12.", featured: true },
    get_device: { label: "Get device" },
    list_org_devices: { label: "List organisation's devices" },
    list_alerts: { label: "List alerts", featured: true },
    reset_alert: { label: "Reset alert" },
    list_os_patches: { label: "Report OS patches" },
    run_script: { label: "Run script", description: "A saved script or built-in action by id, with parameters.", featured: true },
    create_ticket: { label: "Create ticket" },
  },
};

const datto: CatalogApp = {
  slug: "datto-rmm",
  name: "Datto RMM",
  category: "MSP tools",
  summary: "Sites, devices, open alerts and quick jobs.",
  icon: icon("datto"),
  spec: {
    kind: "inline",
    document: inlineSpec("Datto RMM", bearer, [
      { method: "get", path: "/v2/account/sites", operationId: "list_sites", summary: "List sites" },
      { method: "get", path: "/v2/site/{siteUid}/devices", operationId: "list_site_devices", summary: "List a site's devices", parameters: [path("siteUid")] },
      { method: "get", path: "/v2/device/{deviceUid}", operationId: "get_device", summary: "Get a device", parameters: [path("deviceUid")] },
      { method: "get", path: "/v2/account/alerts/open", operationId: "list_open_alerts", summary: "List open alerts" },
      { method: "post", path: "/v2/alert/{alertUid}/resolve", operationId: "resolve_alert", summary: "Resolve an alert", parameters: [path("alertUid")] },
      { method: "put", path: "/v2/device/{deviceUid}/quickjob", operationId: "run_quick_job", summary: "Run a component as a quick job", parameters: [path("deviceUid")], body: obj({ jobName: str, jobComponent: obj({ componentUid: str, variables: { type: "array", items: obj({ name: str, value: str }) } }, ["componentUid"]) }, ["jobName", "jobComponent"]) },
    ]),
  },
  auth: { type: "bearer", hint: "Datto RMM issues access tokens from its API keys (Setup → Users → your API user). Paste a current access token; it lasts 100 hours." },
  hostExample: "https://pinotage-api.centrastage.net",
  apiPath: "/api",
  audience: ["msp"],
  notes: ["Your platform's API host is shown with your API keys, for example pinotage, merlot, concord or zinfandel."],
  actions: {
    list_sites: { label: "List sites", featured: true },
    list_site_devices: { label: "List site's devices", featured: true },
    get_device: { label: "Get device" },
    list_open_alerts: { label: "List open alerts", featured: true },
    resolve_alert: { label: "Resolve alert" },
    run_quick_job: { label: "Run quick job", description: "Runs a component on the device, with its variables.", featured: true },
  },
};

const ncentral: CatalogApp = {
  slug: "n-able-ncentral",
  name: "N-able N-central",
  category: "MSP tools",
  summary: "Customers, org units, devices and active issues.",
  icon: icon("n-able"),
  spec: {
    kind: "inline",
    document: inlineSpec("N-central REST", bearer, [
      { method: "get", path: "/customers", operationId: "list_customers", summary: "List customers" },
      { method: "get", path: "/org-units", operationId: "list_org_units", summary: "List organisation units" },
      { method: "get", path: "/devices", operationId: "list_devices", summary: "List devices", parameters: [query("pageSize")] },
      { method: "get", path: "/devices/{deviceId}", operationId: "get_device", summary: "Get a device", parameters: [path("deviceId")] },
      { method: "get", path: "/org-units/{orgUnitId}/active-issues", operationId: "list_active_issues", summary: "List active issues for an org unit", parameters: [path("orgUnitId")] },
    ]),
  },
  auth: { type: "bearer", hint: "Create an API-only user, generate its JSON Web Token, and exchange it at /api/auth/authenticate for an access token to paste here." },
  hostExample: "https://ncentral.example.com",
  apiPath: "/api",
  audience: ["msp"],
  actions: {
    list_customers: { label: "List customers", featured: true },
    list_org_units: { label: "List org units" },
    list_devices: { label: "List devices", featured: true },
    get_device: { label: "Get device" },
    list_active_issues: { label: "List active issues", featured: true },
  },
};

const itGlue: CatalogApp = {
  slug: "it-glue",
  name: "IT Glue",
  category: "MSP tools",
  summary: "Organisations, configurations, contacts, passwords and flexible assets.",
  icon: icon("itglue"),
  spec: {
    kind: "inline",
    document: inlineSpec("IT Glue", apiKey("x-api-key"), [
      { method: "get", path: "/organizations", operationId: "list_organizations", summary: "List organisations", parameters: [query("filter[name]")] },
      { method: "get", path: "/organizations/{id}", operationId: "get_organization", summary: "Get an organisation", parameters: [path("id")] },
      { method: "get", path: "/configurations", operationId: "list_configurations", summary: "List configurations", parameters: [query("filter[organization_id]"), query("filter[serial_number]")] },
      { method: "get", path: "/contacts", operationId: "list_contacts", summary: "List contacts", parameters: [query("filter[organization_id]"), query("filter[primary_email]")] },
      { method: "get", path: "/passwords", operationId: "list_passwords", summary: "List passwords (without values)", parameters: [query("filter[organization_id]"), query("filter[name]")] },
      { method: "get", path: "/flexible_assets", operationId: "list_flexible_assets", summary: "List flexible assets of a type", parameters: [query("filter[flexible_asset_type_id]"), query("filter[organization_id]")] },
    ]),
  },
  auth: { type: "apiKey", header: "x-api-key", hint: "Account → Settings → API Keys → Generate API Key. Allow password access only if workflows need it." },
  hostExample: "https://api.itglue.com",
  audience: ["msp"],
  notes: ["EU accounts use https://api.eu.itglue.com, Australian ones https://api.au.itglue.com."],
  actions: {
    list_organizations: { label: "List organisations", featured: true },
    get_organization: { label: "Get organisation" },
    list_configurations: { label: "List configurations", description: "Find a device by organisation or serial number.", featured: true },
    list_contacts: { label: "List contacts", featured: true },
    list_passwords: { label: "List passwords" },
    list_flexible_assets: { label: "List flexible assets" },
  },
};

const hudu: CatalogApp = {
  slug: "hudu",
  name: "Hudu",
  category: "MSP tools",
  summary: "Companies, assets, articles and websites in your documentation.",
  icon: icon("hudu"),
  spec: {
    kind: "inline",
    document: inlineSpec("Hudu", apiKey("x-api-key"), [
      { method: "get", path: "/companies", operationId: "list_companies", summary: "List companies", parameters: [query("name"), query("search")] },
      { method: "get", path: "/companies/{id}", operationId: "get_company", summary: "Get a company", parameters: [path("id")] },
      { method: "get", path: "/assets", operationId: "list_assets", summary: "List assets", parameters: [query("company_id"), query("asset_layout_id"), query("search")] },
      { method: "post", path: "/companies/{company_id}/assets", operationId: "create_asset", summary: "Create an asset", parameters: [path("company_id")], body: obj({ asset: obj({ name: str, asset_layout_id: int, custom_fields: { type: "array", items: anyObject } }, ["name", "asset_layout_id"]) }, ["asset"]) },
      { method: "get", path: "/articles", operationId: "list_articles", summary: "List articles", parameters: [query("company_id"), query("name")] },
      { method: "post", path: "/articles", operationId: "create_article", summary: "Create an article", body: obj({ article: obj({ name: str, content: str, company_id: int }, ["name", "content"]) }, ["article"]) },
      { method: "get", path: "/websites", operationId: "list_websites", summary: "List monitored websites" },
    ]),
  },
  auth: { type: "apiKey", header: "x-api-key", hint: "Admin → API Keys → New API Key." },
  hostExample: "https://yourcompany.huducloud.com",
  apiPath: "/api/v1",
  audience: ["msp"],
  actions: {
    list_companies: { label: "List companies", featured: true },
    get_company: { label: "Get company" },
    list_assets: { label: "List assets", featured: true },
    create_asset: { label: "Create asset", description: "Name, asset layout id and custom fields.", featured: true },
    list_articles: { label: "List articles" },
    create_article: { label: "Create article" },
    list_websites: { label: "List websites" },
  },
};

const pax8: CatalogApp = {
  slug: "pax8",
  name: "Pax8",
  category: "MSP tools",
  summary: "Companies, products, subscriptions and orders in the Pax8 marketplace.",
  icon: icon("pax8"),
  spec: {
    kind: "inline",
    document: inlineSpec("Pax8", bearer, [
      { method: "get", path: "/companies", operationId: "list_companies", summary: "List companies", parameters: [query("page"), query("size")] },
      { method: "get", path: "/companies/{companyId}", operationId: "get_company", summary: "Get a company", parameters: [path("companyId")] },
      { method: "get", path: "/subscriptions", operationId: "list_subscriptions", summary: "List subscriptions", parameters: [query("companyId"), query("status", "For example Active")] },
      { method: "get", path: "/subscriptions/{subscriptionId}", operationId: "get_subscription", summary: "Get a subscription", parameters: [path("subscriptionId")] },
      { method: "put", path: "/subscriptions/{subscriptionId}", operationId: "update_subscription", summary: "Change a subscription's quantity", parameters: [path("subscriptionId")], body: obj({ quantity: int }, ["quantity"]) },
      { method: "get", path: "/products", operationId: "list_products", summary: "List products", parameters: [query("vendorName"), query("page")] },
      { method: "post", path: "/orders", operationId: "create_order", summary: "Place an order", body: obj({ companyId: str, lineItems: { type: "array", items: obj({ productId: str, quantity: int, billingTerm: str }, ["productId", "quantity"]) } }, ["companyId", "lineItems"]) },
    ]),
  },
  auth: { type: "oauth2_client_credentials", tokenUrl: "https://login.pax8.com/oauth/token", audience: "https://api.pax8.com", hint: "Pax8 portal → Integrations → API credentials → Create, then paste the client id and secret." },
  hostExample: "https://api.pax8.com",
  apiPath: "/v1",
  audience: ["msp"],
  actions: {
    list_companies: { label: "List companies", featured: true },
    get_company: { label: "Get company" },
    list_subscriptions: { label: "List subscriptions", description: "Per company and status, with quantity and price.", featured: true },
    get_subscription: { label: "Get subscription" },
    update_subscription: { label: "Change licence count", description: "Sets the quantity; billing terms decide whether it can go down.", featured: true },
    list_products: { label: "List products" },
    create_order: { label: "Place order" },
  },
};

export const mspPacks: CatalogApp[] = [microsoftGraph, connectwise, autotask, halo, syncro, ninja, datto, ncentral, itGlue, hudu, pax8];
