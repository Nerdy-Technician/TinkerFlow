export type MailKind = "smtp" | "webhook";

export type MailApp = {
  id: string;
  kind: MailKind;
  name: string;
  server: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  hint: string;
  icon: string | null;
  color: string;
  format: string;
  privateNetwork: boolean;
  group: string;
  choice: string;
};

function smtp(app: {
  id: string;
  name: string;
  host: string;
  port?: number;
  secure?: boolean;
  username?: string;
  hint: string;
  icon?: string | null;
  color: string;
  privateNetwork?: boolean;
  group?: string;
  choice?: string;
}): MailApp {
  const port = app.port ?? 587;
  return {
    id: app.id,
    kind: "smtp",
    name: app.name,
    server: app.host ? `${app.host}:${port}` : "Your mail server",
    host: app.host,
    port,
    secure: app.secure ?? port === 465,
    username: app.username ?? "",
    hint: app.hint,
    icon: app.icon ?? null,
    color: app.color,
    format: "",
    privateNetwork: app.privateNetwork ?? false,
    group: app.group ?? "",
    choice: app.choice ?? app.name,
  };
}

function hook(app: {
  id: string;
  name: string;
  server: string;
  hint: string;
  format: string;
  icon?: string | null;
  color: string;
  group?: string;
  choice?: string;
}): MailApp {
  return {
    id: app.id,
    kind: "webhook",
    name: app.name,
    server: app.server,
    host: "",
    port: 0,
    secure: false,
    username: "",
    hint: app.hint,
    icon: app.icon ?? null,
    color: app.color,
    format: app.format,
    privateNetwork: false,
    group: app.group ?? "",
    choice: app.choice ?? app.name,
  };
}

const ses = (region: string, color = "#ff9900") =>
  smtp({
    id: `ses-${region}`,
    name: `Amazon SES (${region})`,
    host: `email-smtp.${region}.amazonaws.com`,
    icon: "aws",
    color,
    group: "Amazon",
    choice: `SES ${region}`,
    hint: "Use the SMTP username and password from the SES console for this region, not an IAM secret key.",
  });

const workmail = (region: string) =>
  smtp({
    id: `workmail-${region}`,
    name: `Amazon WorkMail (${region})`,
    host: `smtp.mail.${region}.awsapps.com`,
    port: 465,
    secure: true,
    icon: "aws",
    color: "#232f3e",
    group: "Amazon",
    choice: `WorkMail ${region}`,
    hint: "Username is the WorkMail address. Create SMTP credentials for the user in the WorkMail console.",
  });

const zoho = (id: string, name: string, host: string) =>
  smtp({
    id,
    name,
    host,
    icon: "zoho",
    color: "#e42527",
    group: "Zoho",
    hint: "Username is the full mailbox. The mailbox must be allowed to send as the from address.",
  });

