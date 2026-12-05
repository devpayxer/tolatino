// Prueba al revés de la prueba fila por fila fusion9b, rompiendo la BASE (28-29 nov; 5 dic, decisión BF, revisión del proceso 2, punto 4:
// alreves9bfusion, la suite más larga del carril con 541 s en la corrida 47491467098, se partió en tres por lo que prueba: los guardianes en
// alreves9bfusion, el código en alreves9bfusioncodigo, la base en esta). Lo que se prueba es lo de la cabecera de alreves9bfusion.cjs. Aquí: un
// disparador o una función de vuelta a como estaba antes de la 0240 (o de la 0254/0264), a veces con fusionar.ts sin su condición; fusion9b
// (contra la base, no necesita el servidor) debe salir en rojo con SU comprobación; la base se restaura con las migraciones mismas (idempotentes).
// Al final, los guardianes y fusion9b vuelven a pasar.
// Ningún caso se quitó: 227 (alreves9bfusion) + 57 (alreves9bfusioncodigo) + 35 (esta) = los 319 de antes.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
// 3 dic · «Falló con otra cosa»: la primera línea ✗ de la prueba. Se corta a 200 caracteres SALVO una excepción («✗ excepción: …»): su motivo es lo único que dice por qué (el 3 dic «no queda un teléfono…» salió como «no qu…» y escondió la causa).
const motivoDeOtraCosa = (txt) => { const l = (String(txt).match(/✗ .*/) || [String(txt).slice(-200)])[0]; return /^✗ excepción/.test(l) ? l : l.slice(0, 200); };
const R = ENT.RAIZ;
const M40 = 'packages/db/migrations/0240_fusion_sin_filas_imposibles.sql', M44 = 'packages/db/migrations/0244_fusion_sigue_a_la_persona.sql',
  F = 'apps/web/lib/datos/fusionar.ts', F9 = 'pruebas/e2e/fusion9b.cjs', M54 = 'packages/db/migrations/0254_fusion_en_cadena_y_purga_suelta.sql',
  // 29 nov (0256) · La persona en los demás sitios: la migración.
  M56 = 'packages/db/migrations/0256_la_persona_en_cada_sitio.sql', M64 = 'packages/db/migrations/0264_fusion_una_persona_una_vez.sql';
