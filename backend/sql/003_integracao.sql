-- Integração com o frontend. Rodar depois de 001_schema.sql e 002_roteiro.sql.
-- Pode rodar novamente sem duplicar dados ou objetos.

alter table casos drop constraint if exists casos_cliente_id_check;

update casos set cliente_id = case cliente_id
  when 'fintech_a' then 'citibank' when 'fintech_b' then 'inst_b'
  when 'fintech_c' then 'inst_c' when 'fintech_d' then 'inst_d'
  when 'fintech_e' then 'inst_e' else cliente_id end;
update indicadores set conta_cliente_id = case conta_cliente_id
  when 'fintech_a' then 'citibank' when 'fintech_b' then 'inst_b'
  when 'fintech_c' then 'inst_c' when 'fintech_d' then 'inst_d'
  when 'fintech_e' then 'inst_e' else conta_cliente_id end;
update execucoes set cliente_id = case cliente_id
  when 'fintech_a' then 'citibank' when 'fintech_b' then 'inst_b'
  when 'fintech_c' then 'inst_c' when 'fintech_d' then 'inst_d'
  when 'fintech_e' then 'inst_e' else cliente_id end;

alter table casos add constraint casos_cliente_id_check
  check (cliente_id in ('citibank','inst_b','inst_c','inst_d','inst_e'));
alter table casos add column if not exists nome_vitima text;
alter table casos add column if not exists canal_entrada text;
alter table casos add column if not exists carga_ref text unique;

create table if not exists redes (
  codigo text primary key,
  ordem int not null default 0,
  nome text not null,
  titulo text not null,
  tipologia text not null,
  roteiro text not null default '',
  extras jsonb not null default '{}'
);
alter table redes enable row level security;
alter table execucoes add column if not exists rede_codigo text;
create unique index if not exists execucoes_unica_idx
  on execucoes (cliente_id, rede_codigo, acao_id) where rede_codigo is not null;
create index if not exists casos_rede_codigo_idx on casos (rede_codigo);
