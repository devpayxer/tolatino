-- 0252 · Uniones entre una llave y una columna de texto polimórfica, sin leer la tabla de la llave entera (29 nov, LAUNCH 9b «Lo que queda de las llaves
-- convertidas a texto», punto 2).
-- La clase: `u.id::text = a.actor_id` (auditorías de Super Admin), `x.id::text = q.subject_id` (colas), `p.id::text = m.owner_id` (fotos), `u.id::text =
-- e.actor_id` (línea de tiempo de un pedido). La columna de texto es polimórfica (guarda uuid, bigint o texto según su `*_kind`), así que no se convierte a
-- uuid o bigint; pero convertir la LLAVE a texto tapa su índice: Postgres no puede buscar `id::text = $x` por la llave primaria y recorre la tabla entera
-- (users a 1M de cuentas: ~150 ms por búsqueda, y una unión hash que la lee toda; la medida está en LAUNCH). Lo correcto es convertir el TEXTO a la
-- llave: `u.id = uuid_o_nulo(a.actor_id)`, que sí usa la llave primaria (búsqueda por llave, una por fila de la página).
-- Dos funciones, espejo de lib/llave-sql.ts (uuidONulo, enteroONulo): devuelven la llave si el texto lo es y NULL si no, SIN lanzar error (`id = null`
-- no encuentra nada, igual que el `id::text = …` de antes con un texto que no era llave). Así la consulta es segura con cualquier fila de otro tipo
-- (un `actor_kind = 'system'` con texto que no es uuid) y no depende del orden en que Postgres evalúe el filtro de tipo y la conversión. Inmutables y
-- sin STRICT (para que Postgres las deje en línea dentro de la consulta y las trate como constante de la fila de fuera: búsqueda por índice).
-- Y un índice: la pantalla Super Admin › Sistema › Auditoría lista las últimas N acciones (`order by at desc limit N`) y audit_entries solo tenía índices
-- por actor, ciudad y objetivo: sin uno por fecha lee la tabla entera para ordenarla (141 ms con 1,5 M de filas, lineal con la tabla) y, con la unión a
-- users, el plan no podía parar al llegar a N. Sin «concurrently» (como la 0233 y la 0235: migracionConTransaccion; con la tabla grande de verdad, la vía
-- concurrently de 9o, LAUNCH «Índices sobre tablas grandes en producción»): audit_entries solo recibe inserciones y en la fase 9 nace vacía; 1 s con 1,5 M de filas.
-- compatible: son dos funciones nuevas (no existían) y ninguna tabla cambia: la app anterior no las llama ni las nota; la app nueva corre después de esta
-- migración (las migraciones terminan antes de que el despliegue cambie de app).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function uuid_o_nulo(t text) returns uuid language sql immutable parallel safe as
$$ select case when t ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then t::uuid end $$;

create or replace function entero_o_nulo(t text) returns bigint language sql immutable parallel safe as
$$ select case when t ~ '^[0-9]{1,18}$' then t::bigint end $$;

create index if not exists audit_entries_at_idx on audit_entries (at desc);

comment on function uuid_o_nulo(text) is 'El uuid del texto, o NULL si no lo es (sin error). Para `llave = uuid_o_nulo(col_de_texto)`: usa el índice de la llave. Espejo de uuidONulo (lib/llave-sql.ts). Guardián: llaveSinTexto.';
comment on function entero_o_nulo(text) is 'El entero (1 a 18 dígitos) del texto, o NULL si no lo es (sin error). Para `llave = entero_o_nulo(col_de_texto)`: usa el índice de la llave. Espejo de enteroONulo (lib/llave-sql.ts). Guardián: llaveSinTexto.';

commit;
