// Prueba al revés de la prueba fila por fila fusion9b, rompiendo el CÓDIGO (28-29 nov; 5 dic, decisión BF, revisión del proceso 2, punto 4:
// alreves9bfusion, la suite más larga del carril con 541 s en la corrida 47491467098, se partió en tres por lo que prueba: los guardianes en
// alreves9bfusion, el código en esta, la base en alreves9bfusionbase). Lo que se prueba es lo de la cabecera de alreves9bfusion.cjs: la fusión mueve
// lo que el mapa dice que mueve, lo que la app no permite se queda en la fusionada, los disparadores no suman por fila dentro de la fusión, los
// bloqueos pasan, la dueña de un negocio o una cuenta con sanción activa no se fusiona, fusionar solo corre dentro de una transacción, y la purga
// deja su marca. Aquí: se inyecta el defecto en el código (fusionar.ts, purgar.ts, la propia prueba…) y fusion9b (contra la base, no necesita el
// servidor) debe salir en rojo con SU comprobación. Esta suite no escribe en la base (lo hace fusion9b, que devuelve antes de empezar lo que una
// corrida cortada dejó roto). Al final, los guardianes y fusion9b vuelven a pasar.
// Ningún caso se quitó: 227 (alreves9bfusion) + 57 (esta) + 35 (alreves9bfusionbase) = los 319 de antes.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
// 3 dic · «Falló con otra cosa»: la primera línea ✗ de la prueba. Se corta a 200 caracteres SALVO una excepción («✗ excepción: …»): su motivo es lo único que dice por qué (el 3 dic «no queda un teléfono…» salió como «no qu…» y escondió la causa).
const motivoDeOtraCosa = (txt) => { const l = (String(txt).match(/✗ .*/) || [String(txt).slice(-200)])[0]; return /^✗ excepción/.test(l) ? l : l.slice(0, 200); };
const R = ENT.RAIZ;
const AP = 'apps/web/lib/apelaciones.ts', X9 = 'apps/web/lib/datos/exportar.ts', RS = 'apps/web/lib/resenas.ts',
  F = 'apps/web/lib/datos/fusionar.ts', P = 'apps/web/lib/datos/purgar.ts', F9 = 'pruebas/e2e/fusion9b.cjs', FV = 'apps/web/lib/fotos-variantes.ts',
  HI = 'apps/web/lib/comunidad-hilo.ts', MO = 'apps/web/lib/moderacion.ts',
  // 29 nov (0256) · La persona en los demás sitios: seguir/bloquear/silenciar, «útil» en la ficha y los puntos.
  VE = 'apps/web/lib/vecinos.ts', PU = 'apps/web/lib/puntos.ts';
