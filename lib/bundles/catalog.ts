import type { PortableWorkflow } from "../workflows/portable";

// Ready-made workflows for common MSP jobs, installed in one go. A bundle's action steps name the
// app by its store slug, so it works whatever the installed app is called. Each bundle lists the
// apps and variables it needs, so the install page can show what's missing first.

export type Bundle = {
  slug: string;
  name: string;
  summary: string;
  apps: string[];
  variables: { name: string; why: string; secret?: boolean }[];
  afterInstall: string[];
  workflows: PortableWorkflow[];
};

const io = (body: unknown = {}, path: Record<string, unknown> = {}, query: Record<string, unknown> = {}) => ({ path, query, body });

const onboarding: Bundle = {
  slug: "m365-onboarding",
  name: "Onboard a Microsoft 365 user",
  summary: "A form creates the account, sets usage location and assigns a licence.",
  apps: ["microsoft-graph"],
  variables: [{ name: "onboarding_temp_password", why: "The first password new starters get. They must change it when they sign in.", secret: true }],
  afterInstall: ["Publish the form from the workflow's trigger and share its link.", "The form asks for a licence SKU id. Run List licences against a customer to find theirs, or swap the field for a dropdown filled by a workflow."],
  workflows: [
    {
      name: "Onboard Microsoft 365 user",
      triggerType: "form",
      cron: "",
      minutesSaved: 20,
      formOptions: { title: "New starter", submit: "Create account", success: "The account is being created." },
      formFields: [
        { key: "firstName", label: "First name", type: "text", required: true },
        { key: "lastName", label: "Last name", type: "text", required: true },
        { key: "upn", label: "Email address (user principal name)", type: "email", required: true },
        { key: "usageLocation", label: "Country code", type: "text", required: true, defaultValue: "GB", help: "Two letters, needed before a licence can be assigned." },
        { key: "skuId", label: "Licence SKU id", type: "text", required: true },
        { key: "jobTitle", label: "Job title", type: "text", required: false },
      ],
      steps: [
        {
          stepKey: "create",
          app: "microsoft-graph",
          operationId: "create_user",
          input: io({
            accountEnabled: true,
            displayName: "{{ trigger.body.firstName | trim }} {{ trigger.body.lastName | trim }}",
            mailNickname: '{{ trigger.body.upn | split("@") | first }}',
            userPrincipalName: "{{ trigger.body.upn | lower }}",
            usageLocation: "{{ trigger.body.usageLocation | upper }}",
            jobTitle: "{{ trigger.body.jobTitle }}",
            passwordProfile: { password: "{{ vars.onboarding_temp_password }}", forceChangePasswordNextSignIn: true },
          }),
          x: 280,
          y: 0,
        },
        {
          stepKey: "licence",
          app: "microsoft-graph",
          operationId: "assign_license",
          input: io({ addLicenses: [{ skuId: "{{ trigger.body.skuId }}" }], removeLicenses: [] }, { id: "{{ steps.create.json.id }}" }),
          retries: 2,
          x: 560,
          y: 0,
        },
      ],
      edges: [
        { from: "trigger", to: "create", on: "always" },
        { from: "create", to: "licence", on: "success" },
      ],
    },
  ],
};

const offboarding: Bundle = {
  slug: "m365-offboarding",
  name: "Offboard a Microsoft 365 user",
  summary: "Blocks sign-in, signs the user out everywhere and frees their licences.",
  apps: ["microsoft-graph"],
  variables: [],
  afterInstall: ["Publish the form and limit it to signed-in staff in the trigger's settings."],
  workflows: [
    {
      name: "Offboard Microsoft 365 user",
      triggerType: "form",
      cron: "",
      minutesSaved: 30,
      formOptions: { title: "Leaver", submit: "Offboard", success: "Sign-in is being blocked and licences removed." },
      formFields: [
        { key: "upn", label: "Email address (user principal name)", type: "email", required: true },
        { key: "reason", label: "Reason", type: "textarea", required: false },
      ],
      steps: [
        { stepKey: "user", app: "microsoft-graph", operationId: "get_user", input: io({}, { id: "{{ trigger.body.upn }}" }, { $select: "id,userPrincipalName,assignedLicenses" }), x: 280, y: 0 },
        { stepKey: "block", app: "microsoft-graph", operationId: "update_user", input: io({ accountEnabled: false }, { id: "{{ steps.user.json.id }}" }), x: 560, y: 0 },
        { stepKey: "signout", app: "microsoft-graph", operationId: "revoke_sessions", input: io({}, { id: "{{ steps.user.json.id }}" }), x: 840, y: 0 },
        {
          stepKey: "licences",
          app: "microsoft-graph",
          operationId: "assign_license",
          input: io({ addLicenses: [], removeLicenses: '{{ steps.user.json.assignedLicenses | map("skuId") }}' }, { id: "{{ steps.user.json.id }}" }),
          x: 1120,
          y: 0,
        },
      ],
      edges: [
        { from: "trigger", to: "user", on: "always" },
        { from: "user", to: "block", on: "success" },
        { from: "block", to: "signout", on: "success" },
        { from: "signout", to: "licences", on: "success" },
      ],
    },
  ],
};

