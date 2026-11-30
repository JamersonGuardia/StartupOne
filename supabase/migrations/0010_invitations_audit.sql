-- Convites por RPC (spec §4.1) e gravação em audit.events (spec §6).
-- Nenhuma policy de escrita em invitations/memberships: só estas funções
-- escrevem, todas security definer com a regra explícita no corpo.

-- ── Gravação de auditoria (interna, sem grant para a API) ─────────────
-- Metadata sem dado pessoal: só ids e enums.
create or replace function audit.record(
  p_action text, p_org_id uuid, p_target text, p_metadata jsonb default '{}'
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into audit.events (actor_user_id, org_id, action, target, metadata)
  values ((select auth.uid()), p_org_id, p_action, coalesce(p_target, ''),
          coalesce(p_metadata, '{}'));
$$;

revoke execute on function audit.record(text, uuid, text, jsonb) from public, anon, authenticated;

-- Dono da organização (ou admin da plataforma) com segundo fator.
create or replace function public.can_manage_org(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_mfa() and (
    public.is_platform_admin()
    or exists (
      -- Organização suspensa ou ainda convidada não administra ninguém.
      select 1 from public.memberships m
      join public.organizations o on o.id = m.org_id
      where m.org_id = p_org_id
        and m.user_id = (select auth.uid())
        and m.role = 'owner'
        and o.status = 'active'
    )
  );
$$;

revoke execute on function public.can_manage_org(uuid) from public, anon;
grant execute on function public.can_manage_org(uuid) to authenticated;

-- ── Criar convite ─────────────────────────────────────────────────────
-- Devolve o token cru uma única vez; o banco guarda só o sha256.
create or replace function public.create_invitation(p_org_id uuid, p_email text, p_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_token text;
  v_id    uuid;
begin
  if (select auth.uid()) is null or not public.can_manage_org(p_org_id) then
    raise exception 'sem permissao para convidar' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('owner', 'member') then
    raise exception 'papel invalido' using errcode = '22023';
  end if;
  if length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'e-mail invalido' using errcode = '22023';
  end if;
  -- Serializa a contagem de pendentes por organização.
  perform 1 from public.organizations where id = p_org_id for update;
  if (select count(*) from public.invitations i
      where i.org_id = p_org_id and i.accepted_at is null and i.expires_at > now()) >= 20 then
    raise exception 'limite de convites pendentes atingido' using errcode = '54000';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.invitations (org_id, email, role, token_hash, invited_by, expires_at)
  values (p_org_id, v_email, p_role, encode(extensions.digest(v_token, 'sha256'), 'hex'),
          (select auth.uid()), now() + interval '7 days')
  returning id into v_id;

  perform audit.record('invitation.created', p_org_id, v_id::text,
                       jsonb_build_object('role', p_role));
  return v_token;
end $$;

-- ── Aceitar convite ───────────────────────────────────────────────────
-- Uso único, só pelo dono do e-mail convidado. Mensagem genérica em
-- qualquer falha: não revela se o token existe.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_email text;
  v_inv   public.invitations;
begin
  -- Só e-mail confirmado: um e-mail trocado e ainda não confirmado não pode
  -- casar com o convite de outra pessoa.
  select lower(u.email) into v_email from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  if v_uid is null or v_email is null or p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'convite invalido ou expirado' using errcode = '22023';
  end if;

  update public.invitations i
     set accepted_at = now()
   where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and i.accepted_at is null
     and i.expires_at > now()
     and lower(i.email) = v_email
  returning i.* into v_inv;

  if v_inv.id is null then
    raise exception 'convite invalido ou expirado' using errcode = '22023';
  end if;

  insert into public.memberships (user_id, org_id, role)
  values (v_uid, v_inv.org_id, v_inv.role)
  on conflict (user_id, org_id) do nothing;

  perform audit.record('invitation.accepted', v_inv.org_id, v_inv.id::text,
                       jsonb_build_object('role', v_inv.role));
  return v_inv.org_id;
end $$;

-- ── Revogar convite ───────────────────────────────────────────────────
-- Convite pendente revogado expira agora (sem delete: fica o rastro).
create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select i.org_id into v_org from public.invitations i
   where i.id = p_invitation_id and i.accepted_at is null and i.expires_at > now();
  if v_org is null or not public.can_manage_org(v_org) then
    raise exception 'convite nao encontrado' using errcode = '42501';
  end if;

  update public.invitations set expires_at = now() where id = p_invitation_id;
  perform audit.record('invitation.revoked', v_org, p_invitation_id::text);
end $$;

revoke execute on function public.create_invitation(uuid, text, text) from public, anon;
revoke execute on function public.accept_invitation(text) from public, anon;
revoke execute on function public.revoke_invitation(uuid) from public, anon;
grant execute on function public.create_invitation(uuid, text, text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
