create or replace function public.talento_meus_horarios(p_chave text, p_telefone text)
returns table (
  id uuid,
  inicio timestamp with time zone,
  fim timestamp with time zone,
  status text,
  profissional text,
  servico text,
  pode_cancelar boolean
)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.inicio, a.fim, a.status, p.nome, s.nome,
    a.inicio > now() and lower(trim(coalesce(a.status, ''))) in ('confirmado', 'agendado', 'pendente')
  from public.agendamentos a
  left join public.profissionais p on p.id = a.profissional_id
  left join public.servicos s on s.id = a.servico_id
  where p_chave ~ '^[a-f0-9]{64}$'
    and a.chave_cliente_hash = encode(sha256(convert_to(p_chave, 'UTF8')), 'hex')
    and p_telefone ~ '^[0-9]{10,11}$'
    and regexp_replace(regexp_replace(coalesce(a.cliente_telefone, ''), '[^0-9]', '', 'g'), '^55([0-9]{10,11})$', '\1') = p_telefone
  order by case when a.inicio >= now() then 0 else 1 end,
    case when a.inicio >= now() then a.inicio end asc,
    a.inicio desc, a.id
$$;

create or replace function public.talento_cancelar_meu_horario(p_chave text, p_agendamento uuid, p_telefone text)
returns boolean
language sql volatile security definer set search_path = ''
as $$
  with cancelado as (
    update public.agendamentos
    set status = 'cancelado'
    where id = p_agendamento
      and p_chave ~ '^[a-f0-9]{64}$'
      and chave_cliente_hash = encode(sha256(convert_to(p_chave, 'UTF8')), 'hex')
      and p_telefone ~ '^[0-9]{10,11}$'
      and regexp_replace(regexp_replace(coalesce(cliente_telefone, ''), '[^0-9]', '', 'g'), '^55([0-9]{10,11})$', '\1') = p_telefone
      and inicio > now()
      and lower(trim(coalesce(status, ''))) in ('confirmado', 'agendado', 'pendente')
    returning id
  )
  select exists (select 1 from cancelado)
$$;

revoke all on function public.talento_meus_horarios(text, text) from public, anon, authenticated;
revoke all on function public.talento_cancelar_meu_horario(text, uuid, text) from public, anon, authenticated;
grant execute on function public.talento_meus_horarios(text, text) to anon, authenticated;
grant execute on function public.talento_cancelar_meu_horario(text, uuid, text) to anon, authenticated;