// fusion9b contra la base, con la base como antes de la 0240 (se restaura corriendo la 0240, idempotente): [lo que se rompe, el código que se cambia (o null), lo que fusion9b debe decir, su sección (ver arriba)]
const SUMA_POR_FILA = "create or replace function follows_comunidad() returns trigger language plpgsql as $f$ begin if tg_op in ('UPDATE', 'DELETE') and old.target_kind = 'user' then perform com_perfil_suma(old.follower_user_id, 'following_n', -1); perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1); end if; if tg_op in ('INSERT', 'UPDATE') and new.target_kind = 'user' then perform com_perfil_suma(new.follower_user_id, 'following_n', 1); perform com_perfil_suma(new.target_id::uuid, 'followers_n', 1); end if; return null; end $f$;";
const AUTOR_POR_FILA = "create or replace function com_autor_cifras() returns trigger language plpgsql as $f$ begin if tg_table_name = 'com_posts' and old.status = 'visible' then perform com_perfil_suma(old.author_user_id, 'posts_n', -1); perform com_perfil_suma(new.author_user_id, 'posts_n', 1); end if; return null; end $f$;";
// 29 nov (0254) · Una función tal como la deja una migración (su «create or replace function» hasta el cierre de su cuerpo), para volver la base a ella.
const FN = (archivo, nombre) => { const t = fs.readFileSync(path.join(R, archivo), 'utf8'); const i = t.indexOf(`create or replace function ${nombre}(`); if (i < 0) throw new Error(`${archivo} no define ${nombre}`); const a = t.indexOf('$$', i), b = t.indexOf('$$', a + 2); return t.slice(i, t.indexOf(';', b) + 1); };
// com_votes_antes como en la 0240 (sin la excepción de la fusión): se arma de la 0240 misma.
const COMVOTOS_0240 = (() => { const t = fs.readFileSync(path.join(R, M40), 'utf8'); const i = t.indexOf('create or replace function com_votes_antes()'); return t.slice(i, t.indexOf('end $$;', i) + 'end $$;'.length); })();
const casosDeLaBase = [
  // 29 nov (revisión de Fable) · dentro de la fusión follows_comunidad vuelve a sumar por fila (y a tocar el perfil de cada seguido): cuadrático y con candado
  [SUMA_POR_FILA, null, '✗ dentro de la fusión no se suma por fila', '4'],
  [SUMA_POR_FILA, null, '✗ dentro de la fusión el perfil de a quien se sigue no se toca', '4'],
  // com_autor_cifras vuelve a sumar por fila dentro de la fusión
  [AUTOR_POR_FILA, null, '✗ dentro de la fusión no se suma por fila', '4'],
  // las cifras de quien sigue, solo al insertar y al borrar: fuera de una fusión, el seguimiento que cambia de persona deja su cifra atrás
  ['drop trigger if exists follows_comunidad on follows; create trigger follows_comunidad after insert or delete on follows for each row execute function follows_comunidad();', null, '✗ fuera de una fusión el seguimiento que cambia de persona sí mueve su cifra', '4'],
  // el autoseguimiento con la base de antes (sin mirar al cambiar la persona) y fusionar sin esa condición: la fila se mueve en silencio (29 nov · con
  // la cadena E → D → H, el seguimiento de E a D se vuelve el de D a sí misma en la primera fusión y choca en la segunda: lo que la prueba ve es que
  // alguien de la persona termina siguiéndose a sí mismo)
  ['drop trigger if exists follows_antes on follows; create trigger follows_antes before insert on follows for each row execute function follows_antes();', [F, "then x.target_id = any ${PERSONA_TXT(\"follower_user_id\")} or com_bloqueados(", "then com_bloqueados("], '✗ después de las dos fusiones nadie de la persona se sigue a sí mismo', '2b'],
  // 29 nov (0244) · «útil» con las marcas de las fusionadas; las fusionadas sin la cadena; el voto que no deja de contar ni dentro de la fusión (la de la 0240)
  ['create or replace function reviews_utiles(rid bigint) returns integer language sql stable as $f$ select count(*)::integer from review_helpful h where h.review_id = rid $f$;', null, '✗ el «útil» de D a la reseña de H deja de contar', '2b'],
  ['create or replace function fusionadas_en(uid uuid) returns table (id uuid, nivel integer) language sql stable as $f$ select u.id, 1 from users u where u.merged_into = uid $f$;', null, '✗ fusionadas_en(H), en cadena', '2b'],
  [COMVOTOS_0240, null, '✗ los votos de D a lo de H dejan de contar en sus cifras', '2b'],
  // 29 nov (0246) · com_votes_antes como en la 0244 (solo deja de contar el voto de la que se va a lo de la que queda); «útil» como en la 0244 (sin la
  // cuenta que quedó ni sus otras fusionadas)
  [(() => { const t = fs.readFileSync(path.join(R, M44), 'utf8'); const i = t.indexOf('create or replace function com_votes_antes()'); return t.slice(i, t.indexOf('end $$;', i) + 'end $$;'.length); })(), null, '✗ los votos de la que queda a lo de la que se va que se quedó en la fusionada dejan de contar'],
  ['create or replace function reviews_utiles(rid bigint) returns integer language sql stable as $f$ select count(*)::integer from review_helpful h where h.review_id = rid and not (h.user_id = any (array(select f.id from reviews r cross join lateral fusionadas_en(r.user_id) f where r.id = rid))) $f$;', null, '✗ el «útil» de la que queda (y de su otra fusionada) a la reseña de la que se va deja de contar'],
  // 29 nov (0254) · com_votes_antes como en la 0246 (entre D y H solo: en cadena, lo de E a lo de H no deja de contar); com_votos_fusion como en la 0244 y
  // com_votos_fusion_vuelta como en la 0246 (solo la cuenta que se va y la que queda); com_votes_antes de la 0254 sin «lo propio» con la persona al votar;
  // sin el disparador que señala las fusionadas sin purgar, o uno que solo señala las fusionadas directas
  [FN('packages/db/migrations/0246_fusion_tercera_revision.sql', 'com_votes_antes'), null, '✗ en cadena, lo de E a lo de H y lo de H a lo de E dejan de contar', '2b'],
  [FN(M44, 'com_votos_fusion'), null, '✗ en cadena, lo de E a lo de H y lo de H a lo de E dejan de contar', '2b'],
  [FN('packages/db/migrations/0246_fusion_tercera_revision.sql', 'com_votos_fusion_vuelta'), null, '✗ en cadena, lo de E a lo de H y lo de H a lo de E dejan de contar', '2b'],
  [FN(M54, 'com_votes_antes').replace("  if cuenta_que_queda(autor) = cuenta_que_queda(new.user_id) then raise exception 'lo propio no se vota'; end if;\n", ''), null, '✗ el voto quitado y vuelto a poner no cuenta: la que queda quita su voto a lo de su fusionada y la base no la deja votarlo otra vez', '2b'],
  ['drop trigger if exists users_purgada_fusionadas on users;', null, '✗ la purga de una cuenta cuya fusionada quedó sin purgar (la app anterior): la base señala sus dos fusionadas', '2b'],
  [FN(M54, 'users_purgada_fusionadas').replace('x.id = any (array(select f.id from fusionadas_en(new.id) f))', 'x.merged_into = new.id'), null, '✗ la purga de una cuenta cuya fusionada quedó sin purgar (la app anterior): la base señala sus dos fusionadas', '2b'],
  // 29 nov (0256) · follows_antes como en la 0240 (sin la persona), com_posts_mejor como en la 0098, com_autor_antes como en la 0240 (la cuenta sola) y
  // pts_revertir_persona que revierte solo en la cuenta de ahora: la base vuelve a dejar seguir a su otra cuenta, marcar su respuesta, llevarse lo que su
  // otra cuenta votó, o los puntos del tercero quedan en la fusionada (M3)
  [FN(M40, 'follows_antes'), null, '✗ la base no deja seguir a su otra cuenta', '4'],
  [FN('packages/db/migrations/0098_hilo_votos_encuestas.sql', 'com_posts_mejor'), null, '✗ la base no deja marcar como mejor respuesta la de su otra cuenta', '4'],
  [FN(M40, 'com_autor_antes'), null, '✗ el autor nuevo no se lleva lo que votó su otra cuenta', '4'],
  ['create or replace function pts_revertir_persona(uid uuid, rk text, rid text, porque text) returns integer language sql as $f$ select pts_revertir(uid, rk, rid, porque) $f$;', null, '✗ los puntos del tercero se revierten en la cuenta que los recibió', '4b'],
  // 30 nov (0264) · Sin el disparador de users (la fusión no deja de contar nada de lo doble); persona_una_vez sin (ii); follows_comunidad como en la 0244 (resta
  // lo terminado al borrarlo: la purga no cuadra); com_perfil_recalcular como en la 0240 (cuenta lo terminado); follows_fin_antes que deja todo; com_votes_antes
  // como en la 0254 (el voto doble no deja de contar); com_votar como en la 0098 (el voto nuevo de la que queda cuenta con el de su fusionada); reviews_utiles
  // como en la 0246 (dos marcas de la persona); com_votos_fusion como en la 0254 (la primera recomendación no se devuelve).
  ['drop trigger if exists users_fusionada_una_vez on users;', null, '✗ (1) el seguimiento entre cuentas de la persona deja de contar', '2b'],
  [FN(M64, 'persona_una_vez').replace('\n         union select follower_user_id, target_kind, target_id from a_la_persona where k > 1', ''), null, '✗ (1) un tercero que seguía a dos cuentas de la persona la sigue una vez', '2b'],
  [FN(M44, 'follows_comunidad'), null, '✗ (1) la purga sigue cuadrando', '2b'],
  [FN(M40, 'com_perfil_recalcular'), null, '✗ (1) las cifras cuentan a la persona una vez', '2b'],
  // (lo que antes era quitar el recálculo de fusionar.ts) persona_una_vez sin recalcular las cifras de la persona: H se queda contando el seguimiento de D.
  [FN(M64, 'persona_una_vez').replace('  for r in select z::uuid as u from unnest(cuentas) z order by 1 loop perform com_perfil_recalcular(r.u); end loop;\n', ''), null, '✗ H: seguidores', '3'],
  ['create or replace function follows_fin_antes() returns trigger language plpgsql as $f$ begin return new; end $f$;', null, '✗ la base: un seguimiento terminado no vuelve', '2b'],
  [FN(M54, 'com_votes_antes'), null, '✗ (2) la misma persona votó dos veces lo de un tercero', '2b'],
  [FN('packages/db/migrations/0098_hilo_votos_encuestas.sql', 'com_votar'), null, '✗ (2) después de fusionar, la que queda vota lo que su fusionada ya votó', '4b'],
  [FN('packages/db/migrations/0246_fusion_tercera_revision.sql', 'reviews_utiles'), null, '✗ (2) el «útil» de D12 y H12 a la reseña de un tercero cuenta uno', '2b'],
  [FN(M54, 'com_votos_fusion'), null, '✗ (4) la primera recomendación que abrió un voto de la misma persona se devuelve', '2b'],
  // (revisión de Fable) M1: pts_restaurar_objetivo como en la 0102 (devuelve todo lo restado al ocultar); M2: com_votar sin el voto callado de la persona, y
  // com_votes_antes sin dejar que un voto vuelva a contar (como antes)
  [FN('packages/db/migrations/0102_puntos_rangos_tabla.sql', 'pts_restaurar_objetivo'), null, '✗ (M1) al volver a verse, lo que dejó de valer mientras no se veía no vuelve', '2b'],
  [FN(M64, 'com_votar').replace('  if ya is not null and ya <> v and not cuenta then\n', '  if false then\n'), null, '✗ (M2) el mismo teléfono: tras juntarlas cuenta el voto de D21', '4b'],
  // (revisión de Fable) R1: la +50 que vuelve al levantarse otra vez solo con 3 votos (como la primera versión de la 0264); R2: al cambiar de signo, el de la
  // otra cuenta deja de contar aunque el suyo no pueda
  [FN(M64, 'pts_restaurar_objetivo').replace('continue when n < 3 and n + q >= 3;', 'continue when n < 3;'), null, '✗ (R1) la +50 ganada limpia vuelve al levantarse aunque le falte un voto que alguien quitó', '2b'],
  [FN(M64, 'com_votar').replace('      toca := not exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv and o.target_kind = k and o.target_id = t and o.device = dv and o.user_id <> u);\n', ''), null, '✗ (R2) al cambiar de signo, si su voto no puede contar', '4b'],
  [FN(M64, 'com_votes_antes').replace('    if not old.counted and new.counted then\n', '    if false then\n'), null, '✗ (M2) el mismo teléfono: tras juntarlas cuenta el voto de D21', '4b'],
];
let bien = 0, total = 0;
// ── fusion9b contra la base ──
// Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs, el guardián alrevesConSuTexto) solo se mira que cada texto a cambiar siga ahí: fusion9b no corre
// contra la base ni se toca la base (si no, esta suite pasa de los 120 s de esa pasada y sus resultados no valen: la precarga anula las escrituras).
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
const SECCIONES = ['0', '1', '2', '2b', '3', '4', '4b', '5']; // las de fusion9b (--solo)
const base = (sec) => { if (soloTextos) return { st: 1, txt: '(solo textos)' }; const r = spawnSync('node', sec ? [F9, '--solo', sec] : [F9], { cwd: R, encoding: 'utf8' }); return { st: r.status, txt: `${r.stdout || ''}\n${r.stderr || ''}` }; };
const cambiar = (f, a, b, fn) => {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) return null;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { return fn(); } finally { fs.writeFileSync(ruta, orig); }
};
const cazo = (r, msg) => r && r.st !== 0 && r.txt.includes(msg);
const decir = (que, msg, r) => { total++; const si = cazo(r, msg); if (si) bien++; console.log(`  ${si ? '✓' : '✗'} fusion9b al revés (${que} → «${msg}»)${si ? '' : !r ? ' → no encontré el texto a cambiar' : r.st === 0 ? ' → fusion9b no falló' : ' → falló con otra cosa: ' + motivoDeOtraCosa(r.txt)}`); };
// Una sección que no es de fusion9b se dice (en el modo de solo textos también: ahí no corre nada contra la base).
const seccionMala = (sec, donde) => { if (sec === undefined || SECCIONES.includes(sec)) return false; total++; console.log(`  ✗ fusion9b al revés (${donde}): la sección «${sec}» no existe (hay ${SECCIONES.join(', ')})`); return true; };
const psql = (q) => (soloTextos ? '' : execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }));
// La base como la dejan las migraciones: la 0240 y, encima, la 0244 (que redefine follows_comunidad y com_votes_antes y suma lo de la persona).
// 29 nov (0254) · Y la 0254 al final (redefine com_votes_antes, com_votos_fusion y com_votos_fusion_vuelta y pone el disparador de las fusionadas sin purgar).
// 29 nov (0256) · Y la 0256 detrás (redefine follows_antes y com_autor_antes, que la 0240 vuelve a dejar como estaban, y com_posts_mejor y pts_revertir_persona).
const restaurar = () => { psql(fs.readFileSync(path.join(R, M40), 'utf8')); psql(fs.readFileSync(path.join(R, M44), 'utf8')); psql(fs.readFileSync(path.join(R, 'packages/db/migrations/0246_fusion_tercera_revision.sql'), 'utf8')); psql(fs.readFileSync(path.join(R, M54), 'utf8')); psql(fs.readFileSync(path.join(R, M56), 'utf8')); psql(fs.readFileSync(path.join(R, M64), 'utf8')); };
// 29 nov · Antes de romper la base, la marca de pruebas/lib/base-rota.cjs con lo que la devuelve (un corte a mitad de un caso —el tope de subir.mjs,
// un kill— no corre el «finally»); al empezar, lo que dejó roto una corrida anterior se devuelve y la base queda como la dejan las migraciones.
// Guardián alrevesDevuelveLaBase.
const BR = require('../lib/base-rota.cjs'), SUITE = 'alreves9bfusionbase', MIGR = [M40, M44, 'packages/db/migrations/0246_fusion_tercera_revision.sql', M54, M56, M64];
if (!soloTextos) { BR.devolver(); restaurar(); }
for (const [romper, codigo, msg, sec] of casosDeLaBase) {
  if (seccionMala(sec, `la base sin la 0240 → «${msg}»`)) continue;
  let r;
  if (soloTextos) r = codigo ? cambiar(codigo[0], codigo[1], codigo[2], () => base(sec)) : base(sec);
  else try { BR.marcar(SUITE, { migraciones: MIGR }); psql(`begin; ${romper} commit;`); r = codigo ? cambiar(codigo[0], codigo[1], codigo[2], () => base(sec)) : base(sec); } finally { restaurar(); BR.quitar(SUITE); }
  decir(`la base sin la 0240: ${romper.slice(0, 60)}…${codigo ? ' y fusionar.ts sin la condición' : ''}`, msg, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
const fin = soloTextos ? { st: 0 } : base();
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · fusion9b (la base) limpia después: ${fin.st === 0 ? 'sí' : 'NO'}`);
if (bien !== total || !limpio || fin.st !== 0) process.exit(1);
