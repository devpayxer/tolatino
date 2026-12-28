// Prueba al revés de recorteDeCobros (25 dic; guardianes/fragmentos/recorte-de-cobros.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que llega de verdad al navegador: pruebas/e2e/recorte-de-cobros.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'recorteDeCobros', SC = 'apps/web/lib/sin-cobros.ts', PN = 'apps/web/app/panel/', PG = PN + '[id]/[[...r]]/page.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [SC, 'pago: null, dicho: null, monto: 0,', 'dicho: null, monto: 0,', 'sin lo del cobro'],
  [SC, 'historial: historialSinCobros(x.historial) }', 'historial: x.historial }', 'sin lo del cobro'],
  [SC, 'pideCobros: hayQueDevolver({ status: x.estado, pay: x.pago, amount: x.monto, refunded: x.devuelto })', 'pideCobros: false', 'lo decide el servidor'],
  [SC, 'return { ...a, resolution: null,', 'return { ...a,', 'no viajan con la ayuda'],
  [SC, 'const { soltada: _s, cobro: _c,', 'const { soltada: _s,', 'sin lo que pasó con el dinero'],
  [SC, 'a.kind === "owner" || a.partes.includes("all") || a.partes.includes("pay")', 'a.kind === "owner" || a.partes.includes("ord")', 'quien tiene esa parte'],
  [PG, '(x && !cobraPanel ? f(x) : x)', 'x', 'recorta según el permiso'],
  [PG, 'sinCob(await ayudaPanel(d.id, ruta.det.slice(4)), SC.ayudaSinCobros)', 'await ayudaPanel(d.id, ruta.det.slice(4))', 'ayudaPanel llega al navegador'],
  [PG, '&& ord && cobraPanel ? await quedaDelPedido(', '&& ord ? await quedaDelPedido(', 'quedaDelPedido(d.id llega al navegador'],
  [PG, 'suSilla ? (a) => a : SC.ayudaSinCobros)', '(y) => y)', 'ayudaCitaPanel llega al navegador'],
  [PG, 'sinCob(await I.inscDetalle(d.id, ruta.det.slice(5), acc.yo.id), SC.inscSinCobros)', 'await I.inscDetalle(d.id, ruta.det.slice(5), acc.yo.id)', 'I.inscDetalle llega al navegador'],
  [PG, 'sinCob(await I.inscPanel(d.id), SC.listaInscSinCobros)', 'await I.inscPanel(d.id)', 'I.inscPanel llega al navegador'],
  [SC, 'bajas: q(x.bajas)', 'bajas: x.bajas', 'cómo va cada pago'],
  [PG, 'SC.mercadoSinCobros)', '(y) => y)', 'M.vistaMercado llega al navegador'],
  [PG, 'SC.mayoreoSinCobros)', '(y) => y)', 'W.vistaMayoreo llega al navegador'],
  [PG, 'SC.apartadosSinCobros)', '(y) => y)', 'apartadosNegocio llega al navegador'],
  [PG, 'SC.apartadoSinCobros)', '(y) => y)', 'apartadoPanel llega al navegador'],
  [SC, 'mas: 0, extra: 0, retenido: 0,', 'mas: 0, extra: 0,', 'del mercado viaja sin lo del cobro'],
  [SC, 'tarjeta: null, cobrado: 0, devuelto: 0, porDevolver: 0', 'devuelto: 0, porDevolver: 0', 'al por mayor y su factura'],
  [SC, 'return { ...f, pago: pagoMayoreoSinCobros(f.pago),', 'return { ...f,', 'al por mayor y su factura'],
  [SC, 'tarjeta: null, pago: null, cobro: SIN_COBRO', 'tarjeta: null, pago: null', 'apartado viaja sin lo del cobro'],
  [SC, 'puedeEntregar: e.puedeEntregar && !noEntregar', 'puedeEntregar: e.puedeEntregar', 'lo decide el servidor'],
  ['apps/web/lib/mayoreo-factura.ts', '&& !llevaCobros(a) ?', '&& false ?', 'factura de quien no lleva Cobros'],
  ...[['rentasNegocio', 'rentasSinCobros'], ['rentaPanel', 'rentaSinCobros'], ['E.evpPanel', 'evpSinCobros'], ['N.nocheHoy', 'listaNocheSinCobros'], ['N.nochePanel', 'nocheSinCobros'], ['mesaDetalle', 'mesaSinCobros']].map(([l, r]) => [PG, `SC.${r})`, '(y) => y)', `${l} llega al navegador`]),
  [PG, 'sinCob(await F.fiestaPanel(d.id, ruta.det.slice(7)), SC.reservaSinCobros)', 'await F.fiestaPanel(d.id, ruta.det.slice(7))', 'F.fiestaPanel llega al navegador'],
  [PG, 'sinCob(await V.viajePanel(d.id, ruta.det.slice(6)), SC.reservaSinCobros)', 'await V.viajePanel(d.id, ruta.det.slice(6))', 'V.viajePanel llega al navegador'],
  [PG, 'await V.viajesHoy(d.id)', 'await V.cobroNuevoPanel(d.id)', 'una lectura nueva del panel'],
  [SC, 'cardFailed: false, vuelta: null, tarjeta: null', 'cardFailed: false, vuelta: null', 'una renta viaja sin lo del cobro'],
  [SC, 'pago: { st: null, monto: 0, devuelto: 0, neto: 0 }, ', '', 'un evento privado viaja sin'],
  [SC, 'dicho: null, pay: null, linea: historialSinCobros(x.linea)', 'dicho: null, pay: null', 'una noche viajan sin'],
  [SC, 'cuentaNoche(x.mesa, x.pay === "captured" ? x.dep : 0).resta', 'x.dep', 'la misma cuenta que lee el cliente'],
  [SC, 'st: "nodicho", quita:', 'quita:', 'garantía de una mesa viaja sin'],
  [PN + 'Rentas.tsx', '!conC ? money(x.dep) :', 'false ? "" :', 'la renta no dice'],
  [PN + 'EventoPrivado.tsx', '...(tieneCobros(c) ? [{ k: E2("TE LLEGA"', '...(true ? [{ k: E2("TE LLEGA"', 'el evento privado no dice'],
  [PN + 'Reservas.tsx', '= !cobros ? ["info"', '= false ? ["info"', 'la garantía dice solo la regla'],
  [PN + 'acciones-rentas.ts', 'if (!r.ok) return respuestaSegunCobros(x, { ok: false, mensaje: r.msg },', 'if (!r.ok) return ((_a, y, _n) => y)(x, { ok: false, mensaje: r.msg },', 'una negativa sale'],
  [PN + 'acciones-evento-privado.ts', '=> respuestaSegunCobros(a, r.ok ? { ok: true, devolucion', '=> ((_a, y) => y)(a, r.ok ? { ok: true, devolucion', 'una negativa sale'],
  [SC, 'retenci[oó]n|', '', 'la respuesta de una acción'],
  [SC, 'mensajeSinCobros(r.mensaje as Bi) : null)', 'null : null)', 'la respuesta de una acción'],
  [PN + 'acciones-apartados.ts', 'return respuestaSegunCobros(x, {', 'return ((_a, y) => y)(x, {', 'pasa por el recorte'],
  [PG, 'z && !cobraPanel ? { ...z.negocio, dinero: { es: "", en: "" } }', 'false ? null', 'al por mayor cerrado por tarde'],
  [PN + 'acciones-insc.ts', 'return respuestaSegunCobros(a, r2(await responderInsc(a.negocio.id, String(numero ?? ""), paso, a.yo.id, alt == null ? undefined : String(alt))));', 'return r2(await responderInsc(a.negocio.id, String(numero ?? ""), paso, a.yo.id, alt == null ? undefined : String(alt)));', 'una negativa sale'],
  [PN + 'acciones-mercado.ts', 'paso, a.yo.id, motivo), a);', 'paso, a.yo.id, motivo), { kind: "owner", partes: [] });', 'contesta el mercado pasa por el recorte'],
  ['apps/web/lib/mercado.ts', '...(dice ? { mensaje: dice } : {}), ...(neutro ? { neutro } : {})', '...(dice ? { mensaje: dice } : {})', 'no quedó nada se dice igual'],
  [PN + 'Inscripciones.tsx', 'x.mat && tieneCobros(c) ? E2(`Confirmada', 'x.mat ? E2(`Confirmada', 'ni que se cobró o se soltó'],
  [PN + 'FiestasReservas.tsx', 'tieneCobros(c) ? (r) => (r?.soltada ?', 'true ? (r) => (r?.soltada ?', 'ni que se cobró o se soltó'],
];
casos.push( // S-151 · Eventos y Envíos
  [PG, '.then((x) => sinCob(x, SC.ventasSinCobros))', '', 'ventasPanel llega al navegador'],
  [PG, '.then((x) => sinCob(x, SC.despuesSinCobros))', '', 'despuesPanel llega al navegador'],
  [PG, '.then((x) => sinCob(x, SC.cambiosSinCobros))', '', 'cambiosPanel llega al navegador'],
  [PG, 'cobra ? (await import("@/lib/evt-liquidacion")).liquidacionesPanel(d.id, eid) : null', '(await import("@/lib/evt-liquidacion")).liquidacionesPanel(d.id, eid)', 'liquidacionesPanel llega al navegador'],
  [PG, 'envioDelNegocio(d.id, n).then((e) => sinCob(e, SC.envioSinCobros))', 'envioDelNegocio(d.id, n)', 'envioDelNegocio llega al navegador'],
  [SC, '({ ...t, precioCents: null })', '({ ...t })', 'el detalle de un envío viaja sin'],
  [PG, 'ruta.sub === "cobros" && cobraPanel)', 'ruta.sub === "cobros")', 'cobrosIndependientes llega al navegador'],
  [PG, 'fee: sinCob(fee.rows[0] ?? null, () => null)', 'fee: fee.rows[0] ?? null', 'la comisión de los boletos no viaja'],
  [SC, 'return { ...x, dinero: null, compradores', 'return { ...x, compradores', 'un evento viaja sin lo cobrado'],
  [SC, 'devoluciones: [], ayudas:', 'ayudas:', 'un evento viaja sin lo cobrado'],
  [SC, 'x.fechas.map((f) => ({ ...f, monto: null }))', 'x.fechas', 'un evento viaja sin lo cobrado'],
  [PN + 'acciones-eventos.ts', 'if (!(await accesoPanel(a.negocio.id, "pay"))) return []; // S-151 · solo se abre para devolver', '', 'para devolverlos, piden Cobros'],
  [PN + 'EventosPanel.tsx', 'm = conC ? V.dinero : null', 'm = V.dinero', 'el evento no dice lo cobrado'],
  [SC, '({ ...b, devuelto: null, estado: null })', '({ ...b, devuelto: null })', 'un evento viaja sin lo cobrado'],
  [PN + 'EventosPanel.tsx', 'tag: conC ? (b.estado', 'tag: true ? (b.estado', 'el evento no dice lo cobrado'],
  [PN + 'EventosCambios.tsx', 'if (K.cancelacion && !conC) out.push(', 'if (false) out.push(', 'no dice cuánto se devolvió'],
  [PN + 'Envios.tsx', '...(!tieneCobros(c) ? [] : [{ icon: "wallet"', '...(false ? [] : [{ icon: "wallet"', 'Envíos no ofrece'],
);
casos.push(
  [PN + 'acciones-pedidos.ts', 'return respuestaSegunCobros(a, { ok: false, mensaje: r.msg }, "neutro" in r ? (r.neutro as { es: string; en: string }) : undefined);', 'return { ok: false, mensaje: r.msg };', 'al que se le niega un paso'],
  ['apps/web/lib/pedidos.ts', ', neutro: { es: "El encargo no quedó aceptado; el cliente ya lo sabe.", en: "The special order was not accepted; the client already knows." }', '', 'tiene su texto para quien no lleva Cobros'],
  ['apps/web/lib/pedidos.ts', 'banco: 0, disputa: false, marca: null,', 'banco: 0, marca: null,', 'la disputa y lo que cuesta DoorDash'],
  ['apps/web/lib/pedidos.ts', 'drive: x.drive && driveSinCobros(x.drive), ', '', 'la disputa y lo que cuesta DoorDash'],
  [SC, 'costoReal: false, cliente: 0, cubres: 0,', 'costoReal: false,', 'viaja sin lo que cuesta'],
  [PG, 'sinCob(await DP.driveDePedido(d.id, mercDrive), SC.driveSinCobros)', 'await DP.driveDePedido(d.id, mercDrive)', 'de un mercado pasa por el recorte'],
  ['apps/web/lib/encargo-salida.ts', 'es: "El pago no está confirmado: este encargo', 'es: "El cobro de la tarjeta sigue pendiente: este encargo', 'no se nombra la tarjeta'],
  [PN + 'Pedidos.tsx', 'tarjeta = x.pago?.estado === "held" && tieneCobros(c)', 'tarjeta = x.pago?.estado === "held"', 'ni en los textos de confirmar'],
  [PN + 'Pedidos.tsx', 'l: x.pago && tieneCobros(c) ? E2(`Aceptar y cobrar', 'l: x.pago ? E2(`Aceptar y cobrar', 'ni en los textos de confirmar'],
  [PN + 'Cocina.tsx', 't: !tieneCobros(c) ? E2("El cliente recibe el aviso', 't: false ? E2("El cliente recibe el aviso', 'ni en los textos de confirmar'],
);
const CP = PN + 'Citas.tsx', AC = 'apps/web/lib/ayuda-cita.ts', CN = 'apps/web/lib/citas-negocio.ts';
casos.push(
  [PG, 'sinCob(citaVe, SC.citaSinCobros)', 'citaVe', 'la cita llega al navegador'],
  [PG, 'sinCob(await planesNegocio(d.id), SC.planesSinCobros)', 'await planesNegocio(d.id)', 'planesNegocio llega al navegador'],
  [SC, 'if (x.silla?.mia) return x;', '', 'quien renta su silla ve el suyo'],
  [SC, 'pago: "nodicho", devuelto: 0, falto', 'devuelto: 0, falto', 'una cita viaja sin lo del cobro'],
  [SC, 'liberado: 0, pagos: [], recibo: null,', 'liberado: 0,', 'una cita viaja sin lo del cobro'],
  [SC, 'x.tl.filter((e) => !e.cobro || e.sin)', 'x.tl.filter(() => true)', 'una cita viaja sin lo del cobro'],
  ['apps/web/lib/citas-panel.ts', '...(pasoDelCobro(e.kind, e.note) ? {', '...(false ? {', 'si habla del cobro'],
  [SC, 'cobro: { ...PLAN_SIN_COBRO, st: p.st }, cobros: 0, fallos: 0,', 'cobro: { ...PLAN_SIN_COBRO, st: p.st },', 'los planes viajan sin sus cobros'],
  [SC, '...p, cobro: { ...PLAN_SIN_COBRO, st: p.st },', '...p,', 'los planes viajan sin sus cobros'],
  [SC, '...("mes" in a ? { mes: null } : {}), ', '', 'sin lo devolvible'],
  [SC, 'detenido: false, vuelve: false }', 'detenido: false }', 'una cita viaja sin lo del cobro'],
  [SC, 'tope: null, mas: x.est.mas && { sube: x.est.mas.sube, retiene: 0 }', 'mas: x.est.mas && { ...x.est.mas, retiene: 0 }', 'una cita viaja sin lo del cobro'],
  [CN, 'if (!pagar) Object.assign(m, { vuelve: 0, retenido: 0, banco: false });', '', 'no dice cuánto vuelve'],
  ['apps/web/lib/panel.ts', '(citasTap || (!m.sale && !pay))', 'citasTap', 'solo le falte una devolución'],
  [AC, '=> !!mes || (!!p && p.status !== "failed");', '=> !!p && p.status !== "failed";', 'con la misma pregunta'],
  [CP, 'if (x.cobro.fijos || !tieneCobros(c)) return "";', 'if (x.cobro.fijos) return "";', 'cómo va el depósito'],
  [SC, '{ devolvible: 0, banco: null, tarjeta: null, tope: 0, retenido: 0 }', '{ devolvible: 0 }', 'sin lo devolvible'],
  [CN, 'banco: pagar && banco }', 'banco }', 'no dice cuánto vuelve'],
  [AC, 'if (!pagar && pideCobros(h, dec, hayCobro(p, mes)))', 'if (false)', 'con la misma pregunta'],
  [CP, 'v: !veCobro(c, x) ? money(x.dep) :', 'v:', 'cómo va el depósito'],
  [CP, '!(k !== "no" && pideC[k])', 'true', 'cómo va el depósito'],
);
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
