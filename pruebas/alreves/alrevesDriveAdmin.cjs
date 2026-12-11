// Prueba al revés del encargo 9dd-8 (11 dic; plan docs/diseno/plan/doordash-drive.md §1.5 y §9): lo que el Super Admin cambia de DoorDash lleva SIEMPRE motivo,
// permiso de dinero (o «editar Sistema» para el interruptor), la ciudad dentro de las del rol y no es de su propio negocio. Cada caso siembra un defecto de la
// clase y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Las familias que pidió el encargo:
//   · CAMBIAR UN LÍMITE SIN MOTIVO: la acción pone un motivo ella misma, o llama a otra cosa que no es nuevosLimitesDrive.
//   · OTRA CIUDAD: pausar, el interruptor y el pedido sin mirar la ciudad del rol; las lecturas sin acotar a lo que ve quien mira.
//   · SU PROPIO NEGOCIO: pausar, cancelar, volver a pedir o recobrar un pedido de un negocio suyo.
//   · SIN PERMISO O SIN AUDITORÍA: pausar sin el permiso de dinero, el interruptor sin «editar Sistema», sin dejar la auditoría, o escribiendo las tablas sin la puerta.
//   · LA PAUSA NO ES UN CANDADO (revisión, 0430; guardián drivePausaCandado): la base deja de mirarla, se edita o se borra, dos pausas a la vez, el negocio
//     la vuelve a encender, otro archivo la escribe, el panel no la dice; lo que está en vuelo sin aceptar sigue a DoorDash (cotizarYAceptar);
//     pausar con un id distinto del comprobado; y el interruptor de cocinas que pisa el cambio de otra persona.
// Lo que pasa de verdad, con la base y los simuladores: pruebas/e2e/adm9dd8.cjs (sección 3: sin motivo y otra ciudad; 4 y 5: el interruptor y la pausa).
// Uso: node pruebas/alreves/alrevesDriveAdmin.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const AC = 'apps/web/app/admin/acciones-drive.ts', LB = 'apps/web/lib/drive-admin.ts', P1 = 'apps/web/app/admin/repartidores/doordash/page.tsx', P2 = 'apps/web/app/admin/transacciones/doordash/page.tsx';
const G = 'driveAdminConMotivo', N = 'equipoNoActuaSobreSuNegocio', A = 'accionesConAcceso', PC = 'drivePausaCandado';
const DDP = 'apps/web/lib/drive-despacho.ts', PI = 'pruebasIndependientes', E_DLV = 'pruebas/e2e/dlv9dd3.cjs', E_ADM = 'pruebas/e2e/adm9dd8.cjs', M30 = 'packages/db/migrations/0430_drive_pausa_candado.sql', DRD = 'apps/web/lib/drive-dinero.ts', PED = 'apps/web/lib/pedidos.ts', ENT_P = 'apps/web/app/panel/Entrega.tsx', FL = 'apps/web/lib/sistema/flags.ts';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // Un límite sin motivo.
  [G, 'el límite se guarda con un motivo puesto por la acción (el que escribió no llega)', AC, 'v, String(motivo ?? ""),', 'v, "Cambio de límites",', true],
  [G, 'el interruptor de cocinas de casa con un motivo puesto por la acción', AC, 'permitir === true, String(motivo ?? ""))', 'permitir === true, "Cambio")', true],
  [G, 'pausar con un motivo puesto por la acción', AC, 'pausarDriveNegocio(s, String(negocio ?? ""), String(motivo ?? ""))', 'pausarDriveNegocio(s, String(negocio ?? ""), "Pausa")', true],
  [G, 'reanudar con un motivo puesto por la acción', AC, 'reanudarDriveNegocio(s, String(negocio ?? ""), String(motivo ?? ""))', 'reanudarDriveNegocio(s, String(negocio ?? ""), "Reanuda")', true],
  [G, 'la acción de límites ya no va por nuevosLimitesDrive (escribe ella)', AC, 'const r = await nuevosLimitesDrive(', "const r = await (async (...a: unknown[]) => { void a; return { ok: true as const, id: \"0\" }; })(", true],
  [G, 'el motivo vale con 0 letras (motivoDe)', LB, 'return m.length >= 3 && m.length <= 200 ? m : null;', 'return m.length >= 0 && m.length <= 200 ? m : null;', true],
  [G, 'pausar escribe antes de pedir el motivo', LB, "  const m = motivoDe(motivo);\n  if (!m) return no(\"Escribe por qué se pausa (de 3 a 200 letras).\", \"Write why it is paused (3 to 200 characters).\");\n  return cambiarPausa(s, p.id, p.ciudad, true, m);", "  const m = motivoDe(motivo) ?? \"\";\n  return cambiarPausa(s, p.id, p.ciudad, true, m);", true],
  [G, 'cancelar sin pedir el motivo', AC, '  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };\n  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await cancelarEntregaDriveStaff', '  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await cancelarEntregaDriveStaff', true],
  // Otra ciudad.
  [G, 'pausar sin mirar la ciudad del rol', LB, "  if (!enRol(s, b.ciudad)) return no(\"Esa ciudad no es de tu rol.\", \"That city isn't in your role.\");\n  // Nadie del equipo", "  // Nadie del equipo", true],
  [G, 'el interruptor de cocinas sin mirar la ciudad del rol', LB, "  if (!enRol(s, ciudad)) return no(\"Esa ciudad no es de tu rol.\", \"That city isn't in your role.\");\n  const m = motivoDe(motivo);", "  const m = motivoDe(motivo);", true],
  [G, 'Negocio 360 › Dinero lee un negocio de una ciudad que no ve quien mira', LB, '!b || !enAlcance(s, b.ciudad) ||', '!b ||', true],
  [G, 'el libro de DoorDash lee todas las ciudades', LB, 'const cs = f.ciudad ? (enAlcance(s, f.ciudad) ? [f.ciudad] : []) : s.cities;\n  if (f.ciudad && !cs.length) return null;\n  const despues = f.despues && ID.test(f.despues) ? f.despues : null, N = POR_PAGINA_DRIVE + 1;', 'const cs: string[] = [];\n  const despues = f.despues && ID.test(f.despues) ? f.despues : null, N = POR_PAGINA_DRIVE + 1;', true],
  // Su propio negocio.
  [N, 'pausar el negocio de quien pausa', LB, '  if (await esSuNegocio(db(), s.id, b.id)) return no("Ese negocio es tuyo: lo cambia otra persona del equipo.", "That business is yours: someone else on the team changes it.");\n', '', true],
  [N, 'cancelar en DoorDash un pedido de un negocio suyo', AC, '  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await cancelarEntregaDriveStaff', '  const r = await cancelarEntregaDriveStaff', true],
  [N, 'volver a pedir Dasher de un pedido de un negocio suyo', AC, '  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await mandarDriveStaff', '  const r = await mandarDriveStaff', true],
  [N, 'reintentar el recobro de un pedido de un negocio suyo', AC, '  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await recobrosDeStaff', '  const r = await recobrosDeStaff', true],
  [N, 'la pregunta por su negocio se hace con otra cuenta', LB, 'if (await esSuNegocio(db(), s.id, negocio)) return { es: "Ese pedido es de un negocio tuyo', 'if (await esSuNegocio(db(), negocio, s.id)) return { es: "Ese pedido es de un negocio tuyo', true],
  [N, 'liberar una entrega de un negocio suyo (dos firmas)', AC, '  const ajeno = await entregaDeSuNegocio(s, ent);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n', '', true],
  ['driveLiberarDosFirmas', 'liberar con una cuenta que llega de la pantalla en vez de la persona de la sesión', AC, 'actorId: s.id, motivo: String(motivo ?? \"\"), segundaFirmaId', 'actorId: String(segundaId ?? \"\"), motivo: String(motivo ?? \"\"), segundaFirmaId', true],
  // Sin permiso o sin auditoría.
  [G, 'pausar sin el permiso de dinero', LB, '  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para pausar DoorDash (es el permiso de dinero).", "You don\'t have permission to pause DoorDash (it\'s the money permission).");\n', '', true],
  [G, 'el interruptor de cocinas sin «editar Sistema»', LB, '  if (!s.puede("sys", "editar")) return no("Tu rol no cambia los interruptores.", "Your role cannot change flags.");\n', '', true],
  [G, 'pausar sin dejar la auditoría con su motivo', LB, ', reason: m });\n      return { ok: true as const };', ' });\n      return { ok: true as const };', true],
  [G, 'la auditoría de la pausa fuera de la transacción de la fila', LB, '      await auditar(c, { actor: s.id, action: pausar ? "drive.pausar" : "drive.reanudar"', '      await auditar(db(), { actor: s.id, action: pausar ? "drive.pausar" : "drive.reanudar"', true],
  [G, 'la pausa vuelve a ser una regla del negocio en «off» (el negocio la enciende otra vez)', LB, '  return cambiarPausa(s, p.id, p.ciudad, true, m);', '  return (await import("./drive-dinero")).guardarReglaDrive(negocio, s.id, { modo: "off", cliente: "fixed", cargo: 0, desde: 0, rebajado: 0, tope: 0 }, null);', true],
  [G, 'el interruptor de cocinas calcula con lo que leyó y no se lo pasa a cambiarFlag (pisa el cambio de otra persona)', LB, '${m}`.slice(0, 300), f);', '${m}`.slice(0, 300));', true],
  [G, 'cambiarFlag no compara el estado que leyó quien llama', FL, '    if (previo && (a.enabled !== previo.enabled', '    if (false && previo && (a.enabled !== previo.enabled', true],
  [G, 'los límites se escriben desde la pantalla, sin su puerta', LB, 'export const POR_PAGINA_DRIVE = 30;', "export const POR_PAGINA_DRIVE = 30;\nexport const limitesRapido = (c: string) => db().query(`insert into drive_city_rules (city_id) values ($1)`, [c]);", true],
  [A, 'una acción nueva que toca la base sin pedir la sesión del equipo', AC, 'export async function driveRecobros(', "export async function driveSinSesion(c: string) { const { db } = await import(\"@/lib/db\"); await db().query(`select 1`, [c]); return { ok: true as const }; }\nexport async function driveRecobros(", true],
  [G, 'la pantalla de límites sin pedir permiso', P1, 'requerir("plan", "ver")', 'true', true],
  [G, 'la pantalla de Dinero › DoorDash sin pedir permiso', P2, 'requerir("tx", "ver")', 'true', true],
  // La pausa es un candado (0430): el negocio no la levanta.
  [PC, 'drive_puede_negocio sin mirar la pausa (un negocio pausado sigue llevando DoorDash)', M30, "\n                    and not drive_pausado(b.id))\n$$;", ")\n$$;", true],
  [PC, 'la tabla de pausas se puede editar o borrar', M30, "create trigger drive_business_pauses_inmutable before update or delete on drive_business_pauses for each row execute function reparto_solo_insercion();", "", true],
  [PC, 'la tabla de pausas se puede vaciar (truncate)', M30, "create trigger drive_business_pauses_sin_truncate before truncate on drive_business_pauses for each statement execute function reparto_solo_insercion();", "", true],
  [PC, 'dos pausas a la vez sin bloquear el negocio', M30, "  perform pg_advisory_xact_lock(hashtext('drive-pausa:' || new.business_id));\n", "", true],
  [PC, 'la base deja pausar a uno ya pausado', M30, "  if drive_pausado(new.business_id) = new.paused then", "  if drive_pausado(new.business_id) = new.paused and false then", true],
  [PC, 'con la pausa, la base acepta una regla del negocio con DoorDash encendido', M30, "  if new.drive_mode <> 'off' and drive_pausado(new.business_id) then", "  if false then", true],
  [PC, 'guardarReglaDrive no dice que To’Latino lo pausó', DRD, '    if (h === "drive_pausado") return no(', '    if (h === "drive_pausado_x") return no(', true],
  [PC, 'otro archivo escribe las pausas sin la puerta del Super Admin', DRD, 'export type LimitesDrive = {', "export const quitarPausa = (n: string) => db().query(`insert into drive_business_pauses (business_id, paused, reason, created_by) values ($1, false, 'x', null)`, [n]);\nexport type LimitesDrive = {", true],
  [PC, 'el panel del negocio no lee la pausa', PED, 'drive_pausado(b.id) as ddp', 'false as ddp', true],
  [PC, 'el panel (Entrega) no dice «DoorDash pausado por To’Latino»', ENT_P, '  if (a.drivePausa) out.push({ type: "note", tone: "danger", icon: "warning", t: E2("DoorDash pausado por To’Latino: tus pedidos no se mandan a DoorDash y no se puede encender desde aquí. Los entregas con tu equipo o los recogen en tu local. Si tienes dudas, escríbenos en Ayuda.", "DoorDash paused by To’Latino: your orders are not sent to DoorDash and it can\'t be turned on from here. Your team delivers them or clients pick them up. If you have questions, write to us in Help.") });\n  if (a.admOff)', '  if (a.admOff)', true],
  // Revisión de 22c3cf22: lo que está en vuelo se corta, el id es el mismo que se comprobó, el índice de los pausados.
  [PC, 'una entrega pidiendo de un negocio pausado se sigue cotizando y aceptando', DDP, '  if (sigue && !sigue.p) {', '  if (sigue && !sigue.p && false) {', true],
  [PC, 'pausado con un «aceptar» que se pudo mandar: se rechaza sin preguntar a DoorDash (huérfana viva allá)', DDP, '      const g = await preguntarDrive(sigue.ext);', '      const g = { es: "libre" as "libre" | "viva" | "sin_respuesta" };', true],
  [PC, 'pausado: rechaza pero el pedido no vuelve al panel', DDP, '    return alPanelSiRechazo(entrega, opId, "negocio_no_puede", "negocio");', '    return (await rechazar(entrega, "negocio_no_puede")) ? falla("negocio", false) : yaNoPide(entrega);', true],
  [PC, 'sin el índice parcial de los pausados de una ciudad', M30, ' on drive_business_pauses (city_id, id desc) where paused;', ' on drive_business_pauses (city_id, id desc);', true],
  [G, 'pausar escribe con el id crudo, no con el que comprobó puedeNegocio', LB, '  return cambiarPausa(s, p.id, p.ciudad, false, m);', '  return cambiarPausa(s, negocio, p.ciudad, false, m);', true],
  [G, 'puedeNegocio devuelve el id que llegó, no el de la base', LB, 'return { ok: true, ciudad: b.ciudad, id: b.id };', 'return { ok: true, ciudad: b.ciudad, id: negocio };', true],
  [N, 'puedeNegocio mira «su propio negocio» con el id crudo (otro que el que escribe)', LB, 'esSuNegocio(db(), s.id, b.id)', 'esSuNegocio(db(), s.id, negocio)', true],
  // Revisión de 95088099: la cuenta anotada por external_delivery_id y solo con el negocio sin Drive; viva y sin anotar no va al panel; las pruebas no dejan pausas.
  [PC, 'la cuenta anotada se vuelve a buscar por delivery_id (sin índice) en cada cotización', DDP, "select 1 from drive_events where external_delivery_id = $1 and event_name = 'API_CUENTA' limit 1`, [sigue.ext]", "select 1 from drive_events where delivery_id = $1::bigint and event_name = 'API_CUENTA' limit 1`, [entrega]", true],
  [PC, 'viva en DoorDash pero sin anotar: el pedido va al panel (doble entrega)', DDP, 'ya: true } : falla("sin_proveedor", false)));\n      if (g.es === "sin_respuesta")', 'ya: true } : falla("sin_proveedor", true)));\n      if (g.es === "sin_respuesta")', true],
  [PI, 'dlv9dd3 pausa tres negocios y no los reanuda', E_DLV, "values ($1, false, 'Fin de la prueba', $2::uuid)", "values ($1, true, 'Fin de la prueba', $2::uuid)", true],
  [PI, 'adm9dd8 cuenta los pausados de toda la ciudad', E_ADM, "ok(mios(await ADM.vistaDriveCiudad(S, CIU)).length === 0, 'al terminar", "ok((await ADM.vistaDriveCiudad(S, CIU)).pausados.length === 0, 'al terminar", true],
  [PI, 'control: la lista filtrada a los negocios de la prueba', E_ADM, "ok(mios(await ADM.vistaDriveCiudad(S, OTRA)).length === 0,", "ok(mios(await ADM.vistaDriveCiudad(S, OTRA)).length < 1,", false],
  // Controles: no deben caer.
  [G, 'control: otro texto en el «no» de pausar', LB, 'Este negocio ya tiene DoorDash en pausa.", "This business', 'Este negocio ya tiene DoorDash pausado.", "This business', false],
  [N, 'control: otro texto en el «no» del pedido suyo', LB, 'Ese pedido es de un negocio tuyo: lo cambia otra persona del equipo.', 'Ese pedido es de un negocio tuyo: lo cambia otra persona del equipo; pídeselo.', false],
  [PC, 'control: otro texto en el «no» de la base al pausar dos veces', M30, "raise exception 'drive: ese negocio ya está %'", "raise exception 'drive: el negocio ya está %'", false],
  [G, 'control: otro texto en el mensaje de límites guardados', AC, 'Límites guardados. Ya rigen para los pedidos nuevos. Quedó en el historial.', 'Límites guardados: ya rigen para los pedidos nuevos y quedaron en el historial.', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [g, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
