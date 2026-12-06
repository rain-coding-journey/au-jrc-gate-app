create table if not exists public.student_directory (
  student_id text primary key,
  full_name text not null,
  strand_section text not null default '',
  parent_email text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.gate_logs (
  id text primary key,
  role text not null,
  person_id text not null,
  full_name text not null,
  details text not null default '',
  parent_email text not null default '',
  remarks text not null default '',
  status text not null check (status in ('INSIDE', 'OUT')),
  time_in timestamptz not null,
  time_out timestamptz,
  created_at timestamptz not null default now()
);

alter table public.student_directory enable row level security;
alter table public.gate_logs enable row level security;

create policy "Allow anon read/write student_directory"
on public.student_directory
for all
to anon
using (true)
with check (true);

create policy "Allow anon read/write gate_logs"
on public.gate_logs
for all
to anon
using (true)
with check (true);