// 29 nov (0254) · Los rechazos de «lo de tu otra cuenta» (la línea entera, con sus comillas de los dos tipos).
const VOTA = `    if (!ya.ya && ya.suyo) return no("Eso es de tu otra cuenta, la que To'Latino juntó con esta: lo votan los demás.", "That's from your other account, the one To'Latino merged into this one: others vote on it.");\n`;
const RESE = `    if (r.suya) return no("Esa reseña es de tu otra cuenta, la que To'Latino juntó con esta: no puedes reportarla.", "That review is from your other account, the one To'Latino merged into this one: you cannot report it.");\n`;
const MODE = `    if (t.suyo) return no("Eso es de tu otra cuenta, la que To'Latino juntó con esta: no se reporta.", "That's from your other account, the one To'Latino merged into this one: you can't report it.");\n`;
// fusion9b contra la base: [archivo, texto, reemplazo, lo que fusion9b debe decir al fallar, sección de fusion9b donde sale esa comprobación]
// 29 nov · LA SECCIÓN: el último elemento de cada caso («0», «1», «2», «2b», «3», «4» o «5»: los encabezados «N ·» que imprime fusion9b) es la sección
// donde sale la comprobación cuyo mensaje se espera. fusion9b corre con `--solo <sección>`: esa sección y las anteriores que necesita (comparten
// una transacción y su estado) y se detiene (la 5, que no necesita nada, corre sola). Antes cada caso corría fusion9b ENTERO (~4,7 s); ahora solo hasta
// ahí (~0,7 a ~3,9 s). Para un caso NUEVO: ponle al final la sección donde aparece su mensaje en la salida de `node pruebas/e2e/fusion9b.cjs`.
// Sin sección, el caso corre fusion9b entero (siempre vale, solo es más lento). Una sección equivocada no pasa en silencio: fusion9b se detiene antes
// de la comprobación, el mensaje no sale y el caso cae («falló con otra cosa»). El caso sigue exigiendo que fusion9b falle Y diga su mensaje.
const casosBase = [
  // una tabla del mapa sin su caso en la prueba
  [F9, "  'early_access.user_id': async (x) =>", "  'zz_early_access.user_id': async (x) =>", 'cada fila «mover» del mapa tiene su caso en esta prueba; faltan: early_access.user_id', '0'],
  // el autoseguimiento otra vez: fusionar mueve el seguimiento a la cuenta que queda (la base lo rechaza: la fusión entera falla)
  [F, "then x.target_id = any ${PERSONA_TXT(\"follower_user_id\")} or com_bloqueados(", "then com_bloqueados(", 'nadie se sigue a sí mismo', '2'],
  // una relación sin decidir (la columna del enlace de la lista de acceso)
  [F, '  "early_access.user_id": { columnas: { source_code: NADIE } },\n', '', 'sin decidir: early_access.user_id → source_code', '0'],
  // la reseña del propio negocio se mueve
  [F, 'business_id: { queda: SU_NEGOCIO("business_id"), regla: "la reseña del dueño (o de su equipo) a su propio negocio: conflicto de interés (motivo «coi» de Reportar una reseña)" },', 'business_id: NEGOCIO_PASA,', '✗ reviews.user_id: se queda en la fusionada: reseña del negocio de la cuenta que queda', '2'],
  // fusionar fuera de una transacción no lo mira
  [F, '  if (!xa || xa !== xb) throw new Error("fusionar: va dentro de una transacción (tx); fuera de una, cada paso se confirmaría solo y la fusión podría quedar a medias. No se movió nada.");\n', '', '✗ fusionar sin transacción lanza un error claro antes de nada', '5'],
  // 29 nov · sin recalcular las cifras de la Comunidad al final (dentro de la fusión no se suman por fila); sin copiar los bloqueos; fusionando a la dueña
  [F, "[o.desde, o.hacia])).rowCount ?? 0;", "[o.hacia, o.hacia])).rowCount ?? 0;", '✗ fusionar copia 2 bloqueos de D a H', '2'],
  [F, "  if (neg) return { ok: false, msg: `La cuenta que se va es dueña o del equipo de «${neg}»: transfiere el negocio (o quítale el acceso en Equipo) antes de fusionar.` };\n", '', '✗ la dueña de un negocio no se fusiona', '2'],
  // 29 nov (0244) · los seguidores no pasan; pasa uno con un bloqueo con la que queda (la base lo rechaza: la fusión entera falla) o una fusionada;
  // los votos de la que se va siguen contando; la reseña de conflicto de interés sin su reporte; una cuenta que se está borrando se fusiona
  [F, "where x.target_kind = 'user' and x.target_id = $1::text and x.follower_user_id <> $2::uuid", "where false and x.target_kind = 'user' and x.target_id = $1::text and x.follower_user_id <> $2::uuid", '✗ X seguía a la cuenta que se va: ahora sigue a la que queda', '2b'],
  [F, '\n        and not com_bloqueados(x.follower_user_id, $2::uuid)', '', 'hay un bloqueo entre las dos personas', '2'],
  [F, "\n        and not exists (select 1 from users m where m.id = x.follower_user_id and m.status = 'merged')", '', '✗ quien no pasa sigue a la fusionada, tal cual', '2b'],
  [F, 'select n, p from com_votos_fusion($1::uuid, $2::uuid)', 'select 0 as n, 0 as p where $1::uuid is not null and $2::uuid is not null', '✗ los votos de D a lo de H dejan de contar en sus cifras', '2b'],
  [F, "x.city_id, $1::uuid, 'coi',", "x.city_id, $1::uuid, 'otro',", '✗ la reseña de conflicto de interés que se quedó abre un reporte «coi»', '2b'],
  [F, '    if (x.status === "deleted_pending") return { ok: false, msg: `La cuenta que ${cual} se está borrando (30 días de gracia, por el equipo): restáurala en Usuarios 360° antes de fusionar, o deja que se borre.` };\n', '', '✗ la cuenta que se va se está borrando (equipo)', '2'],
  [F, "    if (x.borrar) return { ok: false, msg: `La cuenta que ${cual} tiene pedido su borrado (sus 30 días): la persona lo cancela entrando con esa cuenta antes de fusionar, o deja que se borre.` };\n", '', '✗ la cuenta que queda pidió su borrado', '2'],
  // el archivo sin las fusionadas o con sus partes vacías; la sanción a la fusionada se aplica (muda)
  [X9, 'of [cuenta, ...fusionadas].entries()', 'of [cuenta].entries()', '✗ el archivo de la que queda trae lo de sus fusionadas', '2b'],
  [X9, '      if (q.siHay && !s.filas && !s.fuera) { p1 = null; actual = []; continue; }\n', '', '✗ de las fusionadas solo salen las partes que traen algo', '2b'],
  [AP, '  if (u?.status === "merged") {', '  if (u?.status === "fusionada") {', '✗ aplicarSancion a la fusionada falla claro', '2b'],
  // seguridad: la cuenta sancionada se fusiona (la que se va; la que queda con una sanción de la Comunidad que el estado de la cuenta no dice)
  [F, '  if (d.sancion) return { ok: false, msg: "La cuenta que se va tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };\n', '', '✗ la cuenta que se va silenciada no se fusiona y nada se movió', '2'],
  [F, "                           and x.kind in ('mute7', 'nopub', 'susp14', 'ban'))) as sancion", "                           and false)) as sancion", '✗ la cuenta que queda con una sanción viva de la Comunidad no se fusiona', '2'],
  // sin recalcular user_stats_cache
  [F, "  await c.query(`select user_stats_refresh($1::uuid), user_stats_refresh($2::uuid)`, [o.desde, o.hacia]);\n", '', '✗ user_stats_cache de D y H ya es lo que calcula user_stats_refresh', '3'],
  // 29 nov (0246) · el reporte «coi» sin la marca de To'Latino; el archivo con él; el cupo que lo cuenta; lo que H le dio a lo de D sigue contando
  // (votos, «útil»); la purga que saca fotos antes de su transacción; la foto que no sale queda hecha en silencio
  [F, "'Fusión de cuentas: reseña de la cuenta fusionada a un negocio de la cuenta que quedó (la misma persona).', true", "'Fusión de cuentas: reseña de la cuenta fusionada a un negocio de la cuenta que quedó (la misma persona).', false", "✗ el reporte «coi» que abrió la fusión es de To'Latino"],
  [X9, 'export const NO_ES_SUYA: Record<string, string> = { content_reports: " and not by_system", notifications: " and aviso_vive(member_id, tpl)" };', 'export const NO_ES_SUYA: Record<string, string> = {};', '✗ el archivo de quien aplicó la fusión no trae el reporte «coi»'],
  ['apps/web/lib/reportar-contenido.ts', " and created_at > now() - interval '24 hours' and not by_system`", " and created_at > now() - interval '24 hours'`", "✗ el reporte «coi» de To'Latino no cuenta en el cupo"],
  [F, 'select n, p from com_votos_fusion_vuelta($1::uuid, $2::uuid)', 'select 0 as n, 0 as p where $1::uuid is not null and $2::uuid is not null', '✗ los votos de la que queda a lo de la que se va que se quedó en la fusionada dejan de contar'],
  [F, '  const utilesVuelta = (await c.query(UTIL, [P.todo, P.va])).rowCount ?? 0;', '  const utilesVuelta = 0;', '✗ el «útil» de la que queda (y de su otra fusionada) a la reseña de la que se va deja de contar', '2b'],
  [P, '  const vuelta = async () => {\n  const r = await tx(async (c)', '  const vuelta = async () => {\n  await fotosFuera(await fotosDe(db(), cuenta, null));\n  const r = await tx(async (c)', '✗ la purga con una restauración a mitad no pierde fotos'],
  [P, 'update media_deletions set attempts = least(attempts + 1, 30000), last_error = $2::text, next_at', 'update media_deletions set done_at = now(), last_error = $2::text, next_at', '✗ la foto que el almacén no dejó borrar queda anotada con su error para reintentar'],
  // 29 nov (0248) · el ancho de la maestra sin guardar antes de borrarla (el reintento deja la variante de ese ancho); con un almacén que no contesta al
  // leerla, el ancho nulo y la maestra fuera; sin ningún Admin, la alerta marcada; un aviso que no quedó, marcado; unaVez por vuelta (repite a quien ya lo
  // tiene); un aviso por foto; el texto del almacén en el aviso; la que no se cierra; Privacidad solo con la última corrida o sin contarlas aparte
  [P, '      if (f.w != null && anotarAncho) await anotarAncho(f.w);\n', '', '✗ el reintento con el ancho nulo saca también la variante del ancho de la maestra', '2b'],
  [FV, '  const b = await leerSiHay(clave);\n', '  const b = await leerObjeto(clave).catch(() => null);\n', '✗ un almacén que no contesta al leer la maestra no borra nada en ese intento', '2b'],
  [P, '      if (!equipo.length) throw new Error(`${tpl}: no hay ningún Admin activo a quien avisar; la alerta queda sin aviso y se reintenta en la vuelta siguiente`);\n', '', '✗ sin ningún Admin activo, la alerta no se marca como avisada', '2b'],
  [P, '    if (malos) throw new Error(`${tpl}: ${malos} de ${equipo.length} avisos al equipo no quedaron (se reintenta en la vuelta siguiente)`);\n', '', '✗ un Admin cuyo aviso no quedó: la alerta no se marca', '2b'],
  [P, '`purga_fotos:${x.id}`);', '`purga_fotos:${x.id}:${Date.now()}`);', '✗ un Admin cuyo aviso no quedó: la alerta no se marca', '2b'],
  [P, 'group by a.id, p.user_id order by a.id limit $1::int', 'group by a.id, p.user_id, d.id order by a.id limit $1::int', '✗ las dos fotos que no salen van en UNA alerta de su purga', '2b'],
  [P, 'error: codigoDeError(x.error) }', 'error: x.error ?? "—" }', '✗ las dos fotos que no salen van en UNA alerta de su purga', '2b'],
  [P, 'update media_deletion_alerts a set closed_at = now(), close_notified_at', 'update media_deletion_alerts a set closed_at = null, close_notified_at', '✗ la alerta sigue abierta mientras quede una foto y se cierra sola cuando sale la última', '2b'],
  [P, '        where q.user_id = $1::uuid`, [cuenta]).then((x) => x.rows[0]!),', '        where q.id = (select z.id from purge_runs z where z.user_id = $1::uuid order by z.finished_at desc limit 1)`, [cuenta]).then((x) => x.rows[0]!),', '✗ Privacidad cuenta las fotos de TODAS las corridas de la cuenta', '2b'],
  [P, '(count(d.id) filter (where d.alert_id is not null))::int as "fotosAlerta"', '0 as "fotosAlerta"', '✗ Privacidad cuenta aparte las fotos de la alerta', '2b'],
  // 29 nov (0254) · el «útil» de la cadena solo entre las dos cuentas; el «coi» a nombre de otra cuenta (no la fusionada); el barrido sin las fusionadas que
  // quedaron, o purgando solo una de la cadena; la app que vuelve a dejar votar o reportar lo de su otra cuenta
  [F, '  const utiles = (await c.query(UTIL, [P.todo, ladoQueda])).rowCount ?? 0;', '  const utiles = (await c.query(UTIL, [[o.desde], [o.hacia]])).rowCount ?? 0;', '✗ en cadena, el «útil» se recalcula en las reseñas de toda la cadena', '2b'],
  [F, "x.city_id, $1::uuid, 'coi',", "x.city_id, $2::uuid, 'coi',", '✗ la reseña de conflicto de interés que se quedó abre un reporte «coi» a nombre de la cuenta fusionada', '2b'],
  [P, '  await B.uno("fusionadas", () => purgarFusionadasSueltas());\n', '', '✗ el barrido termina la purga de las fusionadas que quedaron', '2b'],
  // (solo las fusionadas directas de la raíz: la de la cadena, E6, se queda sin purgar aunque esté señalada)
  [P, "f)) and x.purged_at is null\n          and not exists (select 1 from purge_runs p where p.user_id = x.id and p.ok)\n        order by x.id for update`, [raiz])", "f where f.nivel = 1)) and x.purged_at is null\n          and not exists (select 1 from purge_runs p where p.user_id = x.id and p.ok)\n        order by x.id for update`, [raiz])", '✗ el barrido termina la purga de las fusionadas que quedaron', '2b'],
  [HI, VOTA, '', '✗ el voto quitado y vuelto a poner no cuenta: la que queda quita su voto a lo de su fusionada y no puede volver a ponerlo', '4b'],
  [RS, RESE, '', '✗ el reporte a la propia fusionada se rechaza', '4b'],
  [MO, MODE, '', '✗ el reporte a la propia fusionada se rechaza', '4b'],
  // 29 nov (0256) · CON_LA_OTRA con la cuenta que queda sola (sin sus fusionadas de antes: lo de G8 pasa a H8 y la base rechaza la fusión, o la deja
  // siguiendo a su otra cuenta) o sin lo de la que se va con las suyas (lo de D8 con E8 pasa a H8); la app que vuelve a dejar seguir, bloquear, silenciar,
  // marcar «Me sirvió» o «útil» lo de su otra cuenta; los puntos del tercero revertidos en el autor de ahora (M3)
  [F, 'const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || sus_cuentas(x.${col}))`;', 'const PERSONA_TXT = (col: string) => `((select array[$2::text]) || sus_cuentas(x.${col}))`;', '✗ en cadena (0256), lo que alguien de la persona de la que queda', '2b'],
  [F, 'const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || sus_cuentas(x.${col}))`;', 'const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || array[x.${col}::text])`;', '✗ en cadena (0256), lo de la que se va con su fusionada de antes', '2b'],
  [VE, "    if (await suOtraCuenta(c, userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se sigue.\", \"That's your other account, the one To'Latino merged into this one: you can't follow it.\");\n", '', '✗ la que queda no sigue, no bloquea ni silencia a su fusionada', '4b'],
  [VE, "  if (await suOtraCuenta(db(), userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se bloquea.\", \"That's your other account, the one To'Latino merged into this one: you can't block it.\");\n", '', '✗ la que queda no sigue, no bloquea ni silencia a su fusionada', '4b'],
  [VE, "  if (await suOtraCuenta(db(), userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se silencia.\", \"That's your other account, the one To'Latino merged into this one: you can't mute it.\");\n", '', '✗ la que queda no sigue, no bloquea ni silencia a su fusionada', '4b'],
  [HI, "    if ((await c.query<{ s: boolean | null }>(`select cuenta_que_queda($1::uuid) = cuenta_que_queda($2::uuid) as s`, [cm.autor, userId])).rows[0]?.s)\n      return no(\"Esa respuesta es de tu otra cuenta, la que To'Latino juntó con esta: marca la de un vecino.\", \"That answer is from your other account, the one To'Latino merged into this one: mark a neighbor's answer.\");\n", '', '✗ no marca como mejor respuesta la de su fusionada', '4b'],
  [RS, "    if (r.suya && !r.ya) return { ok: false as const, msg: { es: \"Esa reseña es de tu otra cuenta, la que To'Latino juntó con esta: la marcan los demás.\", en: \"That review is from your other account, the one To'Latino merged into this one: others mark it.\" } };\n", '', '✗ no marca «útil» una reseña de su fusionada', '4b'],
  [PU, 'select pts_revertir_persona($1::uuid, $2, $3, $4) as n', 'select pts_revertir($1::uuid, $2, $3, $4) as n', '✗ los puntos del tercero se revierten en la cuenta que los recibió', '4b'],
  // (revisión de la 0256) la copia de los bloqueos vuelve a pasar a la que queda los de su persona: los que hizo la que se va (H11 → E11, H11 → G11) o los
  // que le hizo una fusionada de la que queda (G11 → H11)
  [F, '\n         and cuenta_que_queda(b.target_user_id) not in ($1::uuid, $2::uuid)\n       union', '\n       union', '✗ en cadena (0256), la copia de los bloqueos no deja a la que queda bloqueando ni silenciando a su persona', '2b'],
  [F, '\n         and cuenta_que_queda(b.user_id) not in ($1::uuid, $2::uuid)\n     on conflict do nothing', '\n     on conflict do nothing', '✗ en cadena (0256), la copia de los bloqueos no deja a la que queda bloqueando ni silenciando a su persona', '2b'],
  // 30 nov (0264) · primeraRecomendacion que no vuelve a dar la que la fusión devolvió (como antes: cualquier asiento la cierra para siempre).
  [PU, 'if (ya.dada && !ya.rev) return 0;', 'if (ya.dada) return 0;', '✗ (4) la primera recomendación devuelta por la fusión vuelve a darse', '4b'],
  // (revisión de Fable, R3) la +50 de vuelta con una cadena nueva en la cuenta de ahora (sin encadenarla al reverso de la persona): la base no deja dos sin reverso
  [PU, '  if (!ya.rev) return sumar(c, autor, "primera_rec", ref, obj, "rec");', '  if (!ya.rev || true) return sumar(c, autor, "primera_rec", ref, obj, "rec");', '✗ (M3) la primera recomendación devuelta en la fusionada vuelve a darse', '4b'],
  // (revisión de Fable, M3) la cadena de la primera recomendación solo en la cuenta de ahora (el autor), no en toda la persona
  [PU, "where e.user_id = any (sus_cuentas(cuenta_que_queda($3::uuid))::uuid[]) and e.ref_kind = $1", "where e.user_id = $3::uuid and e.ref_kind = $1", '✗ (M3) la primera recomendación devuelta en la fusionada vuelve a darse, y en la cuenta de ahora de quien recomendó (R3)', '4b'],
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
for (const [f, a, b, msg, sec] of casosBase) { if (seccionMala(sec, `${path.basename(f)} → «${msg}»`)) continue; decir(path.basename(f), msg, cambiar(f, a, b, () => base(sec))); }
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
const fin = soloTextos ? { st: 0 } : base();
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · fusion9b (la base) limpia después: ${fin.st === 0 ? 'sí' : 'NO'}`);
if (bien !== total || !limpio || fin.st !== 0) process.exit(1);