export const mailApps: MailApp[] = [
  smtp({
    id: "sendgrid",
    name: "SendGrid",
    host: "smtp.sendgrid.net",
    username: "apikey",
    icon: "sendgrid",
    color: "#1a82e2",
    hint: "Username is the word apikey. The password is a SendGrid API key with mail send permission.",
  }),
  smtp({
    id: "mailgun",
    name: "Mailgun",
    host: "smtp.mailgun.org",
    icon: "mailgun",
    color: "#f06b66",
    group: "Mailgun",
    choice: "United States",
    hint: "Username is the SMTP login for the domain, often postmaster@your-domain. Password is the SMTP password from the domain settings.",
  }),
  smtp({
    id: "mailgun-eu",
    name: "Mailgun EU",
    host: "smtp.eu.mailgun.org",
    icon: "mailgun",
    color: "#f06b66",
    group: "Mailgun",
    choice: "Europe",
    hint: "EU region only. Username is the SMTP login for the domain.",
  }),
  smtp({
    id: "postmark",
    name: "Postmark",
    host: "smtp.postmarkapp.com",
    icon: "postmark",
    color: "#ffde00",
    hint: "Username and password are both the server API token. The from address must be a confirmed sender signature.",
  }),
  smtp({
    id: "resend",
    name: "Resend",
    host: "smtp.resend.com",
    username: "resend",
    icon: "resend",
    color: "#000000",
    hint: "Username is the word resend. The password is a Resend API key. The from address must be on a verified domain.",
  }),
  smtp({
    id: "mailjet",
    name: "Mailjet",
    host: "in-v3.mailjet.com",
    icon: "mailjet",
    color: "#fead0d",
    hint: "Username is the API key. Password is the secret key.",
  }),
  smtp({
    id: "brevo",
    name: "Brevo",
    host: "smtp-relay.brevo.com",
    icon: "sendinblue",
    color: "#0b996e",
    hint: "Username is the SMTP login from Brevo. Password is the SMTP key.",
  }),
  smtp({
    id: "sparkpost",
    name: "SparkPost",
    host: "smtp.sparkpostmail.com",
    username: "SMTP_Injection",
    icon: "sparkpost",
    color: "#fa6423",
    group: "SparkPost",
    choice: "United States",
    hint: "Username is SMTP_Injection. Password is an API key with the Send via SMTP permission.",
  }),
  smtp({
    id: "sparkpost-eu",
    name: "SparkPost EU",
    host: "smtp.eu.sparkpostmail.com",
    username: "SMTP_Injection",
    icon: "sparkpost",
    color: "#fa6423",
    group: "SparkPost",
    choice: "Europe",
    hint: "EU tenant. Username is SMTP_Injection. Password is an API key.",
  }),
  smtp({
    id: "mandrill",
    name: "Mandrill",
    host: "smtp.mandrillapp.com",
    icon: "mailchimp",
    color: "#312e42",
    hint: "Username is any mailbox on the account. Password is a Mandrill API key.",
  }),
  smtp({
    id: "mailersend",
    name: "MailerSend",
    host: "smtp.mailersend.net",
    icon: "mailersend",
    color: "#0e7cff",
    hint: "Username and password are the SMTP credentials generated for the domain.",
  }),
  smtp({
    id: "smtp2go",
    name: "SMTP2GO",
    host: "mail.smtp2go.com",
    icon: "smtp2go",
    color: "#1b75bb",
    hint: "Username and password are the SMTP user created in Sending → SMTP Users.",
  }),
  smtp({
    id: "socketlabs",
    name: "SocketLabs",
    host: "smtp.socketlabs.com",
    icon: "socketlabs",
    color: "#ee3124",
    hint: "Username is the server id. Password is the API key from the server.",
  }),
  smtp({
    id: "elasticemail",
    name: "Elastic Email",
    host: "smtp.elasticemail.com",
    icon: "elasticemail",
    color: "#2e67b1",
    hint: "Username is the account email. Password is the SMTP password from Settings → SMTP.",
  }),
  smtp({
    id: "mailtrap",
    name: "Mailtrap Email Sending",
    host: "live.smtp.mailtrap.io",
    icon: "mailtrap",
    color: "#22d172",
    group: "Mailtrap",
    choice: "Live sending",
    hint: "Live sending, not the sandbox. Username and password are the sending credentials.",
  }),
  smtp({
    id: "mailtrap-sandbox",
    name: "Mailtrap Sandbox",
    host: "sandbox.smtp.mailtrap.io",
    port: 2525,
    icon: "mailtrap",
    color: "#22d172",
    group: "Mailtrap",
    choice: "Sandbox",
    hint: "Catches mail for testing and does not deliver it. Username and password are the inbox SMTP credentials.",
  }),
  smtp({
    id: "scaleway",
    name: "Scaleway Transactional Email",
    host: "smtp.tem.scaleway.com",
    icon: "scaleway",
    color: "#4f0599",
    hint: "Username is the project id. Password is the API secret key.",
  }),
  smtp({
    id: "pepipost",
    name: "Netcore Pepipost",
    host: "smtp.pepipost.com",
    icon: "pepipost",
    color: "#e54b4b",
    hint: "Username and password are the SMTP credentials from the Pepipost account.",
  }),
  smtp({
    id: "smtpcom",
    name: "SMTP.com",
    host: "send.smtp.com",
    color: "#0b6b3a",
    hint: "Username and password are the SMTP relay credentials from the control panel.",
  }),
  smtp({
    id: "turbosmtp",
    name: "turboSMTP",
    host: "pro.turbo-smtp.com",
    color: "#f26522",
    hint: "Username is the account login. Password is the SMTP password.",
  }),
  smtp({
    id: "paubox",
    name: "Paubox",
    host: "smtp.paubox.com",
    color: "#1f4b99",
    hint: "Username and password are the outbound SMTP credentials from Paubox.",
  }),
  smtp({
    id: "forwardemail",
    name: "Forward Email",
    host: "smtp.forwardemail.net",
    icon: "forwardemail",
    color: "#000000",
    hint: "Username is the alias. Password is the generated SMTP password.",
  }),
  smtp({
    id: "alibaba",
    name: "Alibaba Direct Mail",
    host: "smtpdm.aliyun.com",
    port: 465,
    secure: true,
    icon: "alibabacloud",
    color: "#ff6a00",
    hint: "Username is the Direct Mail sender address. Password is the SMTP password. Change the host if the account is in another region.",
  }),
  ses("us-east-1"),
  ses("us-east-2"),
  ses("us-west-1"),
  ses("us-west-2"),
  ses("ca-central-1"),
  ses("eu-west-1"),
  ses("eu-west-2"),
  ses("eu-west-3"),
  ses("eu-central-1"),
  ses("eu-north-1"),
  ses("ap-south-1"),
  ses("ap-southeast-1"),
  ses("ap-southeast-2"),
  ses("ap-northeast-1"),
  ses("ap-northeast-2"),
  ses("sa-east-1"),
  ses("af-south-1"),
  ses("me-south-1"),
  workmail("us-east-1"),
  workmail("us-west-2"),
  workmail("eu-west-1"),
  smtp({
    id: "oracle",
    name: "Oracle Cloud Email Delivery",
    host: "smtp.email.us-ashburn-1.oci.oraclecloud.com",
    icon: "oracle",
    color: "#c74634",
    hint: "Change the region in the host if the approved sender is not in us-ashburn-1. Username and password are the SMTP credentials, not the OCI API key.",
  }),
  smtp({
    id: "microsoft-365",
    name: "Microsoft 365",
    host: "smtp.office365.com",
    icon: "office-365",
    color: "#d83b01",
    group: "Microsoft",
    choice: "Microsoft 365",
    hint: "Username is the mailbox. SMTP AUTH must be enabled, and the mailbox must be allowed to send as the from address.",
  }),
  smtp({
    id: "outlook",
    name: "Outlook.com",
    host: "smtp-mail.outlook.com",
    icon: "office-365",
    color: "#0f6cbd",
    group: "Microsoft",
    choice: "Outlook.com",
    hint: "Outlook, Hotmail, and Live. Username is the full address. Use an app password when the account requires one.",
  }),
  smtp({
    id: "gmail",
    name: "Gmail",
    host: "smtp.gmail.com",
    icon: "gmail",
    color: "#ea4335",
    hint: "Gmail and Google Workspace. Username is the full address. The password is an app password, not the account password.",
  }),
  smtp({
    id: "yahoo",
    name: "Yahoo Mail",
    host: "smtp.mail.yahoo.com",
    port: 465,
    secure: true,
    icon: "yahoo",
    color: "#6001d2",
    hint: "Username is the Yahoo address. The password is an app password.",
  }),
  smtp({
    id: "aol",
    name: "AOL Mail",
    host: "smtp.aol.com",
    icon: "aol",
    color: "#ff0b00",
    hint: "Username is the AOL address. The password is an app password.",
  }),
  smtp({
    id: "icloud",
    name: "iCloud Mail",
    host: "smtp.mail.me.com",
    icon: "icloud",
    color: "#3693f5",
    hint: "Username is the iCloud email. The password is an app-specific password from Apple ID.",
  }),
  zoho("zoho", "Zoho Mail", "smtp.zoho.com"),
  zoho("zoho-eu", "Zoho Mail EU", "smtp.zoho.eu"),
  zoho("zoho-in", "Zoho Mail India", "smtp.zoho.in"),
  zoho("zoho-au", "Zoho Mail Australia", "smtp.zoho.com.au"),
  zoho("zoho-jp", "Zoho Mail Japan", "smtp.zoho.jp"),
  smtp({
    id: "fastmail",
    name: "Fastmail",
    host: "smtp.fastmail.com",
    icon: "fastmail",
    color: "#8e5bce",
    hint: "Username is the Fastmail address. The password is an app password.",
  }),
  smtp({
    id: "migadu",
    name: "Migadu",
    host: "smtp.migadu.com",
    port: 465,
    secure: true,
    icon: "migadu",
    color: "#3d3d3d",
    hint: "Username is the mailbox. Password is the mailbox password.",
  }),
  smtp({
    id: "hey",
    name: "HEY",
    host: "smtp.hey.com",
    icon: "hey",
    color: "#ff4e1f",
    hint: "Username is the HEY address. Password is the account password.",
  }),
  smtp({
    id: "yandex",
    name: "Yandex Mail",
    host: "smtp.yandex.com",
    port: 465,
    secure: true,
    icon: "yandex",
    color: "#fc3f1d",
    hint: "Username is the full address. The password is an app password.",
  }),
  smtp({
    id: "gmx",
    name: "GMX",
    host: "mail.gmx.net",
    icon: "gmx",
    color: "#003da5",
    group: "GMX",
    choice: "GMX.net",
    hint: "Username is the full GMX address. Enable POP3/IMAP in the mailbox settings before SMTP will accept the login.",
  }),
  smtp({
    id: "gmx-com",
    name: "GMX.com",
    host: "mail.gmx.com",
    icon: "gmx",
    color: "#003da5",
    group: "GMX",
    choice: "GMX.com",
    hint: "US GMX. Username is the full address.",
  }),
  smtp({
    id: "mailcom",
    name: "Mail.com",
    host: "smtp.mail.com",
    color: "#1c3f94",
    hint: "Username is the full Mail.com address.",
  }),
  smtp({
    id: "proton-bridge",
    name: "Proton Mail Bridge",
    host: "127.0.0.1",
    port: 1025,
    icon: "proton-mail",
    color: "#6d4aff",
    privateNetwork: true,
    hint: "The Bridge app must be running on this machine. Username is the Proton address. Password is the Bridge password, not the account password.",
  }),
  smtp({
    id: "mimecast-us",
    name: "Mimecast US",
    host: "us-smtp-outbound-1.mimecast.com",
    icon: "mimecast",
    color: "#1d4f91",
    group: "Mimecast",
    choice: "United States",
    hint: "Username is the internal address. Use the EU, DE, AU, ZA, or JE host instead when the account is in that grid.",
  }),
  smtp({
    id: "mimecast-eu",
    name: "Mimecast EU",
    host: "eu-smtp-outbound-1.mimecast.com",
    icon: "mimecast",
    color: "#1d4f91",
    group: "Mimecast",
    choice: "Europe",
    hint: "EU grid. Username is the internal address.",
  }),
  smtp({
    id: "mimecast-de",
    name: "Mimecast Germany",
    host: "de-smtp-outbound-1.mimecast.com",
    icon: "mimecast",
    color: "#1d4f91",
    group: "Mimecast",
    choice: "Germany",
    hint: "Germany grid. Username is the internal address.",
  }),
  smtp({
    id: "mimecast-au",
    name: "Mimecast Australia",
    host: "au-smtp-outbound-1.mimecast.com",
    icon: "mimecast",
    color: "#1d4f91",
    group: "Mimecast",
    choice: "Australia",
    hint: "Australia grid. Username is the internal address.",
  }),
  smtp({
    id: "ovh",
    name: "OVHcloud Email",
    host: "ssl0.ovh.net",
    port: 465,
    secure: true,
    icon: "ovh",
    color: "#123f6d",
    hint: "Username is the full mailbox. Password is the mailbox password.",
  }),
  smtp({
    id: "ionos",
    name: "IONOS Email",
    host: "smtp.ionos.com",
    icon: "ionos",
    color: "#003d8f",
    hint: "Username is the full mailbox. Password is the mailbox password.",
  }),
  smtp({
    id: "namecheap",
    name: "Namecheap Private Email",
    host: "mail.privateemail.com",
    icon: "namecheap",
    color: "#de3723",
    hint: "Username is the full mailbox. Password is the mailbox password.",
  }),
  smtp({
    id: "rackspace",
    name: "Rackspace Email",
    host: "smtp.emailsrvr.com",
    icon: "rackspace",
    color: "#c40022",
    hint: "Username is the full mailbox. Password is the mailbox password.",
  }),
  smtp({
    id: "godaddy",
    name: "GoDaddy Email",
    host: "smtpout.secureserver.net",
    port: 465,
    secure: true,
    icon: "godaddy",
    color: "#1bdbdb",
    hint: "Username is the full mailbox. Password is the mailbox password.",
  }),
  smtp({
    id: "titan",
    name: "Titan Email",
    host: "smtp.titan.email",
    port: 465,
    secure: true,
    icon: "titan",
    color: "#ff5a36",
    hint: "Username is the full mailbox. Password is the mailbox password.",
  }),
  smtp({
    id: "exchange",
    name: "Exchange Server",
    host: "",
    icon: "microsoft-365",
    color: "#0f6cbd",
    hint: "On-premises Exchange or any host that speaks SMTP AUTH. Port 587 uses STARTTLS.",
  }),
  smtp({
    id: "postal",
    name: "Postal",
    host: "",
    color: "#2f3136",
    hint: "Self-hosted Postal. Use the SMTP host and credentials from the Postal server.",
  }),
  smtp({
    id: "other-smtp",
    name: "Other SMTP server",
    host: "",
    color: "#3f3f46",
    hint: "Any server that speaks SMTP AUTH. Port 587 uses STARTTLS. Port 465 is implicit TLS.",
  }),
  hook({
    id: "discord",
    name: "Discord",
    server: "https://discord.com/api/webhooks",
    format: "discord",
    icon: "discord",
    color: "#5865f2",
    hint: "Paste the channel webhook URL. The message is posted as the webhook.",
  }),
  hook({
    id: "slack",
    name: "Slack",
    server: "https://hooks.slack.com/services",
    format: "slack",
    icon: "slack",
    color: "#e01e5a",
    hint: "Paste an incoming webhook URL. The message is posted as the Slack text.",
  }),
  hook({
    id: "teams",
    name: "Microsoft Teams",
    server: "https://outlook.office.com/webhook",
    format: "teams",
    icon: "microsoft-teams",
    color: "#4b53bc",
    hint: "Paste an incoming webhook URL for the channel. The message is sent as a card.",
  }),
  hook({
    id: "google-chat",
    name: "Google Chat",
    server: "https://chat.googleapis.com",
    format: "slack",
    icon: "google-chat",
    color: "#00ac47",
    hint: "Paste the space webhook URL. The message is sent in the text field.",
  }),
  hook({
    id: "mattermost",
    name: "Mattermost",
    server: "https://mattermost.example.com/hooks",
    format: "slack",
    icon: "mattermost",
    color: "#0058cc",
    hint: "Paste an incoming webhook URL from Integrations → Incoming Webhooks.",
  }),
  hook({
    id: "rocketchat",
    name: "Rocket.Chat",
    server: "https://chat.example.com/hooks",
    format: "slack",
    icon: "rocket-chat",
    color: "#f5455c",
    hint: "Paste an incoming webhook URL. The message is sent as text.",
  }),
  hook({
    id: "guilded",
    name: "Guilded",
    server: "https://media.guilded.gg/webhooks",
    format: "discord",
    icon: "guilded",
    color: "#f5c400",
    hint: "Paste the channel webhook URL. The message is sent as the webhook content.",
  }),
  hook({
    id: "telegram",
    name: "Telegram",
    server: "https://api.telegram.org",
    format: "telegram",
    icon: "telegram",
    color: "#26a5e4",
    hint: "Paste https://api.telegram.org/bot<token>/sendMessage?chat_id=<id>. The token and chat stay sealed.",
  }),
  hook({
    id: "ntfy",
    name: "ntfy",
    server: "https://ntfy.sh",
    format: "ntfy",
    icon: "ntfy",
    color: "#56bda8",
    hint: "Paste the topic URL, such as https://ntfy.sh/your-topic. A self-hosted ntfy server works too.",
  }),
  hook({
    id: "gotify",
    name: "Gotify",
    server: "https://gotify.example.com/message",
    format: "gotify",
    icon: "gotify",
    color: "#1f6feb",
    hint: "Paste the message URL including ?token=. The token is removed from the request URL and sent as a header.",
  }),
  hook({
    id: "pushover",
    name: "Pushover",
    server: "https://api.pushover.net/1/messages.json",
    format: "pushover",
    icon: "pushover",
    color: "#249df1",
    hint: "Paste https://api.pushover.net/1/messages.json?token=<app>&user=<user>. Both values stay sealed.",
  }),
  hook({
    id: "pushbullet",
    name: "Pushbullet",
    server: "https://api.pushbullet.com/v2/pushes",
    format: "pushbullet",
    icon: "pushbullet",
    color: "#4ab367",
    hint: "Paste https://api.pushbullet.com/v2/pushes?token=<access-token>. The token is sent as a header, not in the URL.",
  }),
  hook({
    id: "ifttt",
    name: "IFTTT",
    server: "https://maker.ifttt.com/trigger",
    format: "ifttt",
    icon: "ifttt",
    color: "#333333",
    hint: "Paste the webhook URL for the event. Title and message arrive as value1 and value2.",
  }),
  hook({
    id: "pagerduty",
    name: "PagerDuty",
    server: "https://events.pagerduty.com/v2/enqueue",
    format: "pagerduty",
    icon: "pagerduty",
    color: "#06ac38",
    hint: "Paste https://events.pagerduty.com/v2/enqueue?routing_key=<key>. The event is a trigger.",
  }),
  hook({
    id: "bark",
    name: "Bark",
    server: "https://api.day.app",
    format: "bark",
    icon: "bark",
    color: "#111111",
    hint: "Paste https://api.day.app/<device-key>. Title and message are sent in the body.",
  }),
  hook({
    id: "lark",
    name: "Lark",
    server: "https://open.larksuite.com/open-apis/bot/v2/hook",
    format: "feishu",
    icon: "lark",
    color: "#1456f0",
    group: "Lark",
    choice: "Lark",
    hint: "Paste the custom bot webhook URL. The message is a text post.",
  }),
  hook({
    id: "feishu",
    name: "Feishu",
    server: "https://open.feishu.cn/open-apis/bot/v2/hook",
    format: "feishu",
    icon: "lark",
    color: "#00d6b9",
    group: "Lark",
    choice: "Feishu",
    hint: "Paste the custom bot webhook URL. The message is a text post.",
  }),
  hook({
    id: "wecom",
    name: "WeCom",
    server: "https://qyapi.weixin.qq.com/cgi-bin/webhook/send",
    format: "wecom",
    icon: "wechat",
    color: "#07c160",
    hint: "Paste the group robot webhook URL. The message is a text post.",
  }),
  hook({
    id: "home-assistant",
    name: "Home Assistant",
    server: "https://homeassistant.local/api/webhook",
    format: "json",
    icon: "home-assistant",
    color: "#18bcf2",
    hint: "Paste the webhook URL from a webhook trigger. The body is JSON with title and text.",
  }),
  hook({
    id: "zapier",
    name: "Zapier",
    server: "https://hooks.zapier.com/hooks/catch",
    format: "json",
    icon: "zapier",
    color: "#ff4f00",
    hint: "Paste a Catch Hook URL. The body is JSON with title and text.",
  }),
  hook({
    id: "make",
    name: "Make",
    server: "https://hook.eu1.make.com",
    format: "json",
    icon: "make",
    color: "#6d00cc",
    hint: "Paste a custom webhook URL. The body is JSON with title and text.",
  }),
  hook({
    id: "n8n",
    name: "n8n",
    server: "https://n8n.example.com/webhook",
    format: "json",
    icon: "n8n",
    color: "#ea4b71",
    hint: "Paste a Webhook node URL. The body is JSON with title and text.",
  }),
  hook({
    id: "other-webhook",
    name: "Other webhook",
    server: "https://example.com/webhook",
    format: "json",
    color: "#3f3f46",
    hint: "POST JSON { title, text } to the URL you paste.",
  }),
];

