-- Membros por RPC (spec §4.1) e auditoria de login, correção e pedido do
-- titular (spec §6 e §8). Depende de audit.record e can_manage_org (0010).

-- Trava os donos da organização e diz se `p_user_id` é o último deles.
create or replace function public.is_last_owner(p_org_id uuid, p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owners uuid[];
begin
  select array_agg(m.user_id) into v_owners from (
    select user_id from public.memberships
     where org_id = p_org_id and role = 'owner' for update) m;
  return v_owners = array[p_user_id];
end $$;

revoke execute on function public.is_last_owner(uuid, uuid) from public, anon, authenticated;

-- ── Remover membro ────────────────────────────────────────────────────
create or replace function public.remove_member(p_org_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_org(p_org_id) then
    raise exception 'sem permissao para remover membro' using errcode = '42501';
  end if;
  if public.is_last_owner(p_org_id, p_user_id) then
    raise exception 'a organizacao precisa de ao menos um dono' using errcode = '23514';
  end if;
  -- Admin da plataforma só sai pelas mãos de outro admin da plataforma.
  if exists (select 1 from public.memberships
              where org_id = p_org_id and user_id = p_user_id and role = 'admin')
     and not public.is_platform_admin() then
    raise exception 'sem permissao para remover membro' using errcode = '42501';
  end if;

  delete from public.memberships where org_id = p_org_id and user_id = p_user_id;
  if not found then
    raise exception 'membro nao encontrado' using errcode = '22023';
  end if;
  perform audit.record('member.removed', p_org_id, p_user_id::text);
end $$;

-- ── Mudar papel ───────────────────────────────────────────────────────
-- `admin` só na organização platform (o trigger de memberships confere).
create or replace function public.change_member_role(p_org_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if not public.can_manage_org(p_org_id) then
    raise exception 'sem permissao para mudar papel' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('owner', 'member', 'admin') then
    raise exception 'papel invalido' using errcode = '22023';
  end if;
  if p_role <> 'owner' and public.is_last_owner(p_org_id, p_user_id) then
    raise exception 'a organizacao precisa de ao menos um dono' using errcode = '23514';
  end if;

  select role into v_old from public.memberships
   where org_id = p_org_id and user_id = p_user_id for update;
  if v_old is null then
    raise exception 'membro nao encontrado' using errcode = '22023';
  end if;

  -- Dar ou tirar `admin` é decisão de admin da plataforma, não de qualquer
  -- dono da organização platform.
  if (p_role = 'admin' or v_old = 'admin') and not public.is_platform_admin() then
    raise exception 'sem permissao para mudar papel' using errcode = '42501';
  end if;

  update public.memberships set role = p_role
   where org_id = p_org_id and user_id = p_user_id;
  perform audit.record('member.role_changed', p_org_id, p_user_id::text,
                       jsonb_build_object('from', v_old, 'to', p_role));
end $$;

-- ── Login ─────────────────────────────────────────────────────────────
-- Chamado pela aplicação logo após o signInWithPassword.
create or replace function public.record_login()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sessao ausente' using errcode = '42501';
  end if;
  perform audit.record('auth.login', null, (select auth.uid())::text);
end $$;

revoke execute on function public.remove_member(uuid, uuid) from public, anon;
revoke execute on function public.change_member_role(uuid, uuid, text) from public, anon;
revoke execute on function public.record_login() from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.change_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.record_login() to authenticated;

-- ── Triggers de auditoria ─────────────────────────────────────────────
create or replace function audit.on_event_corrected()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into audit.events (actor_user_id, org_id, action, target, metadata)
  values (new.created_by, new.attestor_org_id, 'event.corrected', new.id::text,
          jsonb_build_object('corrects_event_id', new.corrects_event_id));
  return null;
end $$;

drop trigger if exists vehicle_events_audit_correction on public.vehicle_events;
create trigger vehicle_events_audit_correction
  after insert on public.vehicle_events
  for each row when (new.corrects_event_id is not null)
  execute function audit.on_event_corrected();

-- Sem nome nem e-mail: só o id e o tipo do pedido.
create or replace function audit.on_titular_requested()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into audit.events (actor_user_id, action, target, metadata)
  values ((select auth.uid()), 'titular.requested', new.id::text,
          jsonb_build_object('request_type', new.request_type));
  return null;
end $$;

drop trigger if exists titular_requests_audit on public.titular_requests;
create trigger titular_requests_audit
  after insert on public.titular_requests
  for each row execute function audit.on_titular_requested();

revoke execute on function audit.on_event_corrected() from public, anon, authenticated;
revoke execute on function audit.on_titular_requested() from public, anon, authenticated;
