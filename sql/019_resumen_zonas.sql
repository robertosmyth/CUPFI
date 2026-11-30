-- ═══════════════════════════════════════════════════════════════
-- 019 · Resumen público: zonas principales por partido
-- ═══════════════════════════════════════════════════════════════
-- Reemplaza resumen_red() (sql/018): la página principal ya no tiene mapa
-- y muestra los 8 partidos con más empresas, aunque tengan 1 o 2; el resto
-- va a "Otras zonas". Sigue devolviendo SOLO totales (nunca nombres, CUIT,
-- emails ni direcciones).
--
-- Se puede correr más de una vez (create or replace).

create or replace function public.resumen_red()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with e as (
    select e.id,
           e.sector_id,
           e.provincia_id,
           p.nombre as provincia,
           case
             when coalesce(nullif(btrim(e.pais), ''), 'Argentina') <> 'Argentina' then null
             when e.provincia_id = '02' then 'Ciudad de Buenos Aires'
             else nullif(btrim(e.departamento), '')
           end as partido
    from public.empresas e
    left join public.provincias p on p.id = e.provincia_id
  ),
  -- Zona = partido. Las comunas de CABA cuentan como una sola zona. Se
  -- muestran las 8 con más empresas (a igual cantidad, primero las de la
  -- provincia con más empresas); el resto, las de otros países y las que no
  -- tienen partido cargado van a "Otras zonas".
  z as (
    select partido as nombre, provincia, provincia_id, count(*)::int as n
    from e
    where partido is not null
    group by partido, provincia, provincia_id
  ),
  por_prov as (
    select provincia_id, count(*) as np from e group by provincia_id
  ),
  top as (
    select z.*, row_number() over (order by z.n desc, pp.np desc nulls last, z.nombre) as orden
    from z left join por_prov pp on pp.provincia_id is not distinct from z.provincia_id
    order by orden limit 8
  ),
  zonas as (
    select jsonb_build_object('nombre', nombre, 'provincia', provincia, 'provincia_id', provincia_id,
                              'tipo', 'partido', 'n', n) as z, orden
    from top
  ),
  otras as (
    select (select count(*) from e)::int - coalesce((select sum(n) from top), 0)::int as n
  ),
  rubros as (
    select s.nombre, count(*)::int as n
    from e join public.sectores s on s.id = e.sector_id
    group by s.nombre
  ),
  -- "Tiene oferta en la red": otra empresa ofrece esa categoría (en "Otros",
  -- la misma descripción, normalizada como en las sugerencias de sql/017). "Otros" no entra en el ranking: es texto libre.
  nec as (
    select i.categoria_id, i.empresa_id, c.es_otros,
           exists (select 1 from public.empresa_items o
                   where o.tipo = 'oferta' and o.categoria_id = i.categoria_id
                     and o.empresa_id <> i.empresa_id
                     and (not c.es_otros or (public.f_tag(o.subcategoria) = public.f_tag(i.subcategoria)
                                           and public.f_tag(i.subcategoria) <> ''))) as con_oferta
    from public.empresa_items i
    join public.categorias c on c.id = i.categoria_id
    where i.tipo = 'necesidad'
  ),
  nec_cat as (
    select c.nombre, count(*)::int as n, count(*) filter (where con_oferta)::int as con_oferta
    from nec join public.categorias c on c.id = nec.categoria_id
    where not nec.es_otros
    group by c.nombre
  )
  select jsonb_build_object(
    'empresas',        (select count(*)::int from e),
    'graduados',       (select count(*)::int from public.profiles),
    'vinculaciones',   (select count(*)::int from public.conexiones where match_at is not null),
    'zonas',           coalesce((select jsonb_agg(z order by orden) from zonas), '[]'::jsonb),
    'otras_zonas',     (select n from otras),
    'rubros',          coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'n', n) order by n desc, nombre) from rubros), '[]'::jsonb),
    'sin_rubro',       (select count(*)::int from e where sector_id is null),
    'necesidades',     (select count(*)::int from nec),
    'necesidades_con_oferta', (select count(*)::int from nec where con_oferta),
    'necesidades_otros', (select count(*)::int from nec where es_otros),
    'necesidades_cat', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'n', n, 'con_oferta', con_oferta)
                                                  order by n desc, nombre)
                                 from (select * from nec_cat order by n desc, nombre limit 8) t), '[]'::jsonb)
  );
$$;

comment on function public.resumen_red() is
  'Totales públicos de la red (sin nombres ni ubicaciones exactas) para la página principal. Ver sql/018.';

revoke execute on function public.resumen_red() from public;
grant execute on function public.resumen_red() to anon, authenticated;
