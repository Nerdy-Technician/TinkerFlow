alter table workflow_steps add column if not exists kind text not null default 'action';
alter table workflow_steps add column if not exists config jsonb not null default '{}';
alter table workflow_steps add column if not exists credential_id uuid;
alter table workflow_steps alter column operation_id drop not null;
alter table workflow_edges add column if not exists port text not null default '';
alter table workflows add column if not exists form_fields jsonb not null default '[]';

create table if not exists credentials (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid references integrations (id) on delete cascade,
  name text not null,
  auth_type text not null default 'none',
  auth_config jsonb not null default '{}',
  secret_ciphertext text,
  created_at timestamptz not null default now()
);

alter table workflow_steps drop constraint if exists workflow_steps_credential_id_fkey;
alter table workflow_steps add constraint workflow_steps_credential_id_fkey foreign key (credential_id) references credentials (id) on delete set null;
