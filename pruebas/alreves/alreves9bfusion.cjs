// Prueba al revés de los guardianes fusionMueveLoQueDice, fusionSinFilasImposibles y purgaConMarca, y de la prueba fila por fila fusion9b (28-29 nov,
// LAUNCH 9b «La fusión de cuentas falla entera si la cuenta comentó en la Comunidad», «El barrido de la purga lee cada minuto TODAS las cuentas
// borradas de la historia», «La fusión de dos cuentas que se relacionaban entre sí deja filas que la app no permite» y «La fusión de cuentas sin una
// prueba permanente fila por fila»; 0237, 0238, 0240). La fusión mueve lo que el mapa dice que mueve: ningún disparador de una tabla «mover» rechaza el
// cambio de su columna sin fusion_en_curso(old, new), que nunca es nula, y solo lib/datos/fusionar.ts pone tl.fusion (local, con el par, antes de
// mover; vacía después). Lo que apunta a la cuenta que queda de una forma que la app no permite (CON_LA_OTRA) se queda en la fusionada, la base lo
// rechaza también al cambiar la persona, dentro de la fusión los disparadores no suman por fila (fusionar recalcula al final por conjuntos: por fila
// era cuadrático), los bloqueos de la que se va pasan a la que queda, la dueña de un negocio no se fusiona, ninguna de las dos con una sanción
// activa tampoco, y fusionar solo corre dentro de una transacción. La purga
// completa deja users.purged_at (solo si no quedó nada, en su transacción), el barrido lee solo las vencidas sin marca por su índice parcial y cada
// vuelta marca una tanda de las purgadas sin marca.
//   - guardianes: se inyecta el defecto, el guardián debe fallar con SU mensaje ([nombre]); se restaura. «crear»: se crea el archivo, se corre y se borra.
//   - fusion9b (contra la base, no necesita el servidor): se inyecta el defecto en el código (fusionar.ts, la propia prueba) o en la base (un
//     disparador de vuelta a como estaba antes de la 0240, restaurado con la 0240 misma, que es idempotente); fusion9b debe salir en rojo con SU
//     comprobación. Al final, los guardianes y fusion9b vuelven a pasar.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ;
const M7 = 'packages/db/migrations/0237_fusion_mueve_comentarios_y_acceso.sql', M8 = 'packages/db/migrations/0238_purga_marca_completa.sql',
  M40 = 'packages/db/migrations/0240_fusion_sin_filas_imposibles.sql',
  F = 'apps/web/lib/datos/fusionar.ts', P = 'apps/web/lib/datos/purgar.ts', E2E = 'pruebas/e2e/datos9d.cjs', F9 = 'pruebas/e2e/fusion9b.cjs';
