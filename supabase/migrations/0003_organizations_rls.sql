-- RLS das organizações e pessoas. Escrita nessas tabelas é só por RPC
-- (convites e membros, A12): nenhuma policy de insert, update ou delete aqui.

alter table public.organizations enable row level security;
alter table public.memberships   enable row level security;
alter table public.contacts      enable row level security;
alter table public.invitations   enable row level security;

-- Leitura pública só das colunas que o relatório mostra. Razão social, CNPJ
-- e status ficam fora do grant de coluna e só saem por my_organizations().
revoke select on public.organizations from anon, authenticated;
grant select (id, kind, attestor_type, display_name, city, state)
  on public.organizations to anon, authenticated;

drop policy if exists "leitura publica de organizacoes" on public.organizations;
create policy "leitura publica de organizacoes"
  on public.organizations for select to anon, authenticated
  using (true);

drop policy if exists "membro le os membros da propria organizacao" on public.memberships;
create policy "membro le os membros da propria organizacao"
  on public.memberships for select to authenticated
  using (org_id in (select public.current_org_ids()) or public.is_platform_admin());

drop policy if exists "membro le os contatos da propria organizacao" on public.contacts;
create policy "membro le os contatos da propria organizacao"
  on public.contacts for select to authenticated
  using (org_id in (select public.current_org_ids()) or public.is_platform_admin());

drop policy if exists "dono le os convites da propria organizacao" on public.invitations;
create policy "dono le os convites da propria organizacao"
  on public.invitations for select to authenticated
  using (
    public.is_platform_admin()
    or exists (
      select 1 from public.memberships m
      where m.org_id = invitations.org_id
        and m.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );

-- Dados completos das organizações de quem está logado (inclui as
-- suspensas, para a tela poder explicar por que a escrita parou).
create or replace function public.my_organizations()
returns table (
  id uuid, kind text, attestor_type text, legal_name text,
  display_name text, cnpj text, city text, state text, status text, role text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.kind, o.attestor_type, o.legal_name, o.display_name,
         o.cnpj, o.city, o.state, o.status, m.role
  from public.memberships m
  join public.organizations o on o.id = m.org_id
  where m.user_id = (select auth.uid());
$$;

revoke execute on function public.my_organizations() from public, anon;
grant execute on function public.my_organizations() to authenticated;