const licenceCleanup: Bundle = {
  slug: "m365-licence-cleanup",
  name: "Free licences from disabled users",
  summary: "Every Monday, finds disabled accounts that still hold licences and removes them.",
  apps: ["microsoft-graph"],
  variables: [],
  afterInstall: ["Set the workflow to run once for each tenant if each customer has their own Graph credential."],
  workflows: [
    {
      name: "Free licences from disabled users",
      triggerType: "cron",
      cron: "0 6 * * 1",
      minutesSaved: 15,
      steps: [
        { stepKey: "disabled", app: "microsoft-graph", operationId: "list_users", input: io({}, {}, { $filter: "accountEnabled eq false", $select: "id,userPrincipalName,assignedLicenses", $top: "999" }), x: 280, y: 0 },
        {
          stepKey: "licensed",
          kind: "filter",
          app: "",
          operationId: "",
          config: { items: "{{ steps.disabled.json.value }}", where: { left: "{{ item.assignedLicenses | length }}", op: "gt", right: "0" } },
          input: {},
          x: 560,
          y: 0,
        },
        { stepKey: "each", kind: "loop", app: "", operationId: "", config: { items: "{{ steps.licensed.json }}", concurrency: 3 }, input: {}, x: 840, y: 0 },
        {
          stepKey: "remove",
          app: "microsoft-graph",
          operationId: "assign_license",
          input: io({ addLicenses: [], removeLicenses: '{{ item.assignedLicenses | map("skuId") }}' }, { id: "{{ item.id }}" }),
          x: 840,
          y: 160,
        },
      ],
      edges: [
        { from: "trigger", to: "disabled", on: "always" },
        { from: "disabled", to: "licensed", on: "success" },
        { from: "licensed", to: "each", on: "success" },
        { from: "each", to: "remove", on: "success", port: "each" },
      ],
    },
  ],
};

const alertToTicket: Bundle = {
  slug: "ninjaone-alert-to-halopsa",
  name: "NinjaOne alert → HaloPSA ticket",
  summary: "A NinjaOne webhook opens a HaloPSA ticket with the device's details attached.",
  apps: ["ninjaone", "halopsa"],
  variables: [{ name: "halo_client_id", why: "The HaloPSA client new alert tickets go to until you map organisations." }],
  afterInstall: ["Copy the workflow's webhook URL into a NinjaOne webhook notification channel.", "Map NinjaOne organisations to HaloPSA clients with a tenant variable when you're ready."],
  workflows: [
    {
      name: "NinjaOne alert to HaloPSA ticket",
      triggerType: "webhook",
      cron: "",
      minutesSaved: 10,
      steps: [
        { stepKey: "device", app: "ninjaone", operationId: "get_device", input: io({}, { id: "{{ trigger.body.deviceId }}" }), continueOnError: true, x: 280, y: 0 },
        {
          stepKey: "ticket",
          app: "halopsa",
          operationId: "save_tickets",
          input: io([
            {
              summary: '{{ trigger.body.message | default("NinjaOne alert") | truncate(120) }}',
              details: "Device: {{ steps.device.json.systemName | default(trigger.body.deviceId) }}\nOrganisation: {{ steps.device.json.organizationId }}\nSeverity: {{ trigger.body.severity }}\n\n{{ trigger.body | json }}",
              client_id: "{{ vars.halo_client_id | int }}",
            },
          ]),
          x: 560,
          y: 0,
        },
      ],
      edges: [
        { from: "trigger", to: "device", on: "always" },
        { from: "device", to: "ticket", on: "always" },
      ],
    },
  ],
};

const emailToTicket: Bundle = {
  slug: "email-to-halopsa",
  name: "Email → HaloPSA ticket",
  summary: "New mail in a support mailbox becomes a HaloPSA ticket.",
  apps: ["halopsa"],
  variables: [{ name: "halo_client_id", why: "The HaloPSA client emailed tickets go to." }],
  afterInstall: ["Pick the mailbox's IMAP credential in the workflow's trigger, then publish it."],
  workflows: [
    {
      name: "Email to HaloPSA ticket",
      triggerType: "imap",
      cron: "",
      minutesSaved: 5,
      steps: [
        {
          stepKey: "ticket",
          app: "halopsa",
          operationId: "save_tickets",
          input: io([
            {
              summary: '{{ trigger.body.subject | default("(no subject)") | truncate(120) }}',
              details: "From: {{ trigger.body.from }}\n\n{{ trigger.body.text }}",
              client_id: "{{ vars.halo_client_id | int }}",
            },
          ]),
          x: 280,
          y: 0,
        },
      ],
      edges: [{ from: "trigger", to: "ticket", on: "always" }],
    },
  ],
};

export const bundles: Bundle[] = [onboarding, offboarding, licenceCleanup, alertToTicket, emailToTicket];

export function findBundle(slug: string): Bundle | undefined {
  return bundles.find((bundle) => bundle.slug === slug);
}
