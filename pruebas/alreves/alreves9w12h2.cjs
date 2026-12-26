// Prueba al revés de mandaoSmsConTope, linkDireccionUbicada, ventanaConTope, laPoneConTope, cotizarConTope y mandaoEstadoReal (9w-12h2: el Mandao y su
// link, seguridad y estados) y de lo que 9w-12h2 sumó a mandaoPrecioDelServidor. Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const MC = 'apps/web/lib/mandao-cliente.ts', AV = 'apps/web/lib/mandao-avisos.ts', GE = 'apps/web/lib/mandao-gente.ts', RE = 'apps/web/lib/reparto-envios.ts', V = 'apps/web/lib/mandao-vista.ts';
const P = 'apps/web/app/(app)/mandao/Mandao.tsx', EL = 'apps/web/app/envio/[token]/EnvioLink.tsx', AC = 'apps/web/app/(app)/mandao/acciones.ts', LK = 'apps/web/app/envio/[token]/acciones.ts';
const MIG = 'packages/db/migrations/0289_mandao_link_seguro.sql';
const casos = [
  // M1 · El SMS del link: solo EE. UU., con tope y sin texto libre.
  ['mandaoSmsConTope', AV, '  if (!tel || !destinoEEUU(tel)) return false;\n', '  if (!tel) return false;\n', 'el SMS sale a un número de fuera de EE. UU.'],
  ['mandaoSmsConTope', AV, '  const quien = nombreParaSms(de);', '  const quien = String(de ?? "").replace(/[^\\p{L} .\'-]/gu, "").trim().slice(0, 30) || "Alguien";', 'el nombre del SMS vuelve a ser texto libre'],
  ['mandaoSmsConTope', AV, '.split(/\\s+/)[0] ?? "")', '.split(/\\n/)[0] ?? "")', 'el nombre del SMS lleva espacios (frases)'],
  ['mandaoSmsConTope', MC, '    const m = await (await import("./mandao-avisos")).cupoDelLink(userId, tel);\n    if (m) return { ok: false, msg: m };\n', '    const m = null;\n', 'pedir no mira el tope de links'],
  ['mandaoSmsConTope', MC, '  const tope = await AV.cupoDelMandao(userId, s.op, papel);\n  if (tope) return { ok: false, msg: tope };\n', '  const tope = null;\n', '«Reenviar link» no mira el tope'],
  ['mandaoSmsConTope', GE, '  if (!tel || !destinoEEUU(tel)) return no(', '  if (!tel) return no(', 'tu gente acepta un teléfono de fuera de EE. UU.'],
  ['mandaoSmsConTope', archivoUltimaFn('shipment_links_cupo'), "  t := mandao_link_cupo(new.created_by, h, true);\n  if t is not null then raise exception 'mandao: tope de links (%)', t; end if;\n", "  t := null;\n", 'la base deja nacer el link con el tope lleno'],
  ['mandaoSmsConTope', archivoUltimaFn('mandao_link_cupo'), "  if n_dia >= cfg_int('mandao_sms_destino_dia') then return 'destino_dia'; end if;\n", '', 'el tope por número al día no cuenta'],
  ['mandaoSmsConTope', archivoUltimaFn('mandao_link_cupo'), "    perform pg_advisory_xact_lock(hashtextextended('mdo-link-u:' || p_user::text, 0));\n", '', 'dos links a la vez ven la misma cuenta'],
  ['mandaoSmsConTope', RE, '  return atrapa(() => tx(async (c) => {\n    const s = (await c.query<{ op: string; parte: string | null; vivo: boolean }>(', '  return (() => tx(async (c) => {\n    const s = (await c.query<{ op: string; parte: string | null; vivo: boolean }>(', 'el tope de la base sale como un error sin palabras'],
  // M2 · La dirección del link, ubicada por el servidor.
  ['linkDireccionUbicada', RE, '    d = { ...d, lugar: { ...d.lugar, punto: { lat: u.lat, lng: u.lng } } };\n', '', 'se guarda el punto del navegador, no el ubicado'],
  ['linkDireccionUbicada', RE, '    if (u.error || u.lat == null || u.lng == null) return no(', '    if (false) return no(', 'un pin lejos de la calle se guarda igual'],
  ['linkDireccionUbicada', RE, '    const u = await puntoFinal(db(), limpio(d.lugar.calle, 120), d.lugar.zip, d.lugar.punto);', '    const u = { error: false, lat: d.lugar.punto.lat, lng: d.lugar.punto.lng };', 'la dirección del link no pasa por el ubicador'],
  // M3 · La hora del link, con tope hacia adelante.
  ['ventanaConTope', RE, 'export const VENTANA_MAX_DIAS = 6;', 'export const VENTANA_MAX_DIAS = 9;', 'la hora va más allá de lo que dura la retención'],
  ['ventanaConTope', RE, '  if (desde && h.servicio === "mandao" && desde.getTime() > new Date(h.creado).getTime() + VENTANA_MAX_DIAS * 86_400_000)', '  if (false)', 'el link acepta una hora a dos semanas'],
  ['ventanaConTope', MIG, "  if new.window_start > (case when tg_op = 'INSERT' then now() else old.created_at end) + interval '6 days' then", "  if new.window_start > (case when tg_op = 'INSERT' then now() else old.created_at end) + interval '30 days' then", 'la base deja una hora a 30 días'],
  ['ventanaConTope', RE, '    [/^envio: la ventana va hasta 6 días/, "Ese día ya queda muy lejos. Escoge uno más cercano.", "That day is too far out. Pick a closer one."],\n', '', 'el tope de la base sale como «la ventana es de hasta 2 horas»'],
  ['ventanaConTope', EL, '    .filter((d) => !topeDia || d.iso <= topeDia);', ';', 'el link enseña días que el servidor no acepta'],
  // M4 · «La pone la otra persona», con tope a la vista.
  ['laPoneConTope', MC, '    if (tope == null || p.topeVistoCents !== tope) return recotizar();\n', '', 'se pide sin ver el tope del servidor'],
  ['laPoneConTope', MC, '  if (m.tope != null && !m.tramos.some((t) => t.leg) && m.tramos.reduce((a, t) => a + (t.precio ?? 0), 0) > m.tope) {', '  if (false) {', 'se retiene más de lo que aceptó'],
  ['laPoneConTope', RE, '    if (h.tope != null && suma > h.tope) return no(', '    if (false) return no(', 'el link guarda una dirección que pasa del tope'],
  ['laPoneConTope', MIG, ', new.tip_cents, new.seen_cents, new.cap_cents, new.driver_note, new.created_at)', ', new.tip_cents, new.seen_cents, new.driver_note, new.created_at)', 'el tope se puede editar después'],
  ['laPoneConTope', MIG, "    if new.cap_cents is not null and s.address_by <> 'counterpart' then raise exception 'mandao: el tope es de la dirección que pone la otra persona'; end if;\n", '', 'un tope en un Mandao con precio cerrado'],
  ['laPoneConTope', V, 'cents: c.topeConPropinaCents });', 'cents: (c.topeCents ?? 0) + c.propinaCents });', 'la vista suma el tope con la propina'],
  ['laPoneConTope', P, 'topeVistoCents: c && c.ok && c.tope ? c.tope.cents : null', 'topeVistoCents: null', 'la pantalla no manda el tope que se vio'],
  ['mandaoPrecioDelServidor', MC, '[x.id, r.ciudad, userId, p.pm, cliente, propina, total, nota, tope]);', '[x.id, r.ciudad, userId, p.pm, cliente, propina, total, nota, null]);', 'mandao_orders no guarda el tope que se vio'],
  // M6 · Cotizar con tope.
  ['cotizarConTope', AC, '  if (!(await dentroDelTope("mandao_cotizar", u.id, COTIZAR_MIN))) return no(', '  if (false) return no(', 'cotizar un Mandao sin tope por minuto'],
  ['cotizarConTope', LK, '  if (!(await dentroDelTope("link_confirmar", `link:${token}`, CONFIRMAR_MIN))) return no(', '  if (false) return no(', 'confirmar el link sin tope por minuto'],
  ['cotizarConTope', RE, '  if (h.cuando === "counterpart" && !h.ventana && !(desde && hasta)) return', '  if (false) return', 'el link cotiza cada tramo aunque falte la hora'],
  ['cotizarConTope', RE, '  if (!h) return no("Este link ya no sirve.", "This link no longer works.");\n', '  if (!h) throw new Error("link: vencido o revocado");\n', 'un token inventado pone al servidor a ubicar y cotizar'],
  ['cotizarConTope', AC, '  if (!(await dentroDelTope("mandao_cotizar", u.id, COTIZAR_MIN))) return no("Muchos intentos seguidos.', '  if (false) return no("Muchos intentos seguidos.', 'pedir con un precio viejo cotiza sin tope'],
  // Cada punta dice el estado real.
  ['mandaoEstadoReal', MC, 'returning: "volviendo"', 'returning: "en_camino"', 'lo que va de vuelta se dice «En camino»'],
  ['mandaoEstadoReal', V, 'devuelto: "devuelto"', 'devuelto: "entregado"', 'lo devuelto se dice «Entregado»'],
  ['mandaoEstadoReal', P, 'sin_repartidor: [E2("Nadie lo tomó", "No driver took it"), "danger"]', 'sin_repartidor: [E2("Nadie lo tomó todavía", "No driver yet"), "danger"]', '«todavía» con nadie que lo tomó'],
  ['mandaoEstadoReal', EL, 'no_driver: [E2("Nadie lo tomó", "No one took it"), E2("No encontramos repartidor para este Mandao.", "We couldn\'t find a driver for this Mandao.")]', 'no_driver: [E2("Buscando repartidor", "Finding a driver"), E2("Seguimos buscando.", "We\'re still looking.")]', 'el link dice «Seguimos buscando» con nadie que lo tomó'],
  ['mandaoEstadoReal', RE, " and l.status not in ('no_driver', 'returning') and (${codigo})", ' and (${codigo})', '«Tu código» con nadie que lo tomó'],
  ['mandaoSmsConTope', archivoUltimaFn('mandao_link_cupo'), 'join shipment_links k on k.operation_id = p.operation_id and k.party_id = p.id', 'join shipment_links k on k.party_id = p.id', 'la cuenta del número recorre todos los links'],
  ['mandaoEstadoReal', EL, 'returning: 3, returned: 4', 'returning: 4, returned: 4', 'el link marca entregado lo que va de vuelta'],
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