const FM = 'fusionMueveLoQueDice', PM = 'purgaConMarca', FS = 'fusionSinFilasImposibles';
const casos = [
  // fusionMueveLoQueDice: un disparador que vuelve a rechazar el cambio de autor (o de la persona de la lista) sin la excepción de la fusión
  [FM, M7, ' and not fusion_en_curso(old.author_user_id, new.author_user_id) then', ' then'],
  [FM, M7, '(new.user_id <> old.user_id and not fusion_en_curso(old.user_id, new.user_id)) or new.created_at', 'new.user_id <> old.user_id or new.created_at'],
  // la excepción con OTRO par (de la que queda a la fusionada): deja mover lo que no es
  [FM, M7, 'not fusion_en_curso(old.author_user_id, new.author_user_id)', 'not fusion_en_curso(new.author_user_id, old.author_user_id)'],
  // fusion_en_curso que puede ser nula (un «and not null» no rechaza nada); un disparador que lee tl.fusion por su cuenta
  [FM, M7, "select coalesce(coalesce(current_setting('tl.fusion', true), '') = de::text || '>' || a::text, false)", "select current_setting('tl.fusion', true) = de::text || '>' || a::text"],
  [FM, M7, 'and not fusion_en_curso(old.author_user_id, new.author_user_id)', "and coalesce(current_setting('tl.fusion', true), '') = '' and not fusion_en_curso(old.author_user_id, new.author_user_id)"],
  // fusionar: tl.fusion de sesión (queda encendida para quien use la conexión después), sin apagarla al terminar, o desde otro archivo
  [FM, F, "select set_config('tl.fusion', $1::text, true)", "select set_config('tl.fusion', $1::text, false)"],
  [FM, F, "  await c.query(`select set_config('tl.fusion', '', true)`);\n", ''],
  [FM, F, "[`${o.desde}>${o.hacia}`]", "[`${o.hacia}>${o.desde}`]"],
  // la prueba de punta a punta sin la cuenta que comentó o sin el al revés en la base
  [FM, E2E, "'la fusión movió su comentario de la Comunidad a la otra cuenta", "'la fusión movió lo suyo a la otra cuenta"],
  [FM, E2E, '`sin la fusión (o con la de otro par) la base no deja cambiar el autor de un comentario ni la persona de la lista;', '`la fusión;'],
  // fusionSinFilasImposibles: fusionar sin mirar la transacción, o mirándola después de empezar; el update sin lo que se queda; sin contarlo ni
  // anotarlo; sin recalcular user_stats
  [FS, F, '  if (!xa || xa !== xb) throw new Error("fusionar: va dentro de una transacción (tx); fuera de una, cada paso se confirmaría solo y la fusión podría quedar a medias. No se movió nada.");\n', ''],
  [FS, F, "${choque.length ? ` and ${choque.join(\" and \")}` : \"\"}${fuera}`, [o.desde, o.hacia]);", "${choque.length ? ` and ${choque.join(\" and \")}` : \"\"}`, [o.desde, o.hacia]);"],
  [FS, F, ', tables, stayed) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::text, $6::text, $7::jsonb, $8::jsonb)`', ', tables) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::text, $6::text, $7::jsonb)`'],
  [FS, F, "  await c.query(`select user_stats_refresh($1::uuid), user_stats_refresh($2::uuid)`, [o.desde, o.hacia]);\n", ''],
  // CON_LA_OTRA: seguir a alguien bloqueado vuelve a pasar; la reseña del propio negocio pasa; una condición con $1 (la que se va) o con «;»
  [FS, F, ' or com_bloqueados($2::uuid, x.target_id::uuid) else false end`', ' else false end`'],
  [FS, F, 'business_id: { queda: SU_NEGOCIO("business_id"), regla: "la reseña del dueño (o de su equipo) a su propio negocio: conflicto de interés (motivo «coi» de Reportar una reseña)" },', 'business_id: NEGOCIO_PASA,'],
  [FS, F, 'v.target_id = x.id and v.user_id = $2::uuid)`;', 'v.target_id = x.id and v.user_id in ($1::uuid, $2::uuid))`;'],
  // 0240: el seguimiento vuelve a mirarse solo al insertar; las cifras solo al insertar y al borrar; la mejor respuesta no pasa con el autor; el voto
  // al comentario sin mirar con el autor nuevo
  [FS, M40, 'create trigger follows_antes before insert or update of follower_user_id, target_kind, target_id on follows', 'create trigger follows_antes before insert on follows'],
  [FS, M40, 'create trigger follows_comunidad after insert or update of follower_user_id, target_kind, target_id or delete on follows', 'create trigger follows_comunidad after insert or delete on follows'],
  [FS, M40, "  elsif exists (select 1 from com_posts p where p.id = new.post_id and p.best_comment_id = new.id) then\n    perform com_perfil_suma(old.author_user_id, 'answers_best_n', -1);\n    perform com_perfil_suma(new.author_user_id, 'answers_best_n', 1);\n", ''],
  [FS, M40, "    if exists (select 1 from com_votes v where v.target_kind = 'comment' and v.target_id = new.id and v.user_id = new.author_user_id) then raise exception 'lo propio no se vota'; end if;\n", ''],
  // 29 nov (revisión de Fable) · dentro de la fusión los disparadores vuelven a sumar por fila; followers_n de a quien se sigue aunque no cambió;
  // com_perfil_recalcular que cuenta otra cosa; fusionar sin recalcular, sin copiar los bloqueos en los dos sentidos, fusionando a la dueña de un
  // negocio o contando solo lo que «queda» (sin el choque)
  [FS, M40, "  if tg_op = 'UPDATE' and fusion_en_curso(old.follower_user_id, new.follower_user_id) then return null; end if;\n", ''],
  [FS, M40, "  if fusion_en_curso(old.author_user_id, new.author_user_id) then return null; end if;\n", ''],
  [FS, M40, "    if tg_op = 'DELETE' or new.target_kind <> 'user' or new.target_id <> old.target_id then perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1); end if;", "    perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1);"],
  [FS, M40, "posts_n = (select count(*)::int from com_posts p where p.author_user_id = uid and p.status = 'visible'),", "posts_n = (select count(*)::int from com_posts p where p.author_user_id = uid),"],
  [FS, F, "  await c.query(`select com_perfil_recalcular($1::uuid), com_perfil_recalcular($2::uuid)`, [o.desde, o.hacia]);\n", ''],
  [FS, F, "\n       union\n       select b.user_id, $2::uuid, b.kind from user_blocks b where b.target_user_id = $1::uuid and b.removed_at is null and b.user_id <> $2::uuid", ''],
  [FS, F, "  if (neg) return { ok: false, msg: `La cuenta que se va es dueña o del equipo de «${neg}»: transfiere el negocio (o quítale el acceso en Equipo) antes de fusionar.` };\n", ''],
  [FS, F, "select count(*)::int as n from ${T} x where x.${K} = $1::uuid`, [o.desde])", "select count(*)::int as n from ${T} x where x.${K} = $1::uuid and (${queda.join(\" or \") || 'false'})`, [o.desde])"],
  // seguridad: fusionar una cuenta sancionada (la que se va o la que queda), o con un criterio de «sanción activa» que no mira las de la Comunidad
  [FS, F, '  if (d.sancion) return { ok: false, msg: "La cuenta que se va tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };\n', ''],
  [FS, F, '  if (h.sancion) return { ok: false, msg: "La cuenta que queda tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };\n', ''],
  [FS, F, "and x.kind in ('mute7', 'nopub', 'susp14', 'ban'))) as sancion", "and false)) as sancion"],
  // la prueba fila por fila sin su comprobación de los «queda», sin el reparto
  [FS, F9, "cada «queda» de CON_LA_OTRA tiene aquí una fila que lo prueba", "cada regla tiene su fila"],
  [FS, 'pruebas/reparto.json', '   "fusion9b",\n', ''],
  // purgaConMarca: el barrido otra vez sobre todas las borradas, sin la tanda que marca, la marca de una purga incompleta, la tanda sin su corrida completa
  [PM, P, "u.delete_at is not null and u.delete_at <= now() and u.purged_at is null and u.status <> 'merged'", "u.delete_at is not null and u.delete_at <= now() and u.status <> 'merged'"],
  [PM, P, '  await B.uno("marca", () => marcarPurgadas());\n', ''],
  [PM, P, 'if (pendientes === 0) await c.query(`update users set purged_at = now()', 'await c.query(`update users set purged_at = now()'],
  [PM, P, '\n                and exists (select 1 from purge_runs p where p.user_id = v.id and p.ok)', ''],
  // el índice parcial sin la marca (vuelve a tener todas las purgadas) o solo por la fecha
  [PM, M8, "where delete_at is not null and purged_at is null and status <> 'merged';", "where delete_at is not null and status <> 'merged';"],
  [PM, M8, 'on users (delete_at, id) where', 'on users (delete_at) where'],
  // la prueba de punta a punta sin la marca
  [PM, E2E, "'users.purged_at: la purga completa deja su marca", "'la purga completa"],
];
const crear = [
  // fusionMueveLoQueDice: una migración nueva vuelve a la versión de la 0098 (sin la excepción); otra pone un disparador que no deja actualizar una
  // tabla «mover»; otro archivo de la app enciende tl.fusion
  [FM, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ncreate or replace function com_comments_forma() returns trigger language plpgsql as $$\nbegin\n  if tg_op = 'UPDATE' then\n    if (new.post_id, new.parent_id, new.reply_to_id, new.author_user_id) is distinct from (old.post_id, old.parent_id, old.reply_to_id, old.author_user_id) then\n      raise exception 'un comentario no cambia de publicación, de hilo ni de autor';\n    end if;\n    return new;\n  end if;\n  return new;\nend $$;\ncommit;\n"],
  [FM, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ncreate or replace function zz_favoritos() returns trigger language plpgsql as $$\nbegin\n  raise exception 'un guardado no cambia';\nend $$;\ncreate trigger zz_favoritos before update on favorites for each row execute function zz_favoritos();\ncommit;\n"],
  [FM, 'apps/web/lib/zzfusion.ts', "import \"server-only\";\nimport type { PoolClient } from \"pg\";\nexport const abrir = (c: PoolClient) => c.query(\"select set_config('tl.fusion', 'x', true)\");\n"],
  // fusionSinFilasImposibles: una migración nueva devuelve follows_comunidad a contar solo al insertar y al borrar
  [FS, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ndrop trigger if exists follows_comunidad on follows;\ncreate trigger follows_comunidad after insert or delete on follows for each row execute function follows_comunidad();\ncommit;\n"],
  // purgaConMarca: otro archivo pone la marca
  [PM, 'apps/web/lib/zzpurga.ts', "import \"server-only\";\nimport type { PoolClient } from \"pg\";\nexport const marcar = (c: PoolClient, id: string) => c.query(\"update users set purged_at = now() where id = $1\", [id]);\n"],
];
// fusion9b contra la base: [archivo, texto, reemplazo, lo que fusion9b debe decir al fallar]
const casosBase = [
  // una tabla del mapa sin su caso en la prueba
  [F9, "  'early_access.user_id': async (x) =>", "  'zz_early_access.user_id': async (x) =>", 'cada fila «mover» del mapa tiene su caso en esta prueba; faltan: early_access.user_id'],
  // el autoseguimiento otra vez: fusionar mueve el seguimiento a la cuenta que queda (la base lo rechaza: la fusión entera falla)
  [F, "then x.target_id = $2::text or com_bloqueados(", "then com_bloqueados(", 'nadie se sigue a sí mismo'],
  // una relación sin decidir (la columna del enlace de la lista de acceso)
  [F, '  "early_access.user_id": { columnas: { source_code: NADIE } },\n', '', 'sin decidir: early_access.user_id → source_code'],
  // la reseña del propio negocio se mueve
  [F, 'business_id: { queda: SU_NEGOCIO("business_id"), regla: "la reseña del dueño (o de su equipo) a su propio negocio: conflicto de interés (motivo «coi» de Reportar una reseña)" },', 'business_id: NEGOCIO_PASA,', '✗ reviews.user_id: se queda en la fusionada: reseña del negocio de la cuenta que queda'],
  // fusionar fuera de una transacción no lo mira
  [F, '  if (!xa || xa !== xb) throw new Error("fusionar: va dentro de una transacción (tx); fuera de una, cada paso se confirmaría solo y la fusión podría quedar a medias. No se movió nada.");\n', '', '✗ fusionar sin transacción lanza un error claro antes de nada'],
  // 29 nov · sin recalcular las cifras de la Comunidad al final (dentro de la fusión no se suman por fila); sin copiar los bloqueos; fusionando a la dueña
  [F, "  await c.query(`select com_perfil_recalcular($1::uuid), com_perfil_recalcular($2::uuid)`, [o.desde, o.hacia]);\n", '', '✗ H: seguidores'],
  [F, "[o.desde, o.hacia])).rowCount ?? 0;", "[o.hacia, o.hacia])).rowCount ?? 0;", '✗ fusionar copia 2 bloqueos de D a H'],
  [F, "  if (neg) return { ok: false, msg: `La cuenta que se va es dueña o del equipo de «${neg}»: transfiere el negocio (o quítale el acceso en Equipo) antes de fusionar.` };\n", '', '✗ la dueña de un negocio no se fusiona'],
  // seguridad: la cuenta sancionada se fusiona (la que se va; la que queda con una sanción de la Comunidad que el estado de la cuenta no dice)
  [F, '  if (d.sancion) return { ok: false, msg: "La cuenta que se va tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };\n', '', '✗ la cuenta que se va silenciada no se fusiona y nada se movió'],
  [F, "                           and x.kind in ('mute7', 'nopub', 'susp14', 'ban'))) as sancion", "                           and false)) as sancion", '✗ la cuenta que queda con una sanción viva de la Comunidad no se fusiona'],
  // sin recalcular user_stats_cache
  [F, "  await c.query(`select user_stats_refresh($1::uuid), user_stats_refresh($2::uuid)`, [o.desde, o.hacia]);\n", '', '✗ user_stats_cache de D y H ya es lo que calcula user_stats_refresh'],
];
// fusion9b contra la base, con la base como antes de la 0240 (se restaura corriendo la 0240, idempotente): [lo que se rompe, el código que se cambia (o null), lo que fusion9b debe decir]
const SUMA_POR_FILA = "create or replace function follows_comunidad() returns trigger language plpgsql as $f$ begin if tg_op in ('UPDATE', 'DELETE') and old.target_kind = 'user' then perform com_perfil_suma(old.follower_user_id, 'following_n', -1); perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1); end if; if tg_op in ('INSERT', 'UPDATE') and new.target_kind = 'user' then perform com_perfil_suma(new.follower_user_id, 'following_n', 1); perform com_perfil_suma(new.target_id::uuid, 'followers_n', 1); end if; return null; end $f$;";
const AUTOR_POR_FILA = "create or replace function com_autor_cifras() returns trigger language plpgsql as $f$ begin if tg_table_name = 'com_posts' and old.status = 'visible' then perform com_perfil_suma(old.author_user_id, 'posts_n', -1); perform com_perfil_suma(new.author_user_id, 'posts_n', 1); end if; return null; end $f$;";
const casosDeLaBase = [
  // 29 nov (revisión de Fable) · dentro de la fusión follows_comunidad vuelve a sumar por fila (y a tocar el perfil de cada seguido): cuadrático y con candado
  [SUMA_POR_FILA, null, '✗ dentro de la fusión no se suma por fila'],
  [SUMA_POR_FILA, null, '✗ dentro de la fusión el perfil de a quien se sigue no se toca'],
  // com_autor_cifras vuelve a sumar por fila dentro de la fusión
  [AUTOR_POR_FILA, null, '✗ dentro de la fusión no se suma por fila'],
  // las cifras de quien sigue, solo al insertar y al borrar: fuera de una fusión, el seguimiento que cambia de persona deja su cifra atrás
  ['drop trigger if exists follows_comunidad on follows; create trigger follows_comunidad after insert or delete on follows for each row execute function follows_comunidad();', null, '✗ fuera de una fusión el seguimiento que cambia de persona sí mueve su cifra'],
  // el autoseguimiento con la base de antes (sin mirar al cambiar la persona) y fusionar sin esa condición: la fila se mueve en silencio
  ['drop trigger if exists follows_antes on follows; create trigger follows_antes before insert on follows for each row execute function follows_antes();', [F, "then x.target_id = $2::text or com_bloqueados(", "then com_bloqueados("], '✗ follows.follower_user_id: se queda en la fusionada: seguía a la cuenta que queda'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
for (const [g, f, c] of crear) {
  const ruta = path.join(R, f), dir = path.dirname(ruta), nuevo = !fs.existsSync(dir);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(ruta, c);
  let r; try { r = correr(g); } finally { fs.unlinkSync(ruta); if (nuevo) try { fs.rmdirSync(dir); } catch { /* no vacía */ } }
  informe(g, `crear ${f.split('/').pop()}`, r);
}
// ── fusion9b contra la base ──
// Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs, el guardián alrevesConSuTexto) solo se mira que cada texto a cambiar siga ahí: fusion9b no corre
// contra la base ni se toca la base (si no, esta suite pasa de los 120 s de esa pasada y sus resultados no valen: la precarga anula las escrituras).
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
const base = () => { if (soloTextos) return { st: 1, txt: '(solo textos)' }; const r = spawnSync('node', [F9], { cwd: R, encoding: 'utf8' }); return { st: r.status, txt: `${r.stdout || ''}\n${r.stderr || ''}` }; };
const cambiar = (f, a, b, fn) => {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) return null;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { return fn(); } finally { fs.writeFileSync(ruta, orig); }
};
const cazo = (r, msg) => r && r.st !== 0 && r.txt.includes(msg);
const decir = (que, msg, r) => { total++; const si = cazo(r, msg); if (si) bien++; console.log(`  ${si ? '✓' : '✗'} fusion9b al revés (${que} → «${msg}»)${si ? '' : !r ? ' → no encontré el texto a cambiar' : r.st === 0 ? ' → fusion9b no falló' : ' → falló con otra cosa: ' + (r.txt.match(/✗ .*/) || [r.txt.slice(-200)])[0].slice(0, 200)}`); };
for (const [f, a, b, msg] of casosBase) decir(path.basename(f), msg, cambiar(f, a, b, base));
const psql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] });
const restaurar = () => psql(fs.readFileSync(path.join(R, M40), 'utf8'));
for (const [romper, codigo, msg] of casosDeLaBase) {
  let r;
  if (soloTextos) r = codigo ? cambiar(codigo[0], codigo[1], codigo[2], base) : base();
  else try { psql(`begin; ${romper} commit;`); r = codigo ? cambiar(codigo[0], codigo[1], codigo[2], base) : base(); } finally { restaurar(); }
  decir(`la base sin la 0240: ${romper.slice(0, 60)}…${codigo ? ' y fusionar.ts sin la condición' : ''}`, msg, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
const fin = soloTextos ? { st: 0 } : base();
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · fusion9b (la base) limpia después: ${fin.st === 0 ? 'sí' : 'NO'}`);
if (bien !== total || !limpio || fin.st !== 0) process.exit(1);
