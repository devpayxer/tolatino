// Prueba al revés de copiaRevisionBajoCandado (30 nov · LAUNCH 9b «Revisión de fotos: publicar y volver a ocultar a la vez puede perder la foto» y
// «Barrido de huérfanas: lo que queda «sin explicar» con su fila viva»; 0259): la copia de revisión (privado/rev/<uuid>.jpg) se escribe y se saca SOLO
// bajo su candado, mirando otra vez la base; lo público de una foto oculta sale solo bajo el candado de sus filas y si siguen ocultas; el barrido de
// huérfanas saca la copia de revisión solo por sacarCopiaRevision; la base de la 0259; Sistema › Salud; y sus pruebas (revcopia9b, huerf9b).
// Cada caso mete el defecto (el de antes del arreglo, o uno de la misma clase) y el guardián tiene que fallar con SU mensaje; después se restaura y
// los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, G = 'copiaRevisionBajoCandado';
const C = 'apps/web/lib/fotos-revision-copia.ts', F = 'apps/web/lib/fotos-revision.ts', A = 'apps/web/lib/almacen-huerfanas.ts', FP = 'apps/web/lib/fotos-privadas.ts',
  SQL = 'packages/db/migrations/0259_copia_revision_que_sobra.sql', SS = 'apps/web/app/admin/SistemaSalud.tsx';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (1) sacarCopiaRevision: el candado sin esperar, antes de mirar; la que una fila nombra no sale; sin maestra entera, tampoco.
  [C, "    if (!(await c.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok`, [CANDADO(uuid)])).rows[0]?.ok) return \"ocupada\";\n", '',
    'sacarCopiaRevision toma el candado de la copia SIN esperar'],
  [C, '`select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok`', '`select pg_advisory_xact_lock(hashtextextended($1, 0)) is not null as ok`', 'sacarCopiaRevision toma el candado de la copia SIN esperar'],
  [C, '    if (vivas.some((r) => r.rev_llave === llave)) return "en_uso";\n', '', 'sacarCopiaRevision no saca la copia que una fila viva nombra'],
  [C, '      if (!m || m !== copia) return "sin_maestra";\n', '', 'sacarCopiaRevision saca la copia solo con la foto publicada y su maestra entera'],
  [C, '      if (!pub.length) return "sin_publicar";\n', '', 'sacarCopiaRevision saca la copia solo con la foto publicada y su maestra entera'],
  [C, "export async function candadoCopia(c: Q, uuid: string): Promise<void> {\n  await c.query(`select pg_advisory_xact_lock(", "export async function candadoCopia(c: Q, uuid: string): Promise<void> {\n  await c.query(`select pg_advisory_lock(",
    'candadoCopia toma el candado de la copia de transacción'],
  // (2) La capa 3: el candado de la copia primero; sus filas sin esperar; la copia dentro de su transacción (antes del arreglo, fuera y sin candado).
  [F, '    await candadoCopia(c, uuid);\n', '', 'la capa 3 toma el candado de la copia (candadoCopia) lo PRIMERO'],
  [F, "and status = 'visible' and purged_at is null for update skip locked`, [uuid, f.url]", "and status = 'visible' and purged_at is null for update`, [uuid, f.url]", 'la capa 3 toma las filas de ese archivo sin esperar ninguna'],
  [F, '    if (ids.length < todas || !ids.includes(f.id)) return false;\n', '    if (!ids.includes(f.id)) return false;\n', 'la capa 3 toma las filas de ese archivo sin esperar ninguna'],
  [F, '  const datos = await leerObjeto(`n/${uuid}.jpg`);\n', '  const datos = await leerObjeto(`n/${uuid}.jpg`);\n  await guardarObjeto(llave, datos, "image/jpeg");\n',
    'la capa 3 escribe la copia de revisión DENTRO de su transacción'],
  // despuesDePublicar / despuesDePersona: el borrado tardío sin candado (el defecto de antes del arreglo).
  [F, '  if (f.rev_llave === llaveRevision(u[1]!)) await sacarCopiaRevision(u[1]!).catch(() => undefined);', '  await borrarObjeto(f.rev_llave).catch(() => undefined);',
    'despuesDePublicar saca la copia de revisión por sacarCopiaRevision'],
  [F, '  try { await guardarVariantes(u[1]!, await leerObjeto(`n/${u[1]}.jpg`), f.w ?? null, [f.id, ...(f.id !== u[1] ? [u[1]!] : [])]); } catch { /* el barrido de variantes */ }\n  await sacarCopiaRevision(u[1]!).catch(() => undefined);',
    '  try { await guardarVariantes(u[1]!, await leerObjeto(`n/${u[1]}.jpg`), f.w ?? null, [f.id, ...(f.id !== u[1] ? [u[1]!] : [])]); } catch { /* el barrido de variantes */ }\n  await borrarObjeto(llaveRevision(u[1]!)).catch(() => undefined);',
    'despuesDePersona saca la copia de revisión por sacarCopiaRevision'],
  // quitarDeLoPublico: sin mirar (el de antes), esperando filas, sin su copia entera.
  [F, '    if (a.length + b.length < todas) return "cambio";\n', '', 'quitarDeLoPublico toma las filas de ese archivo sin esperar ninguna'],
  [F, '    if (!vivas.length || vivas.some((r) => !(r.rev_llave != null && (r.status === "review" || r.status === "removed")))) return "cambio";\n', '',
    'quitarDeLoPublico toma las filas de ese archivo sin esperar ninguna'],
  [F, 'from media where id = $1::uuid for update skip locked`, [u[1]])', 'from media where id = $1::uuid for update`, [u[1]])', 'quitarDeLoPublico toma las filas de ese archivo sin esperar ninguna'],
  [F, '      if (!t || (m !== null && t !== m)) return "sin_copia";\n', '', 'quitarDeLoPublico saca lo público solo si su copia privada está entera'],
  // (3) Nadie más borra o escribe una copia de revisión, ni nombra su candado.
  [FP, '  if (publica) {\n    await borrarObjeto(publica);', '  if (publica) {\n    await borrarObjeto(`privado/rev/${f.id}.jpg`);\n    await borrarObjeto(publica);', 'borra una copia de revisión (privado/rev/) fuera de sacarCopiaRevision'],
  [FP, '  if (publica) {\n    await borrarObjeto(publica);', '  if (publica) {\n    await guardarObjeto(`privado/rev/${f.id}.jpg`, Buffer.alloc(0), "image/jpeg");\n    await borrarObjeto(publica);', 'escribe una copia de revisión (privado/rev/) fuera de la revisión'],
  [A, '/* Una pasada nueva empieza como mucho cada PASADA_CADA_MIN', 'const OTRO = (uuid: string) => `foto-rev:${uuid}`;\n/* Una pasada nueva empieza como mucho cada PASADA_CADA_MIN', 'solo lib/fotos-revision-copia.ts nombra el candado de la copia'],
  // (4) El barrido de huérfanas: la copia de revisión solo por sacarCopiaRevision; «sobra» solo con una fila visible; sus motivos.
  [A, '            if (f!.fam === "privado/rev" && x.clave === f!.maestra) return copiaDecidida(await sacarCopiaRevision(f!.uuid, { sinFilaViva: dec.d === "sacar" }));\n', '',
    'el barrido saca la copia de revisión solo por sacarCopiaRevision'],
  [A, '            if (dec.d === "sobra") return "sin_publicar" as const;\n', '', 'el barrido saca la copia de revisión solo por sacarCopiaRevision'],
  [A, 'suyas.some((r) => !r.purgada && r.status === "visible" && f.urls.includes(r.url))) return { d: "sobra" };', 'suyas.some((r) => !r.purgada && f.urls.includes(r.url))) return { d: "sobra" };',
    'decidir: «sobra» es solo la copia de revisión'],
  [A, 'r === "sin_maestra" ? "revision_sin_maestra" : r === "sin_publicar" ? "otra_llave"', 'r === "sin_maestra" ? "otra_llave" : r === "sin_publicar" ? "otra_llave"', 'lo que dice sacarCopiaRevision se anota con su motivo'],
  // (5) La base, Salud y las pruebas.
  [SQL, "  check (state not in ('por_sacar', 'sacada') or reason in ('purgada', 'cola_hecha', 'oculta', 'revision_sobra')) not valid;", "  check (state not in ('por_sacar', 'sacada') or reason in ('purgada', 'cola_hecha', 'oculta')) not valid;",
    'la base (0259): media_orphans acepta «revision_sobra»'],
  [SS, '    revision_sin_maestra: E2(', '    revision_sin_copia: E2(', 'Sistema › Salud dice por qué una copia de revisión queda sin explicar'],
  ['pruebas/e2e/revcopia9b.cjs', '`A: el borrado tardío de la copia de revisión ya no se lleva', '`A: la copia sigue', 'la prueba de la carrera no comprueba «A: el borrado tardío'],
  ['pruebas/e2e/revcopia9b.cjs', 'const P2 = proceso();', 'const P2 = P1;', 'la prueba de la carrera corre en dos procesos de mentira'],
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
