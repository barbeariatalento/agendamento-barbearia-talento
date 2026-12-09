alter table public.agendamentos
  add column cancelamento_hash text
  constraint agendamentos_cancelamento_hash_formato
  check (cancelamento_hash ~ '^[a-f0-9]{64}$');

create unique index agendamentos_cancelamento_hash_idx
  on public.agendamentos (cancelamento_hash)
  where cancelamento_hash is not null;
