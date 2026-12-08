alter table users add column if not exists avatar_url text;
alter table users add column if not exists avatar_mime text;
alter table users add column if not exists avatar_bytes bytea;
