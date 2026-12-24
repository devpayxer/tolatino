// Prueba al revés de copiaRevisionBajoCandado (30 nov · LAUNCH 9b «Revisión de fotos: publicar y volver a ocultar a la vez puede perder la foto» y
// «Barrido de huérfanas: lo que queda «sin explicar» con su fila viva»; 0259): la copia de revisión (privado/rev/<uuid>.jpg) se escribe y se saca SOLO
// bajo su candado, mirando otra vez la base; lo público de una foto oculta sale solo bajo el candado de sus filas y si siguen ocultas; el barrido de
// huérfanas saca la copia de revisión solo por sacarCopiaRevision; la base de la 0259; Sistema › Salud; y sus pruebas (revcopia9b, huerf9b).
// 30 nov (tercera revisión de Fable, de efc63cf) · (1) lo decidido por contenido con la precedencia de memoriaDe (bloqueo); (2) «rechazada» con su texto por
// E2 en los dos que devuelven; (3) el estado de una foto por parámetro (set status = $n), con alias o en un case, fuera de VISIBLE_EN. Cuarta revisión
// (de 86d197b): la capa 3 por el estado de la fila reportada; solo «propia» saca la copia; «en_revision»; la columna entre comillas y el «on conflict».
// Cada caso mete el defecto (el de antes del arreglo, o uno de la misma clase) y el guardián tiene que fallar con SU mensaje; después se restaura y
// los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, G = 'copiaRevisionBajoCandado';
const C = 'apps/web/lib/fotos-revision-copia.ts', F = 'apps/web/lib/fotos-revision.ts', A = 'apps/web/lib/almacen-huerfanas.ts', FP = 'apps/web/lib/fotos-privadas.ts',
  SQL = 'packages/db/migrations/0259_copia_revision_que_sobra.sql', SS = 'apps/web/app/admin/SistemaSalud.tsx', AN = 'apps/web/app/admin/acciones-negocios.ts',
  AP = 'apps/web/lib/apelaciones.ts', NOV = 'apps/web/lib/novedades.ts', EVT = 'apps/web/lib/evt.ts', AC = 'apps/web/app/admin/acciones-confianza.ts', MOD = 'apps/web/lib/moderacion.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (1) sacarCopiaRevision: el candado sin esperar, antes de mirar; la que una fila nombra no sale; sin maestra entera, tampoco.
  [C, "    if (!(await c.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok`, [CANDADO(uuid)])).rows[0]?.ok) return \"ocupada\";\n", '',
    'sacarCopiaRevision toma el candado de la copia SIN esperar'],
  [C, '`select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok`', '`select pg_advisory_xact_lock(hashtextextended($1, 0)) is not null as ok`', 'sacarCopiaRevision toma el candado de la copia SIN esperar'],
  [C, '    if (vivas.some((r) => r.rev_llave === llave)) return "en_uso";\n', '', 'sacarCopiaRevision no saca la copia que una fila viva nombra'],
  [C, '        if (!m || !m.bytes || m.bytes !== copia.bytes || !m.etag || m.etag !== copia.etag) return "sin_maestra";\n', '', 'sacarCopiaRevision saca la copia solo con la foto publicada y su maestra entera'],
  [C, ' || !m.etag || m.etag !== copia.etag) return "sin_maestra";', ') return "sin_maestra";', 'sacarCopiaRevision saca la copia solo con la foto publicada y su maestra entera'],
  [C, '    if (vivas.length || !o.sinFilaViva) {', '    if (!o.sinFilaViva) {', 'sacarCopiaRevision saca la copia solo con la foto publicada y su maestra entera'],
  // sirveLoPublico y prepararVuelta (revisión de Fable de 8f52880, importante 1).
  [C, '=> r.status === "visible" || (r.status === "review" && r.rev_llave == null);', '=> r.rev_llave == null;', 'sirveLoPublico: solo la fila visible y la que espera la moderación de la Comunidad'],
  [C, '  if (filas.some((r) => !r.purgada && oculta(r))) return "oculta";\n', '', 'prepararVuelta (solo desde devolverQuitada'],
  // (revisión de Fable de 377d59e, 1) Lo último que se decidió de la foto: antes de devolverla y antes de guardar una copia que nadie ve.
  [C, '  const b1 = await bloqueo(c, uuid, filas);\n  if (b1) return porBloqueo(b1);\n', '', 'prepararVuelta (solo desde devolverQuitada'],
  [C, '  const b2 = await bloqueo(c, uuid, filas, createHash("sha256").update(datos).digest("hex"));\n  if (b2) return porBloqueo(b2);\n', '', 'prepararVuelta (solo desde devolverQuitada'],
  [C, '        if (!definitivo(await bloqueo(c, uuid, filas))) return "sin_publicar";', '        return "sin_publicar";', 'sacarCopiaRevision saca la copia solo con la foto publicada y su maestra entera'],
  [C, "$1::uuid[] || array(select d.media_id from media_deletions d where d.url = $3 and d.media_id is not null)", "$1::uuid[]", 'bloqueo: lo último a secas de la foto misma'],
  // (tercera revisión de Fable, de efc63cf, 1) El defecto de antes: el último veredicto de cualquier foto con ese contenido, sin mirar la capa (una persona aprobó A,
  // la capa 1 rechaza la copia de otra cuenta y A ya no vuelve); una persona que no manda sobre los modelos; la capa 3 que ya se decidió, o que no cuenta.
  [C, "(select decision from v where capa = 'persona' order by id desc limit 1) as persona,", "(select decision from v order by id desc limit 1) as persona,", 'bloqueo: lo último a secas de la foto misma'],
  [C, '  if (r.persona !== null) { if (rechazada(r.persona)) return "persona"; }', '  if (r.persona !== null && rechazada(r.persona)) return "persona";', 'bloqueo: lo último a secas de la foto misma'],
  [C, '  else if (r.modelo) return "modelo";', '  if (r.modelo) return "modelo";', 'bloqueo: lo último a secas de la foto misma'],
  [C, '  return r.c3 ? "c3" : null;', '  return null;', 'bloqueo: lo último a secas de la foto misma'],
  // (cuarta revisión de Fable, de 86d197b) La capa 3 por la falta de un veredicto después (el defecto: la apelación de la copia lo anota en la copia), o sin
  // mirar nada; lo decidido de OTRA foto como definitivo para sacar la copia (el defecto de 86d197b), o cualquiera; la capa 3 dicha «rechazada».
  [C, "\n                       and (select m.status = 'review' and m.rev_capa = 'c3' and m.rev_llave is not null and m.purged_at is null from media m where m.id = v.media_id)) as c3`",
    "\n                       and not exists (select 1 from photo_reviews p where p.media_id = v.media_id and p.id > v.id and p.decision in ('publicar', 'rechazar', 'ocultar'))) as c3`", 'bloqueo: lo último a secas de la foto misma'],
  [C, "\n                       and (select m.status = 'review' and m.rev_capa = 'c3' and m.rev_llave is not null and m.purged_at is null from media m where m.id = v.media_id)) as c3`", ") as c3`", 'bloqueo: lo último a secas de la foto misma'],
  [C, "exists (select 1 from v where capa in ('c1', 'c2') and decision = 'rechazar') as modelo,", "exists (select 1 from v where capa in ('c1', 'c2') and decision = 'rechazar' limit 50) as modelo,", 'bloqueo: lo último a secas de la foto misma'],
  [C, 'const definitivo = (b: Bloqueo | null) => b === "propia";', 'const definitivo = (b: Bloqueo | null) => b !== null && b !== "c3";', 'bloqueo: lo último a secas de la foto misma'],
  [C, 'const definitivo = (b: Bloqueo | null) => b === "propia";', 'const definitivo = (b: Bloqueo | null) => b !== null;', 'bloqueo: lo último a secas de la foto misma'],
  [C, '(b === "c3" ? "en_revision" : "rechazada");', '(b === "c3" ? "rechazada" : "rechazada");', 'bloqueo: lo último a secas de la foto misma'],
  // (2) Lo bloqueado por lo decidido no es «oculta» (manda a un caso que no existe); su porqué por E2, sin tabla { es, en }.
  [C, '  if (b1) return porBloqueo(b1);', '  if (b1) return "oculta";', 'prepararVuelta (solo desde devolverQuitada'],
  [C, '  : v === "rechazada" ? E2("Ese contenido fue rechazado u ocultado: pídele al negocio otra foto.", "That content was rejected or hidden: ask the business for another photo.")',
    '  : v === "rechazada" ? "Ese contenido fue rechazado u ocultado: pídele al negocio otra foto."', 'textoVuelta «rechazada»'],
  [C, '  : v === "en_revision" ? E2("Esa foto está en revisión: inténtalo cuando se decida.", "That photo is under review: try again once it is decided.")\n', '', 'textoVuelta «en_revision»'],
  [C, 'export type Vuelta = "lista" | "repuesta" | "oculta" | "rechazada" | "en_revision" | "sin_maestra";', 'export type Vuelta = "lista" | "repuesta" | "oculta" | "rechazada" | "en_revision" | "sin_maestra";\nexport const TEXTO_VUELTA = { rechazada: { es: "Ese contenido fue rechazado.", en: "That content was rejected." } };',
    'el porqué de no devolver la foto va por textoVuelta'],
  // (2) devolverQuitada: la fila con su predicado completo antes de prepararVuelta; lo que dice prepararVuelta, usado.
  [C, "where id = $1::uuid and status = 'removed' and removed_reason = 'admin' and purged_at is null", "where id = $1::uuid and status = 'removed' and purged_at is null", 'devolverQuitada toma primero la fila con su predicado completo'],
  [C, "        and ($2::text is null or (owner_kind = 'business' and owner_id = $2::text)) for update`", "        for update`", 'devolverQuitada toma primero la fila con su predicado completo'],
  [C, '  if (v === "oculta" || v === "rechazada" || v === "en_revision" || v === "sin_maestra") return v;\n', '','devolverQuitada toma primero la fila con su predicado completo'],
  [C, '  const uuid = u[1]!;\n  await candadoCopia(c, uuid);\n', '  const uuid = u[1]!;\n', 'prepararVuelta (solo desde devolverQuitada'],
  [C, '  if (!k || !k.bytes) return "sin_maestra";\n', '', 'prepararVuelta (solo desde devolverQuitada'],
  [C, "export async function candadoCopia(c: Q, uuid: string): Promise<void> {\n  await c.query(`select pg_advisory_xact_lock(", "export async function candadoCopia(c: Q, uuid: string): Promise<void> {\n  await c.query(`select pg_advisory_lock(",
    'candadoCopia toma el candado de la copia de transacción'],
  // (2) La capa 3: el candado de la copia primero; sus filas sin esperar; la copia dentro de su transacción (antes del arreglo, fuera y sin candado).
  [F, '    await candadoCopia(c, uuid);\n', '', 'la capa 3 toma el candado de la copia (candadoCopia) lo PRIMERO'],
  [F, "and status = 'visible' and purged_at is null for update skip locked`, [uuid, f.url]", "and status = 'visible' and purged_at is null for update`, [uuid, f.url]", 'la capa 3 toma las filas de ese archivo sin esperar ninguna'],
  [F, '    if (ids.length < todas || !ids.includes(f.id)) return false;\n', '    if (!ids.includes(f.id)) return false;\n', 'la capa 3 toma las filas de ese archivo sin esperar ninguna'],
  [F, '  const datos = await leerObjeto(`n/${uuid}.jpg`);\n', '  const datos = await leerObjeto(`n/${uuid}.jpg`);\n  await guardarObjeto(llave, datos, "image/jpeg");\n',
    'la capa 3 escribe la copia de revisión DENTRO de su transacción'],
  // despuesDePublicar / despuesDePersona: el borrado tardío sin candado (el defecto de antes del arreglo).
  [F, '  await sacarCopiaRevision(u[1]!).catch(() => undefined);\n  if (f.uploaded_by) await avisarFoto(f.uploaded_by, f.rev_capa', '  await borrarObjeto(f.rev_llave).catch(() => undefined);\n  if (f.uploaded_by) await avisarFoto(f.uploaded_by, f.rev_capa',
    'despuesDePublicar saca la copia de revisión por sacarCopiaRevision'],
  [F, '  await sacarCopiaRevision(u[1]!).catch(() => undefined);\n  if (f.uploaded_by) await avisarFoto(f.uploaded_by, f.rev_capa', '  await sacarCopiaRevision(u[1]!, { sinFilaViva: true }).catch(() => undefined);\n  if (f.uploaded_by) await avisarFoto(f.uploaded_by, f.rev_capa',
    '`sinFilaViva` es solo del barrido de huérfanas'],
  [F, '/* La maestra y todas sus variantes salen de n/ (DELETE es idempotente', 'async function copiarRevision(id: string, b: Buffer) { await guardarObjeto(llaveRevision(id), b, "image/jpeg"); }\n/* La maestra y todas sus variantes salen de n/ (DELETE es idempotente',
    '«copiarRevision» nombra la copia de revisión'],
  [F, '  try { await guardarVariantes(u[1]!, await leerObjeto(`n/${u[1]}.jpg`), f.w ?? null, [f.id, ...(f.id !== u[1] ? [u[1]!] : [])]); } catch { /* el barrido de variantes */ }\n  await sacarCopiaRevision(u[1]!).catch(() => undefined);',
    '  try { await guardarVariantes(u[1]!, await leerObjeto(`n/${u[1]}.jpg`), f.w ?? null, [f.id, ...(f.id !== u[1] ? [u[1]!] : [])]); } catch { /* el barrido de variantes */ }\n  await borrarObjeto(llaveRevision(u[1]!)).catch(() => undefined);',
    'despuesDePersona saca la copia de revisión por sacarCopiaRevision'],
  // quitarDeLoPublico: sin mirar (el de antes), esperando filas, sin su copia entera.
  [F, '    if (a.length + b.length < todas) return "cambio";\n', '', 'quitarDeLoPublico toma las filas de ese archivo sin esperar ninguna'],
  [F, '    if (!ocultas.length || vivas.some(sirveLoPublico)) return "cambio";\n', '', 'quitarDeLoPublico saca lo público cuando ninguna fila viva lo necesita'],
  [F, '    if (!ocultas.length || vivas.some(sirveLoPublico)) return "cambio";', '    if (!ocultas.length || vivas.some((r) => r.rev_llave == null)) return "cambio";', 'quitarDeLoPublico saca lo público cuando ninguna fila viva lo necesita'],
  [F, 'from media where id = $1::uuid for update skip locked`, [u[1]])', 'from media where id = $1::uuid for update`, [u[1]])', 'quitarDeLoPublico toma las filas de ese archivo sin esperar ninguna'],
  [F, '      if (!t || (m !== null && t !== m)) return "sin_copia";\n', '', 'quitarDeLoPublico saca lo público solo si su copia privada está entera'],
  // (3) Nadie más borra o escribe una copia de revisión, ni nombra su candado.
  [FP, '  if (publica) {\n    await borrarObjeto(publica);', '  if (publica) {\n    await borrarObjeto(`privado/rev/${f.id}.jpg`);\n    await borrarObjeto(publica);', 'borra una copia de revisión (privado/rev/) fuera de sacarCopiaRevision'],
  [FP, '  if (publica) {\n    await borrarObjeto(publica);', '  if (publica) {\n    await guardarObjeto(`privado/rev/${f.id}.jpg`, Buffer.alloc(0), "image/jpeg");\n    await borrarObjeto(publica);', 'escribe una copia de revisión (privado/rev/) fuera de la revisión'],
  // La llave en una variable (la forma que el renglón directo no ve): la lista por archivo (COPIA_EN) la caza.
  [FP, '  if (publica) {\n    await borrarObjeto(publica);', '  if (publica) {\n    const k = `privado/rev/${f.id}.jpg`; await borrarObjeto(k);\n    await borrarObjeto(publica);', 'no está en COPIA_EN'],
  [FP, '  if (publica) {\n    await borrarObjeto(publica);', '  if (publica) {\n    const k = `privado/rev/${f.id}.jpg`; await guardarObjeto(k, Buffer.alloc(0), "image/jpeg");\n    await borrarObjeto(publica);', 'no está en COPIA_EN'],
  [FP, '  if (publica) {\n    await borrarObjeto(publica);', '  if (publica) {\n    await (await import("./datos/purgar")).fotosFuera([{ url: vieja, w: f.w, var_widths: f.var_widths, rev_llave: null }]);\n    await borrarObjeto(publica);', 'fotosFuera (borra la maestra, sus variantes y su copia de revisión) solo desde la purga'],
  [FP, '    if (ahora && (ahora.status !== f.status || ahora.url !== f.url)) { await c.query("rollback"); return null; }\n', '', 'moverAPrivada vuelve a leer su fila bajo candado'],
  // Una quitada que vuelve a visible sin prepararVuelta; una copia sin «for share».
  [AN, '      if (v === "no_esta") return E2("Esa foto no se puede restaurar.", "That photo can’t be restored.");\n', '', 'devuelve una foto quitada sin usar lo que dice devolverQuitada'],
  [AN, '      if (v === "oculta" || v === "rechazada" || v === "en_revision" || v === "sin_maestra") {', '      if (v === "oculta" || v === "rechazada" || v === "sin_maestra") {', 'devuelve una foto quitada sin usar lo que dice devolverQuitada'],
  [AN, 'E2 = (a: string, b: string) => dosIdiomas(!(lang === "en"), a, b);', 'E2 = (a: string, b: string) => (lang === "en" ? b : a);', 'devuelve una foto quitada sin usar lo que dice devolverQuitada'],
  [AP, '        if (v === "oculta" || v === "rechazada" || v === "en_revision" || v === "sin_maestra") return { err: C.textoVuelta(v, E2) };\n', '', 'devuelve una foto quitada sin usar lo que dice devolverQuitada'],
  [AP, '        if (v === "oculta" || v === "rechazada" || v === "en_revision" || v === "sin_maestra") return', '        if (v === "oculta" || v === "rechazada" || v === "sin_maestra") return', 'devuelve una foto quitada sin usar lo que dice devolverQuitada'],
  // (3b) Quién pone status = 'visible' en media: la lista cerrada; la moderación de la Comunidad, solo sin rev_llave.
  [AC, "and status = 'review' and rev_llave is null`, [uuidONulo(q.subject_id)]);", "and status = 'review'`, [uuidONulo(q.subject_id)]);", 'la moderación de la Comunidad publica solo la que la espera'],
  [MOD, "    if (f.veredicto || !R.img.on) { await db().query(`update media set status = 'visible' where id = $1::uuid and status = 'review' and rev_llave is null and derechos_retenido('media', id::text) is null`", "    if (f.veredicto || !R.img.on) { await db().query(`update media set status = 'visible' where id = $1::uuid and status = 'review'`", 'la moderación de la Comunidad publica solo la que la espera'],
  [NOV, "    await c.query(`update media set status = 'removed', removed_reason = 'autor', removed_at = now() where owner_kind = 'post'", "    await c.query(`update media set status = 'visible', removed_reason = null, removed_at = null where owner_kind = 'post'", 'pone una foto en visible fuera de la lista cerrada'],
  [AP, "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null });", "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null }); await c.query(`update media set status = 'visible' where id = $1::uuid`, [a.tid]);", 'pone una foto en visible fuera de la lista cerrada'],
  // (tercera revisión de Fable, de efc63cf, 3) «visible» en una variable (set status = $n), una interpolación, con alias o dentro de un case: el guardián lee
  // entero lo que se pone en status.
  [AP, "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null });", "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null }); await c.query(`update media set status = $2 where id = $1::uuid`, [a.tid, \"visible\"]);", 'pone el estado de una foto por parámetro'],
  [AP, "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null });", "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null }); const e = \"visible\"; await c.query(`update media set removed_at = null, status = '${e}' where id = $1::uuid`, [a.tid]);", 'pone el estado de una foto por parámetro'],
  [NOV, "    await c.query(`update media set status = 'removed', removed_reason = 'autor', removed_at = now() where owner_kind = 'post'", "    await c.query(`update media set status = coalesce($9::text, status), removed_reason = 'autor', removed_at = now() where owner_kind = 'post'", 'pone el estado de una foto por parámetro'],
  [NOV, "    await c.query(`update media set status = 'removed', removed_reason = 'autor', removed_at = now() where owner_kind = 'post'", "    await c.query(`update media m set status = 'visible', removed_reason = null, removed_at = null where owner_kind = 'post'", 'pone una foto en visible fuera de la lista cerrada'],
  [NOV, "    await c.query(`update media set status = 'removed', removed_reason = 'autor', removed_at = now() where owner_kind = 'post'", "    await c.query(`update media set status = case when owner_kind = 'post' then 'visible' else status end, removed_reason = 'autor', removed_at = now() where owner_kind = 'post'", 'pone una foto en visible fuera de la lista cerrada'],
  [MOD, "    if (f.veredicto || !R.img.on) { await db().query(`update media set status = 'visible' where id = $1::uuid and status = 'review' and rev_llave is null and derechos_retenido('media', id::text) is null`", "    if (f.veredicto || !R.img.on) { await db().query(`update media set status = $2 where id = $1::uuid and status = 'review'`", 'la moderación de la Comunidad publica solo la que la espera'],
  // (cuarta revisión de Fable, de 86d197b, 4) La columna (o la tabla) entre comillas, y el «do update set» de un «insert into media … on conflict».
  [AP, "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null });", "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null }); await c.query(`update media set \"status\" = $2 where id = $1::uuid`, [a.tid, \"visible\"]);", 'pone el estado de una foto por parámetro'],
  [AP, "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null });", "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null }); await c.query(`update \"media\" set \"status\" = 'visible' where id = $1::uuid`, [a.tid]);", 'pone una foto en visible fuera de la lista cerrada'],
  [AP, "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null });", "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null }); await c.query(`insert into media (id, owner_kind, owner_id, url, status) values ($1::uuid, 'post', '1', 'x', 'removed') on conflict (id) do update set status = $2`, [a.tid, \"visible\"]);", 'pone el estado de una foto por parámetro'],
  [AP, "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null });", "        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null }); await c.query(`insert into media (id, owner_kind, owner_id, url) values ($1::uuid, 'post', '1', 'x') on conflict (id) do update set removed_at = null, status = 'visible' returning id`, [a.tid]);", 'pone una foto en visible fuera de la lista cerrada'],
  // (1) La purga saca la copia de revisión que la fila que comparte el archivo no usa; (4) la guardada no cuenta ni avisa.
  ['apps/web/lib/datos/purgar.ts', '        if (rev) await (await import("../fotos-revision-copia")).sacarCopiaRevision(rev[1]!);\n', '', 'la purga, cuando otra fila usa el archivo público'],
  [A, 'if (antes !== "sin_explicar" && sinCopia !== "revision_sin_publicar") n.sinExplicar++;', 'if (antes !== "sin_explicar") n.sinExplicar++;', 'lo que dice sacarCopiaRevision se anota con su motivo'],
  [A, "where state = 'sin_explicar' and reason <> 'revision_sin_publicar') as sin,", "where state = 'sin_explicar') as sin,", 'lo que dice sacarCopiaRevision se anota con su motivo'],
  [NOV, "from media where id = $2::uuid and status = 'visible' for share returning id::text`", "from media where id = $2::uuid returning id::text`", 'copia una fila de media sin tomar la original «for share»'],
  [EVT, "and owner_id = $1 and status = 'visible' for share`", "and owner_id = $1 and status = 'visible'`", 'copia una fila de media sin tomar la original «for share»'],
  [A, '/* Una pasada nueva empieza como mucho cada PASADA_CADA_MIN', 'const OTRO = (uuid: string) => `foto-rev:${uuid}`;\n/* Una pasada nueva empieza como mucho cada PASADA_CADA_MIN', 'solo lib/fotos-revision-copia.ts nombra el candado de la copia'],
  // (4) El barrido de huérfanas: la copia de revisión solo por sacarCopiaRevision; «sobra» solo con una fila visible; sus motivos.
  [A, '            if (f!.fam === "privado/rev" && x.clave === f!.maestra) return copiaDecidida(await sacarCopiaRevision(f!.uuid, { sinFilaViva: dec.d === "sacar" }));\n', '',
    'el barrido saca la copia de revisión solo por sacarCopiaRevision'],
  [A, '            if (dec.d === "sobra") return "sin_publicar" as const;\n', '', 'el barrido saca la copia de revisión solo por sacarCopiaRevision'],
  [A, 'filas.some((r) => !r.purgada && (r.id === f.uuid || f.urls.includes(r.url)))) return { d: "sobra" };', 'filas.some((r) => r.id === f.uuid || f.urls.includes(r.url))) return { d: "sobra" };',
    'decidir: «sobra» es solo la copia de revisión'],
  [A, 'r === "sin_maestra" ? "revision_sin_maestra" : r === "sin_publicar" ? "revision_sin_publicar"', 'r === "sin_maestra" ? "revision_sin_maestra" : r === "sin_publicar" ? "otra_llave"', 'lo que dice sacarCopiaRevision se anota con su motivo'],
  [A, 'if (vivas.some((r) => f.fam !== "n" || sirveLoPublico(r)) ||', 'if (vivas.some((r) => f.fam !== "n" || !ocultaPorRevision(r)) ||', 'decidir y sacarOculta: en n/, una fila quitada sin rev_llave no retiene lo público'],
  [A, '    if (!ocultas.length || vivas.some(sirveLoPublico)) return "cambio";', '    if (!ocultas.length || vivas.some((r) => !ocultaPorRevision(r))) return "cambio";', 'decidir y sacarOculta: en n/, una fila quitada sin rev_llave no retiene lo público'],
  // (5) La base, Salud y las pruebas.
  [SQL, "  check (state not in ('por_sacar', 'sacada') or reason in ('purgada', 'cola_hecha', 'oculta', 'revision_sobra')) not valid;", "  check (state not in ('por_sacar', 'sacada') or reason in ('purgada', 'cola_hecha', 'oculta')) not valid;",
    'la base (0259): media_orphans acepta «revision_sobra»'],
  [SS, '    revision_sin_maestra: E2(', '    revision_sin_copia: E2(', 'Sistema › Salud dice por qué una copia de revisión queda sin explicar'],
  [SS, '    revision_sin_publicar: E2(', '    revision_sin_vista: E2(', 'Sistema › Salud dice por qué una copia de revisión queda sin explicar (revision_sin_publicar)'],
  [SQL, "              and conname ~ '^media_orphans_check[0-9]*$'\n", "              and conname not in ('media_orphans_reason_check', 'media_orphans_sacada_motivo', 'media_orphans_sin_explicar_motivo')\n", 'solo cambia los checks de nombre puesto por la base'],
  ['pruebas/e2e/revcopia9b.cjs', '`A: el borrado tardío de la copia de revisión ya no se lleva', '`A: la copia sigue', 'la prueba de la carrera no comprueba «A: el borrado tardío'],
  ['pruebas/e2e/revcopia9b.cjs', 'const P2 = proceso();', 'const P2 = P1;', 'la prueba de la carrera corre en dos procesos de mentira'],
  ['pruebas/e2e/revcopia9b.cjs', '`I: la capa 3 la oculta y su pública sale aunque la copia de la novedad', '`I: la capa 3 la oculta', 'la prueba de la carrera no comprueba «I: la capa 3'],
  ['pruebas/e2e/revcopia9b.cjs', '`H: la publicada mientras moverAPrivada esperaba conserva su archivo', '`H: la publicada', 'la prueba de la carrera no comprueba «H: la publicada'],
  ['pruebas/e2e/revcopia9b.cjs', '`L: la copia quitada de una foto rechazada y purgada no repone el contenido rechazado', '`L: la copia quitada', 'la prueba de la carrera no comprueba «L: la copia quitada'],
  ['pruebas/e2e/revcopia9b.cjs', '`M: con el id de una quitada de otro negocio', '`M: con otro negocio', 'la prueba de la carrera no comprueba «M: con el id de una quitada de otro negocio'],
  ['pruebas/e2e/revcopia9b.cjs', '`N1: restaurar A, aprobada por una persona, la devuelve aunque la capa 1 rechazó', '`N1: restaurar A', 'la prueba de la carrera no comprueba «N1: restaurar A, aprobada por una persona'],
  ['pruebas/e2e/revcopia9b.cjs', '`N2: el contenido que una PERSONA rechazó', '`N2: el contenido rechazado', 'la prueba de la carrera no comprueba «N2: el contenido que una PERSONA rechazó'],
  ['pruebas/e2e/revcopia9b.cjs', '`N3: una persona levanta la apelación de la COPIA y las dos vuelven', '`N3: las dos vuelven', 'la prueba de la carrera no comprueba «N3: una persona levanta la apelación de la COPIA'],
  ['pruebas/e2e/huerf9b.cjs', 'aunque otra fila suya esté quitada sin rev_llave', 'aunque otra fila suya esté quitada', 'la prueba del barrido de huérfanas no comprueba «aunque otra fila suya'],
  ['pruebas/e2e/huerf9b.cjs', "'la copia de revisión que sobra de una foto ya publicada", "'la copia de revisión de una publicada", 'la prueba del barrido de huérfanas no comprueba «la copia de revisión que sobra'],
];
// Un solo arranque del guardián para todos los casos (pruebas/lib/guardian-lote.cjs); con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs) la precarga
// contesta el `--solo` de siempre.
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
const correr = () => {
  try { if (soloTextos) execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(G, R); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
if (!soloTextos) LOTE.preparar([G], R); // con el árbol limpio, antes del primer defecto
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(path.dirname(f))}/${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
LOTE.cerrar();
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
