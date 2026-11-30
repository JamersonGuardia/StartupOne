-- Helpers de acesso usados pelas policies (spec §4.1).
--
-- security definer para ler memberships sem recursão de RLS; search_path
-- vazio para que nenhum objeto de outro schema seja resolvido no lugar.

create or replace function public.current_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.org_id
  from public.memberships m
  join public.organizations o on o.id = m.org_id
  where m.user_id = (select auth.uid())
    and o.status = 'active';
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.organizations o on o.id = m.org_id
    where m.user_id = (select auth.uid())
      and m.role = 'admin'
      and o.kind = 'platform'
      and o.status = 'active'
  );
$$;

-- Sessão com segundo fator verificado (MFA TOTP). Toda escrita exige.
create or replace function public.has_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;

revoke execute on function public.current_org_ids() from public, anon;
revoke execute on function public.is_platform_admin() from public, anon;
revoke execute on function public.has_mfa() from public, anon;
grant execute on function public.current_org_ids() to authenticated;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.has_mfa() to authenticated;
