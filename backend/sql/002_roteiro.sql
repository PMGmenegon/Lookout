-- Busca de roteiros parecidos (ligação por roteiro do POST /casos). Rodar no SQL Editor do Supabase,
-- depois do 001_schema.sql. Pode rodar de novo sem problema.
-- A consulta chega como texto ("[0.1,0.2,...]") porque a API REST não converte lista em vector.

create or replace function casos_roteiro_parecido(consulta text, limiar float, excluir uuid)
returns table (id uuid, cliente_id text, similaridade float)
language sql stable
as $$
  select c.id, c.cliente_id, 1 - (c.roteiro_embedding <=> consulta::vector(768)) as similaridade
  from casos c
  where c.roteiro_embedding is not null
    and c.id <> excluir
    and 1 - (c.roteiro_embedding <=> consulta::vector(768)) >= limiar
  order by c.roteiro_embedding <=> consulta::vector(768)
  limit 20;
$$;
