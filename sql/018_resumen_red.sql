-- ═══════════════════════════════════════════════════════════════
-- 018 · Resumen público de la red (página principal antes de ingresar)
-- ═══════════════════════════════════════════════════════════════
-- Una sola función, visible también sin sesión (anon), que devuelve SOLO
-- totales: nunca nombres, CUIT, emails ni ubicaciones exactas.
--
-- Zonas: por partido (o "Ciudad de Buenos Aires"). Para que no se pueda
-- adivinar qué empresa es, un partido aparece solo si tiene 3 o más; las
-- demás se suman a su provincia ("Resto de Buenos Aires") si ahí llegan a
-- 3, y si no, a "Otras zonas". El punto del mapa de un partido es el
-- promedio de sus empresas, redondeado (≈1 km); el de una provincia lo
-- pone la página.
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
           end as partido,
           coalesce(nullif(btrim(e.pais), ''), 'Argentina') = 'Argentina' as en_arg,
           e.lat, e.lng
    from public.empresas e
    left join public.provincias p on p.id = e.provincia_id
  ),
  z_partido as (
    select provincia_id, provincia, partido, count(*)::int as n,
           round(avg(lat)::numeric, 2) as lat, round(avg(lng)::numeric, 2) as lng
    from e
    where partido is not null
    group by provincia_id, provincia, partido
    having count(*) >= 3
  ),
  resto as (
    select e.* from e
    where not exists (select 1 from z_partido z
                      where z.provincia_id is not distinct from e.provincia_id and z.partido = e.partido)
  ),
  z_prov as (
    select r.provincia_id, r.provincia, count(*)::int as n,
           exists (select 1 from z_partido z where z.provincia_id = r.provincia_id) as es_resto
    from resto r
    where r.en_arg and r.provincia_id is not null
    group by r.provincia_id, r.provincia
    having count(*) >= 3
  ),
  zonas as (
    select jsonb_build_object('nombre', partido, 'provincia', provincia, 'provincia_id', provincia_id,
                              'tipo', 'partido', 'n', n, 'lat', lat, 'lng', lng) as z, n
    from z_partido
    union all
    select jsonb_build_object('nombre', case when es_resto then 'Resto de ' || provincia else provincia end,
                              'provincia', provincia, 'provincia_id', provincia_id,
                              'tipo', 'provincia', 'n', n), n
    from z_prov
  ),
  otras as (
    select count(*)::int as n from resto r
    where not (r.en_arg and r.provincia_id is not null
               and exists (select 1 from z_prov z where z.provincia_id = r.provincia_id))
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
    'zonas',           coalesce((select jsonb_agg(z order by n desc, z->>'nombre') from zonas), '[]'::jsonb),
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
