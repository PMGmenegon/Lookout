-- Lookout · schema (Pessoa 2). Rodar uma vez no SQL Editor do Supabase.
-- vector(768) TEM que bater com EMBED_DIM.

create extension if not exists vector;

create table if not exists casos (
  id uuid primary key default gen_random_uuid(),
  -- fintech_a e fintech_b usam o app; c, d, e só existem na base pré-carregada das redes
  cliente_id text not null check (cliente_id in ('fintech_a','fintech_b','fintech_c','fintech_d','fintech_e')),
  relato text not null,
  registro jsonb not null,
  roteiro_resumo text not null default '',
  roteiro_embedding vector(768),
  idade_vitima int,                        -- só aparece para o próprio cliente
  rede_codigo text,                        -- ex.: 'LK-07'; definido pela carga de dados
  rede_titulo text,
  criado_em timestamptz not null default now()
);

create table if not exists indicadores (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('telefone','chave_pix')),
  valor text not null,                     -- normalizado
  conta_cliente_id text,                   -- chave que é conta de um cliente nosso (conta laranja interna)
  unique (tipo, valor)
);

create table if not exists caso_indicador (
  caso_id uuid references casos(id) on delete cascade,
  indicador_id uuid references indicadores(id) on delete cascade,
  primary key (caso_id, indicador_id)
);

create table if not exists ligacoes (
  id uuid primary key default gen_random_uuid(),
  caso_origem uuid references casos(id) on delete cascade,
  caso_destino uuid references casos(id) on delete cascade,
  motivo text not null check (motivo in ('telefone','chave_pix','roteiro')),
  score real not null default 1.0,
  criado_em timestamptz not null default now(),
  unique (caso_origem, caso_destino, motivo)
);

-- Registro de decisões do passo 4 (Ações). Nenhum sistema externo é chamado.
create table if not exists execucoes (
  id uuid primary key default gen_random_uuid(),
  rede_caso uuid references casos(id) on delete cascade,
  acao_id text not null,
  cliente_id text not null,
  analista text not null,
  passos jsonb not null,
  executada_em timestamptz not null default now()
);

create index if not exists casos_cliente_idx on casos (cliente_id);
create index if not exists caso_indicador_indicador_idx on caso_indicador (indicador_id);
create index if not exists ligacoes_destino_idx on ligacoes (caso_destino);

-- Só o backend (service key) acessa; sem policies, a chave pública não lê nada.
alter table casos enable row level security;
alter table indicadores enable row level security;
alter table caso_indicador enable row level security;
alter table ligacoes enable row level security;
alter table execucoes enable row level security;
