create table if not exists public.repair_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_code text not null unique,
  customer_name text not null check (char_length(customer_name) between 2 and 100),
  customer_phone text not null check (char_length(customer_phone) between 6 and 30),
  device_type text not null check (char_length(device_type) between 2 and 100),
  device_model text,
  serial_number text,
  accessories text,
  reported_issue text not null check (char_length(reported_issue) between 2 and 2000),
  intake_condition text,
  assigned_technician uuid references public.technicians(user_id) on delete set null,
  status text not null default 'received' check (status in ('received','diagnosing','awaiting_customer','approved','repairing','ready','delivered','cancelled')),
  diagnosis text,
  technician_note text,
  estimated_cost numeric check (estimated_cost is null or estimated_cost >= 0),
  deposit_amount numeric not null default 0 check (deposit_amount >= 0),
  parts_cost numeric not null default 0 check (parts_cost >= 0),
  labor_cost numeric not null default 0 check (labor_cost >= 0),
  admin_note text,
  promised_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.repair_ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.repair_tickets(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text not null check (actor_role in ('admin','technician')),
  event_type text not null,
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists repair_tickets_phone_created_idx on public.repair_tickets (customer_phone, created_at desc);
create index if not exists repair_tickets_assigned_created_idx on public.repair_tickets (assigned_technician, created_at desc);
create index if not exists repair_ticket_events_ticket_created_idx on public.repair_ticket_events (ticket_id, created_at);

alter table public.repair_tickets enable row level security;
alter table public.repair_ticket_events enable row level security;

grant select, insert, update, delete on public.repair_tickets to authenticated;
grant select, insert, update, delete on public.repair_ticket_events to authenticated;

drop policy if exists "repair admins manage tickets" on public.repair_tickets;
create policy "repair admins manage tickets" on public.repair_tickets
for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

drop policy if exists "repair assigned technicians read tickets" on public.repair_tickets;
create policy "repair assigned technicians read tickets" on public.repair_tickets
for select to authenticated
using (
  assigned_technician = (select auth.uid())
  and exists (select 1 from public.technicians t where t.user_id = (select auth.uid()) and t.active)
);

drop policy if exists "repair assigned technicians update tickets" on public.repair_tickets;
create policy "repair assigned technicians update tickets" on public.repair_tickets
for update to authenticated
using (
  assigned_technician = (select auth.uid())
  and exists (select 1 from public.technicians t where t.user_id = (select auth.uid()) and t.active)
)
with check (
  assigned_technician = (select auth.uid())
  and exists (select 1 from public.technicians t where t.user_id = (select auth.uid()) and t.active)
);

drop policy if exists "repair customers read own tickets" on public.repair_tickets;
create policy "repair customers read own tickets" on public.repair_tickets
for select to authenticated
using (
  public.elmagik_normalize_phone(customer_phone) =
  public.elmagik_normalize_phone((select auth.jwt() ->> 'phone'))
);

drop policy if exists "repair admins read ticket events" on public.repair_ticket_events;
create policy "repair admins read ticket events" on public.repair_ticket_events
for select to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

drop policy if exists "repair assigned technicians read ticket events" on public.repair_ticket_events;
create policy "repair assigned technicians read ticket events" on public.repair_ticket_events
for select to authenticated
using (
  exists (
    select 1 from public.repair_tickets r
    join public.technicians t on t.user_id = (select auth.uid()) and t.active
    where r.id = repair_ticket_events.ticket_id and r.assigned_technician = (select auth.uid())
  )
);

drop policy if exists "repair customers read own ticket events" on public.repair_ticket_events;
create policy "repair customers read own ticket events" on public.repair_ticket_events
for select to authenticated
using (
  exists (
    select 1 from public.repair_tickets r
    where r.id = repair_ticket_events.ticket_id
      and public.elmagik_normalize_phone(r.customer_phone) =
          public.elmagik_normalize_phone((select auth.jwt() ->> 'phone'))
  )
);

drop policy if exists "repair admins add ticket events" on public.repair_ticket_events;
create policy "repair admins add ticket events" on public.repair_ticket_events
for insert to authenticated
with check (
  actor_role = 'admin'
  and actor_id = (select auth.uid())
  and exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
);

drop policy if exists "repair assigned technicians add ticket events" on public.repair_ticket_events;
create policy "repair assigned technicians add ticket events" on public.repair_ticket_events
for insert to authenticated
with check (
  actor_role = 'technician'
  and actor_id = (select auth.uid())
  and exists (
    select 1 from public.repair_tickets r
    join public.technicians t on t.user_id = (select auth.uid()) and t.active
    where r.id = repair_ticket_events.ticket_id and r.assigned_technician = (select auth.uid())
  )
);

create or replace function public.guard_repair_ticket_technician_updates()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (select 1 from public.admins a where a.user_id = (select auth.uid())) then
    if (to_jsonb(new) - array['status','diagnosis','technician_note','updated_at'])
       is distinct from
       (to_jsonb(old) - array['status','diagnosis','technician_note','updated_at']) then
      raise exception 'Technicians may only update repair status, diagnosis, notes, and update time';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_repair_ticket_technician_updates on public.repair_tickets;
create trigger guard_repair_ticket_technician_updates
before update on public.repair_tickets
for each row execute function public.guard_repair_ticket_technician_updates();
