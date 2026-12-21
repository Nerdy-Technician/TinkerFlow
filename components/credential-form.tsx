"use client";

import { useState } from "react";

const types = [
  { value: "none", label: "No credential" },
  { value: "apiKey", label: "API key" },
  { value: "basic", label: "HTTP basic" },
  { value: "bearer", label: "Bearer token" },
  { value: "oauth2_client_credentials", label: "OAuth client credentials" },
  { value: "oauth2_authorization_code", label: "OAuth sign-in (authorization code)" },
] as const;

export function CredentialForm({
  id,
  authType,
  header,
  username,
  tokenUrl,
  clientId,
  scope,
  audience = "",
  authorizeUrl = "",
  redirectUri = "",
  connected = false,
  hasSecret,
  action,
}: {
  id: string;
  authType: string;
  header: string;
  username: string;
  tokenUrl: string;
  clientId: string;
  scope: string;
  audience?: string;
  authorizeUrl?: string;
  redirectUri?: string;
  connected?: boolean;
  hasSecret: boolean;
  action: (formData: FormData) => void | Promise<void>;
}) {
  const [type, setType] = useState(authType || "none");

  return (
    <form action={action} className="grid gap-3.5">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-1.5">
        <label htmlFor="authType" className="label">
          How this API authenticates
        </label>
        <select
          id="authType"
          name="authType"
          value={type}
          onChange={(event) => setType(event.target.value)}
          className="field"
        >
          {types.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {type === "apiKey" ? (
        <>
          <Field name="header" label="Header name" defaultValue={header || "X-API-Key"} />
          <Field name="secret" label={hasSecret ? "New API key" : "API key"} type="password" placeholder={hasSecret ? "Leave blank to keep the saved key" : ""} />
        </>
      ) : null}
      {type === "basic" ? (
        <>
          <Field name="username" label="Username" defaultValue={username} />
          <Field name="password" label={hasSecret ? "New password" : "Password"} type="password" placeholder={hasSecret ? "Leave blank to keep the saved password" : ""} />
        </>
      ) : null}
      {type === "bearer" ? (
        <Field name="token" label={hasSecret ? "New token" : "Token"} type="password" placeholder={hasSecret ? "Leave blank to keep the saved token" : ""} />
      ) : null}
      {type === "oauth2_client_credentials" ? (
        <>
          <Field name="tokenUrl" label="Token URL" defaultValue={tokenUrl} />
          <Field name="clientId" label="Client id" defaultValue={clientId} />
          <Field name="scope" label="Scope" defaultValue={scope} />
          <Field name="audience" label="Audience (if the provider asks for one)" defaultValue={audience} />
          <Field name="clientSecret" label={hasSecret ? "New client secret" : "Client secret"} type="password" placeholder={hasSecret ? "Leave blank to keep the saved secret" : ""} />
        </>
      ) : null}
      {type === "oauth2_authorization_code" ? (
        <>
          <Field name="authorizeUrl" label="Authorize URL" defaultValue={authorizeUrl} placeholder="https://login.example.com/oauth2/authorize" />
          <Field name="tokenUrl" label="Token URL" defaultValue={tokenUrl} placeholder="https://login.example.com/oauth2/token" />
          <Field name="clientId" label="Client id" defaultValue={clientId} />
          <Field name="scope" label="Scope" defaultValue={scope} placeholder="offline_access tickets.read" />
          <Field name="clientSecret" label={hasSecret ? "New client secret" : "Client secret"} type="password" placeholder={hasSecret ? "Leave blank to keep the saved secret" : ""} />
          <div className="grid gap-1.5">
            <span className="label">Redirect URI to register with the provider</span>
            <code className="code break-all !p-2">{redirectUri}</code>
          </div>
        </>
      ) : null}
      <p className="hint">{hasSecret ? "A secret is saved. It is never shown again." : "No secret is saved yet."}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" type="submit">
          Save credential
        </button>
        {type === "oauth2_authorization_code" && authType === type && hasSecret ? (
          <a href={`/api/integrations/${id}/oauth/start`} className="btn">
            {connected ? "Reconnect" : "Connect"}
          </a>
        ) : null}
        {type === "oauth2_authorization_code" && authType === type ? (
          <span className={`ml-auto inline-flex items-center gap-1.5 text-xs ${connected ? "text-ok" : "text-warn"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-ok" : "bg-warn"}`} />
            {connected ? "Connected" : "Not connected yet"}</span>
        ) : null}
      </div>
    </form>
  );
}

function Field({
  name,
  label,
  defaultValue,
  type = "text",
  placeholder,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  type?: string;
  placeholder?: string;
}) {
  const id = `credential-${name}`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="field relative z-10 cursor-text"
      />
    </div>
  );
}
