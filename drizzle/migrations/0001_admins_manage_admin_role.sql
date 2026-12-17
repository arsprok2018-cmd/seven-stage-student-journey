drop policy if exists "Admins grant curator" on public.user_roles;
drop policy if exists "Admins revoke curator" on public.user_roles;

create policy "Admins grant staff roles" on public.user_roles for insert to authenticated
  with check (
    role in ('curator', 'admin')
    and user_id <> (select auth.uid())
    and (select public.has_role((select auth.uid()), 'admin'))
  );

create policy "Admins revoke staff roles" on public.user_roles for delete to authenticated
  using (
    role in ('curator', 'admin')
    and user_id <> (select auth.uid())
    and (select public.has_role((select auth.uid()), 'admin'))
  );