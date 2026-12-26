// Prueba al revés de topeFotosAtomico, linkVistaPreviaNoAta, mandaoTarjetaGuardada, mandaoBarridos, mandaoFotoDeSuOperacion, linkAccionCompleta y lo que 9w-12c sumó a
// mandaoPrecioDelServidor y mandaoPantallaFiel. Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const MC = 'apps/web/lib/mandao-cliente.ts', MB = 'apps/web/lib/mandao-barrido.ts', TF = 'apps/web/lib/tope-fotos.ts', D = 'apps/web/app/envio/[token]', P = 'apps/web/app/(app)/mandao/Mandao.tsx';
const RM = 'apps/web/app/api/mandao/foto/route.ts', RA = 'apps/web/app/api/ayuda/foto/route.ts', V = 'apps/web/lib/mandao-vista.ts', RE = 'apps/web/lib/reparto-envios.ts';
const casos = [
  // El tope de 20 fotos por hora, contado en la base con candado.
  ['topeFotosAtomico', TF, "    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`fotos:${clase}:${userId}`]);\n", '', 'contar sin candado'],
  ['topeFotosAtomico', TF, '    if (n >= TOPE_FOTOS[clase]) return false;\n', '', 'anotar aunque llegó al tope'],
  ['topeFotosAtomico', RM, "const anotada = await conTopeDeFotos(me.id, \"mandao\", (c) => c.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256, ${COL_DE}) values ($1, 'delivery', 'mandao', $2, $3, 'visible', true, $4, $5, $6::uuid, $7, $8)`, [id, clave, me.id, sha, ...valoresDe(de)]));",
    "await db().query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256, ${COL_DE}) values ($1, 'delivery', 'mandao', $2, $3, 'visible', true, $4, $5, $6::uuid, $7, $8)`, [id, clave, me.id, sha, ...valoresDe(de)]); const anotada = true;", 'la ruta del Mandao anota fuera del candado'],
  ['topeFotosAtomico', RA, 'conTopeDeFotos(me.id, "ayuda",', 'conTopeDeFotos(me.id, "mandao",', 'la ayuda cuenta con el tope de otra clase'],
  // El GET del link no lo ata.
  ['linkVistaPreviaNoAta', `${D}/page.tsx`, 'const r = m === "suyo" && disp ? await verLink(token, disp) : null;', 'const r = disp ? await verLink(token, disp) : null;', 'el GET de la página ata el link'],
  ['linkVistaPreviaNoAta', RE, '`select coalesce(device_hash = $2, false) as suyo, device_hash is null as libre from shipment_links', '`select (link_abrir($1, $2)).id is not null as suyo, false as libre from shipment_links', 'mirarLink ata el link'],
  ['linkVistaPreviaNoAta', `${D}/acciones.ts`, '  if (ROBOT.test((await headers()).get("user-agent") ?? "")) return { ok: false };\n', '', 'un robot de vista previa abre el link'],
  ['linkVistaPreviaNoAta', `${D}/EnvioLink.tsx`, '      if (hecho || document.visibilityState !== "visible") return;', '      if (hecho) return;', 'el link se abre aunque la página no esté a la vista'],
  // La tarjeta guardada.
  ['mandaoTarjetaGuardada', MC, "  if (!(await qAcceso({ usuario: userId }, `select 1 from payment_methods where user_id = $1::uuid and stripe_pm_id = $2 and status = 'active'`, [userId, p.pm])).rowCount)\n    return no(\"Elige una de tus tarjetas guardadas.\", \"Choose one of your saved cards.\");\n", '', 'pedir con una tarjeta que no está guardada'],
  ['mandaoTarjetaGuardada', MC, ' = await cobrarYAbrir(String(opId), { fuera: true });', ' = await cobrarYAbrir(String(opId));', 'la dirección de la otra persona cobra como si quien pidió estuviera'],
  ['mandaoTarjetaGuardada', MC, '  const modo = o.fuera ? { fuera: true } : { guardar: true };', '  const modo = o.fuera ? { fuera: true } : {};', 'la retención en la app no deja la tarjeta lista para después'],
  ['mandaoTarjetaGuardada', P, 'guardarSiempre onClose', 'onClose', 'la pantalla deja pagar sin guardar la tarjeta'],
  // Los barridos del Mandao.
  ['mandaoBarridos', 'apps/web/lib/barrido.ts', '        ["mandao", async () => (await import("./mandao-barrido")).barrerMandao()],\n', '', 'el barrido central no corre el del Mandao'],
  ['mandaoBarridos', MB, '  await B.cada(C, (x) => `cancelación ${x.id}`, (x) => M.terminarCancelacion(x.id));\n', '', 'nadie termina la cancelación a medias'],
  ['mandaoBarridos', MC, 'clave: claveSemana(t.id, t.dia),', 'clave: randomUUID(),', 'dos barridos a la vez piden dos Mandaos de la misma semana'],
  ['mandaoBarridos', MC, '  if (["deleted", "deleted_pending", "merged", "banned"].includes(t.cuenta)) {', '  if (false) {', 'una cuenta borrada sigue pidiendo su Mandao cada semana'],
  // La acción única del link, entera.
  ['linkAccionCompleta', 'apps/web/lib/reparto-envios.ts', '    if (s.cuando === "counterpart" && !s.ventana && !(desde && hasta)) throw new Error("envio: falta la hora del link");\n', '', 'el link gasta su acción poniendo la dirección sin la hora'],
  ['linkAccionCompleta', 'apps/web/lib/reparto-envios.ts', '    [/^envio: falta la dirección del link/, "Pon tu dirección para confirmar.", "Add your address to confirm."],\n', '', 'lo que falta sale como «Este link ya no sirve»'],
  ['mandaoBarridos', 'pruebas/lib/mandao-prueba.cjs', "const MB = cargar('apps/web/lib/mandao-barrido.ts', {", "const MB = cargar('pruebas/lib/barrido-falso.ts', {", 'la prueba del Mandao corre un barrido de mentira (el SQL de verdad no corre)'],
  ['mandaoBarridos', 'pruebas/e2e/mdo9w11s.cjs', 'const nP = await MB.purgarFotosSinMandao();', 'const nP = 1;', 'la prueba no corre la purga de la foto que ningún Mandao tomó'],
  ['mandaoBarridos', MC, "      if (!n) throw new Error(\"mandao: ese «cada semana» ya avanzó\");\n", '', 'el Mandao nace aunque la semana ya avanzó'],
  ['mandaoBarridos', MC, 'c.mismo && c.drv && c.q && c.joven) {', 'c.drv && c.q) {', 'la cancelación a medias cobra aunque el repartidor ya es otro'],
  ['mandaoBarridos', 'apps/web/app/repartidor/acciones.ts', '  if (r.ok && a === "picked_up") await capturarAlRecoger(String(tramo)).catch(() => 0);\n', '', 'el «Recogí» no cobra lo retenido'],
  ['mandaoBarridos', MB, "where c.leg_id = $1::bigint and c.kind = 'leg' and c.status = 'held'", "where c.leg_id = $1::bigint and c.status = 'held'", 'el «Recogí» cobra también la propina y la cancelación'],
  // La foto de lo que mandas.
  ['mandaoFotoDeSuOperacion', MC, '      if (a.fotoId) await atarFoto(cx, x.id, a.fotoId, userId);\n', '', 'la foto no se ata a su operación'],
  ['mandaoFotoDeSuOperacion', MC, "owner_kind = 'delivery' and owner_id = 'mandao' and uploaded_by = $3::uuid", "owner_kind = 'delivery'", 'se ata la foto de otra persona'],
  ['mandaoFotoDeSuOperacion', MB, "        and not exists (select 1 from shipments s where s.photo_media_id = m.id) and not foto_se_queda(m.id) and not (m.id = any($1::uuid[]))", "        and not foto_se_queda(m.id) and not (m.id = any($1::uuid[]))", 'se purga la foto que un Mandao tomó'],
  ['mandaoFotoDeSuOperacion', 'apps/web/lib/repartidor-barrido.ts', "        and not exists (select 1 from shipments s join mandao_recurrences r on r.source_operation_id = s.operation_id where s.photo_media_id = m.id and r.status in ('active', 'paused'))\n", '', 'se purga la foto de un «cada semana» vivo'],
  // El total con propina y el «cada semana» al precio del servidor.
  ['mandaoPrecioDelServidor', V, '  const visto = c.totalConPropinaCents;', '  const visto = c.totalCents + c.propinaCents;', 'la vista suma el total con propina'],
  ['mandaoPrecioDelServidor', MC, 'totalConPropinaCents: total + propina,', 'totalConPropinaCents: total,', 'la cotización no dice el total con propina'],
  ['mandaoPrecioDelServidor', MC, '  if (total > t.ref) return saltar(', '  if (false) return saltar(', 'el «cada semana» cobra más de lo que la persona vio'],
  // La nota llega al repartidor; cada propina por su nombre.
  ['mandaoPantallaFiel', RE, 'case when ${COMPLETA} then (select m.driver_note', 'case when true then (select m.driver_note', 'la nota la ve cualquier repartidor'],
  ['mandaoPantallaFiel', 'apps/web/app/repartidor/turno-bloques.ts', 'queLleva(), ...nota()] });', 'queLleva()] });', 'la app del repartidor no pinta la nota al ir a recoger'],
  ['mandaoPantallaFiel', P, '{s.propinas ? ` ${es ? s.propinas.es : s.propinas.en}` : ""}', '{s.propina ? E2(` El repartidor recibe ${s.propina} de propina completa.`, ` The driver gets the full ${s.propina} tip.`) : ""}', 'tras calificar, la propina sin decir cuál'],
  ['mandaoPantallaFiel', MC, 'const nota = limpioNota(p.nota);', 'const nota = null as string | null;', 'el servidor no guarda la nota'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
