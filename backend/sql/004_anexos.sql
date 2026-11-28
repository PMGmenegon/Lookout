-- Prints enviados junto com o relato (POST /casos, campo "prints"). Rodar no SQL Editor do Supabase,
-- depois de 001, 002 e 003. Pode rodar de novo sem problema.
-- A imagem fica em base64: são no máximo 2 por caso, de até 4 MiB, e só o backend (service key) lê.

create table if not exists caso_anexos (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references casos(id) on delete cascade,
  ordem int not null,
  mime text not null check (mime in ('image/png', 'image/jpeg', 'image/webp')),
  dados text not null,
  criado_em timestamptz not null default now(),
  unique (caso_id, ordem)
);

alter table caso_anexos enable row level security;
