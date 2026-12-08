alter table operations add column if not exists hidden boolean not null default false;
update operations set hidden = true
where path ~* '/(login|logout|reset-password)$'
   or path ~ '/\{path\}$'
   or path ~ '/content/\{path\}$';

alter table integrations add column if not exists rate_per_second integer not null default 0;

alter table workflow_steps add column if not exists page_style text not null default 'link';
alter table workflow_steps add column if not exists page_limit integer not null default 10;
alter table workflow_steps add column if not exists page_size integer not null default 100;
alter table workflow_steps add column if not exists page_param text not null default '';
alter table workflow_steps add column if not exists key_manual boolean not null default false;

alter table workflows add column if not exists tenant_mode text not null default 'none';
alter table workflows add column if not exists tenant_id uuid;
alter table workflows add column if not exists webhook_verify text not null default 'path';
alter table workflows add column if not exists webhook_header text not null default '';

alter table credentials add column if not exists tenant_id uuid;

alter table runs add column if not exists tenant_id uuid;
alter table runs add column if not exists start_step text;
alter table runs add column if not exists seed jsonb;
alter table run_steps add column if not exists output jsonb;

create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists tenant_variables (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  secret boolean not null default false,
  value text,
  value_ciphertext text,
  unique (tenant_id, name)
);

create table if not exists tenant_members (
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  primary key (tenant_id, user_id)
);

create table if not exists api_tokens (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  prefix text not null,
  token_hash text not null unique,
  user_id uuid references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists approvals (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references runs(id) on delete cascade,
  step_key text not null,
  token text not null unique,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