export function mailApp(id: string) {
  return mailApps.find((app) => app.id === id) ?? null;
}

export function smtpApps() {
  return mailApps.filter((app) => app.kind === "smtp");
}

export function webhookApps() {
  return mailApps.filter((app) => app.kind === "webhook");
}

const pngLogo = new Set([
  "postmark",
  "elasticemail",
  "smtp2go",
  "pepipost",
  "smtpcom",
  "turbosmtp",
  "paubox",
  "aol",
  "mailcom",
  "rackspace",
  "titan",
  "postal",
  "bark",
  "migadu",
])

export function mailIconSrc(app: MailApp) {
  const name = app.icon ?? app.id
  return `/brands/${name}.${pngLogo.has(name) ? "png" : "svg"}`
}

export function mailSlug(id: string) {
  return `mail:${id}`;
}

export const smtpPresets = smtpApps().map((app) => ({
  id: app.id,
  name: app.name,
  host: app.host,
  port: app.port,
  secure: app.secure,
  username: app.username,
  hint: app.hint,
}));

export const webhookPresets = webhookApps().map((app) => ({
  id: app.id,
  name: app.name,
  hint: app.hint,
  format: app.format,
}));

export function smtpPreset(id: string) {
  return smtpPresets.find((preset) => preset.id === id) ?? smtpPresets.find((preset) => preset.id === "other-smtp")!;
}

export function webhookPreset(id: string) {
  return webhookPresets.find((preset) => preset.id === id) ?? webhookPresets.find((preset) => preset.id === "other-webhook")!;
}
