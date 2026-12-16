create type public.app_role as enum ('admin', 'curator', 'student');
create type public.registration_task as enum ('gewerbe', 'elster', 'fragebogen', 'steuernummer', 'ust_id', 'eori', 'lucid');
create type public.registration_status as enum ('not_started', 'in_progress', 'waiting', 'done', 'not_required');

-- cohorts
create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  starts_on date,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.cohorts to authenticated;
grant all on public.cohorts to service_role;
alter table public.cohorts enable row level security;

-- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  cohort_id uuid references public.cohorts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_cohort_id_idx on public.profiles (cohort_id);
grant select on public.profiles to authenticated;
grant update (full_name, cohort_id) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- roles
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_staff(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('admin', 'curator'))
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.is_staff(uuid) from public, anon;
grant execute on function public.is_staff(uuid) to authenticated, service_role;

-- registrations
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  task_id public.registration_task not null,
  status public.registration_status not null default 'not_started',
  submitted_on date,
  submitted_unknown boolean not null default false,
  completed_on date,
  completed_unknown boolean not null default false,
  gewerbe_method text check (gewerbe_method in ('online', 'offline')),
  office text,
  ust_requested boolean,
  start_source text check (start_source in ('fragebogen', 'separate')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, task_id)
);
grant select, insert, update on public.registrations to authenticated;
grant all on public.registrations to service_role;
alter table public.registrations enable row level security;

-- curator notes
create table public.curator_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  task_id public.registration_task not null,
  comment text not null default '',
  last_contact_on date,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (student_id, task_id)
);
grant select, insert, update, delete on public.curator_notes to authenticated;
grant all on public.curator_notes to service_role;
alter table public.curator_notes enable row level security;

-- task settings
create table public.task_settings (
  task_id public.registration_task primary key,
  long_wait_days integer check (long_wait_days is null or long_wait_days > 0),
  lesson_url text,
  updated_at timestamptz not null default now()
);
grant select, update on public.task_settings to authenticated;
grant all on public.task_settings to service_role;
alter table public.task_settings enable row level security;

-- policies
create policy "Signed-in users read cohorts" on public.cohorts for select to authenticated using (true);
create policy "Staff add cohorts" on public.cohorts for insert to authenticated with check ((select public.is_staff((select auth.uid()))));
create policy "Staff edit cohorts" on public.cohorts for update to authenticated using ((select public.is_staff((select auth.uid())))) with check ((select public.is_staff((select auth.uid()))));
create policy "Staff delete cohorts" on public.cohorts for delete to authenticated using ((select public.is_staff((select auth.uid()))));

create policy "Own profile or staff read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Own profile or staff update" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_staff((select auth.uid()))))
  with check (id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));

create policy "Own roles or staff read" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Admins grant curator" on public.user_roles for insert to authenticated
  with check (role = 'curator' and (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins revoke curator" on public.user_roles for delete to authenticated
  using (role = 'curator' and (select public.has_role((select auth.uid()), 'admin')));

create policy "Own registrations or staff read" on public.registrations for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Students add own registrations" on public.registrations for insert to authenticated
  with check (student_id = (select auth.uid()));
create policy "Students edit own registrations" on public.registrations for update to authenticated
  using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));

create policy "Staff read notes" on public.curator_notes for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Staff add notes" on public.curator_notes for insert to authenticated with check ((select public.is_staff((select auth.uid()))));
create policy "Staff edit notes" on public.curator_notes for update to authenticated using ((select public.is_staff((select auth.uid())))) with check ((select public.is_staff((select auth.uid()))));
create policy "Staff delete notes" on public.curator_notes for delete to authenticated using ((select public.is_staff((select auth.uid()))));

create policy "Signed-in users read task settings" on public.task_settings for select to authenticated using (true);
create policy "Staff edit task settings" on public.task_settings for update to authenticated using ((select public.is_staff((select auth.uid())))) with check ((select public.is_staff((select auth.uid()))));

-- triggers
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.validate_registration()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if new.submitted_unknown then new.submitted_on := null; end if;
  if new.completed_unknown then new.completed_on := null; end if;

  if new.submitted_on is not null and new.submitted_on > today then
    raise exception 'Дата подачи не может быть в будущем';
  end if;
  if new.completed_on is not null and new.completed_on > today then
    raise exception 'Дата завершения не может быть в будущем';
  end if;
  if new.submitted_on is not null and new.completed_on is not null and new.completed_on < new.submitted_on then
    raise exception 'Дата завершения не может быть раньше даты подачи';
  end if;
  if new.status = 'not_required' and new.task_id not in ('eori', 'ust_id') then
    raise exception 'Статус «Не требуется» доступен только для условных задач';
  end if;
  if new.status = 'waiting' and new.submitted_on is null and not new.submitted_unknown then
    raise exception 'Для статуса «Ожидаю ответ» нужна дата подачи';
  end if;
  if new.status = 'done' and new.completed_on is null and not new.completed_unknown then
    raise exception 'Для статуса «Завершено» нужна дата завершения';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger registrations_validate before insert or update on public.registrations
  for each row execute function public.validate_registration();
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger curator_notes_touch before insert or update on public.curator_notes
  for each row execute function public.touch_updated_at();
create trigger task_settings_touch before update on public.task_settings
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', ''), ''),
    new.email
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'student')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- seed
insert into public.cohorts (name, starts_on) values ('Январь 2027', '2027-01-05');
insert into public.task_settings (task_id, long_wait_days) values
  ('gewerbe', 28),
  ('elster', 28),
  ('fragebogen', null),
  ('steuernummer', 28),
  ('ust_id', 28),
  ('eori', 28),
  ('lucid', 28);