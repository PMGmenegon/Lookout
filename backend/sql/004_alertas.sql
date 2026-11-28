create table if not exists alertas (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null,
  criado_em timestamptz not null default now(),
  status text not null default 'novo' check (status in ('novo','confirmado','descartado')),
  risco text not null check (risco in ('alto','medio')),
  score real not null,
  rede text,
  motivos jsonb not null default '[]',
  transacao jsonb not null,
  analista text,
  decidido_em timestamptz,
  caso_id uuid references casos(id) on delete set null
);
alter table alertas enable row level security;
create index if not exists alertas_cliente_idx on alertas (cliente_id, criado_em desc);
