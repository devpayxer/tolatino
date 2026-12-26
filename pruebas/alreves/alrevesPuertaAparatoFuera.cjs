// Prueba al revés de puertaAparatoFuera (25 dic, Seguridad · S-147; guardianes/fragmentos/puerta-aparato-fuera.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/puerta-aparato-fuera.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puertaAparatoFuera', W = 'apps/web/', AP = W + 'lib/puerta-aparatos.ts', EV = W + 'lib/evt.ts', AE = W + 'app/panel/acciones-eventos.ts', AN = W + 'app/panel/acciones-noche.ts',
  PG = W + 'app/panel/[id]/[[...r]]/page.tsx', EP = W + 'app/panel/EventosPanel.tsx', NR = W + 'app/panel/NocheReservas.tsx', PP = W + 'app/panel/EventosPuerta.tsx', PA = W + 'app/admin/PuertaAdmin.tsx', ES = W + 'app/panel/EventosSeries.tsx';
const ENTRA = 'se cambia un evento publicado', OFRECE = 'la pantalla ofrece lo que no se va a guardar', NIEGA = 'se hace desde un aparato que está fuera', BAJA = '  const baja = await dadoDeBaja(a.negocio.id, a.yo.id); if (baja) return respuestaSegunCobros(a, r2(baja)); // S-147\n';
const sinBaja = (n) => { const t = fs.readFileSync(path.join(R, AN), 'utf8'), i = t.indexOf(`export async function ${n}(`), j = t.indexOf(BAJA, i); return [t.slice(i, j + BAJA.length), t.slice(i, j)]; };
const APE = W + 'app/panel/acciones-patrocinio-evento.ts', EC0 = W + 'lib/evt-comun.ts', LINEA = '  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147\n';
const trozo = (f, n) => { const t = fs.readFileSync(path.join(R, f), 'utf8'), i = t.indexOf(`async function ${n}(`), j = t.indexOf(LINEA, i); return i < 0 || j < 0 ? ['', ''] : [t.slice(i, j), t.slice(j + LINEA.length).split('\n')[0]]; };
const sin = (f, n) => { const [a] = trozo(f, n); return [a + LINEA, a]; }, tarde = (f, n) => { const [a, sig] = trozo(f, n); return [a + LINEA + sig + '\n', a + sig + '\n' + LINEA]; };
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [AE, 'puertaFija: await puertaFija(a) }', 'puertaFija: null }', 'no mira desde qué aparato'],
  [EV, 'if (e && vivo && o.puertaFija) {', 'if (e && !vivo && o.puertaFija) {', ENTRA],
  [EV, 'o.puertaFija === "todo" && (cambiosQueImportan(antes, d).length || (d.entrada', 'o.puertaFija === "todo" && ((d.entrada', ENTRA],
  [EV, '(d.entrada !== "tickets" && d.cupo !== e.rsvp_capacity) || cuantasFechas', 'cuantasFechas', ENTRA],
  [EV, ' || cuantasFechas(d, x.b.hoy) !== cuantasFechas(antes, x.b.hoy))) return no(', ')) return no(', ENTRA],
  [EV, 'd.rep.n, d.dia,', '', ENTRA],
  [EV, 'e.pending_status === "review" && !org.verificado ? e.pending', 'e.pending ? e.pending', ENTRA],
  [EV, 'e.pending_status === "review" && !org.verificado ?', 'e.pending_status === "review" ?', ENTRA],
  [EV, 'd.pideId = e.id_required; d.cupo', 'd.cupo', ENTRA],
  [EV, 'contar: e.door_count, hasta: e.sales_until, ', 'contar: e.door_count, ', ENTRA],
  [EV, '(!o.puertaFija || espera)', 'true', 'se borra el cambio devuelto'],
  [EV, 'if (o.puertaFija === "todo" && o.enviar && !vivo &&', 'if (false && o.puertaFija && o.enviar && !vivo &&', 'se enciende Eventos mandando un borrador'],
  [EV, '{ enviar: true, puertaFija }', '{ enviar: true }', 'se enciende Eventos mandando un borrador'],
  [AE, 'String(id), await puertaFija(a), (c, g)', 'String(id), null, (c, g)', 'se enciende Eventos mandando un borrador'],
  [W + 'app/(app)/eventos/publicar/acciones.ts', 'puertaFija: (await noDesdeFuera(a.negocio.id, a.yo.id)) ? "todo" : null', 'puertaFija: null', 'guarda un evento ya creado'],
  [EC0, 'dh: HorarioDia[] | null; dcap: number;', 'dh: HorarioDia[] | null; dcap: number; reserva: number;', 'sin decidir si se cambian desde fuera de la puerta: reserva'],
  [EC0, '"h0", "h1", "puertas", "donde"', '"h1", "puertas", "donde"', 'h0 ya no cuenta como cambio que importa'],
  // El dueño sin llave: lo que decide quién entra sigue quieto.
  [EV, 'd.edad !== (espera?.edad ?? e.min_age) || ', '', ENTRA],
  [EV, 'd.entrada !== (espera?.entrada ?? e.entry) || ', '', ENTRA],
  [EV, ' || d.dcap !== (espera?.dcap ?? e.day_cap)', '', ENTRA],
  [EV, ' || cuantos(d.boletos, d.mesas) !== cuantos(espera?.boletos ?? e.tickets_cfg, espera?.mesas ?? e.tables_cfg)', '', ENTRA],
  [EV, '\n          || cuantasFechas(d, x.b.hoy) !== cuantasFechas(antes, x.b.hoy)', '', ENTRA],
  [ES, ' || (sk && !!c.evt?.puertaFuera)', '', OFRECE],
  [EP, '...(fija ? [cuanto(E2("DURACIÓN"', '...(false ? [cuanto(E2("DURACIÓN"', OFRECE],
  [EV, '[x.id, x.cap, x.dy ?? null, !!x.off]', '[x.id]', ENTRA],
  [EP, 'fija ? cuanto(E2("CUÁNTOS", "HOW MANY"), String(t.cap)) : numC(', 'numC(', OFRECE],
  [EP, 'if (d.span > 1 && fija) out.push(cuanto(', 'if (false) out.push(cuanto(', OFRECE],
  [EP, '.filter((v) => !fija || v === d.entrada)', '', OFRECE],
  [EP, 'F.ages.filter((a) => !fija || a === d.edad)', 'F.ages', OFRECE],
  [EP, '  if (fija) out.push(porFija);\n', '', OFRECE],
  // Cada acción, sin su comprobación.
  ...['evtModulo', 'evtCodigoCrear', 'evtCodigoCambiar', 'evtReenviar', 'evtQuitarCortesia', 'evtDevolver', 'evtAvisarLista', 'evtPausar', 'evtMover', 'evtCancelar', 'evtAvisar', 'evtSaltar', 'evtArtista'].map((n) => [AE, ...sin(AE, n), `${n}: ${NIEGA}`]),
  ...['pevComprar', 'pevAvisame', 'pevRenovarSolo', 'pevAceptarPrecio', 'pevTerminar'].map((n) => [APE, ...sin(APE, n), `${n}: ${NIEGA}`]),
  ...['nocheGuardar', 'nocheFila', 'nocheResponder', 'nocheCancelarNeg'].map((n) => [AN, ...sin(AN, n), `${n}: ${NIEGA}`]),
  [AN, ...sin(AN, 'hacer'), 'el programa de la noche ' + NIEGA],
  // Una acción nueva, en cada archivo.
  [AE, 'export async function evtPausar(', 'export async function evtNueva(negocio: string): Promise<Res> {\n  const a = await entrar(negocio);\n  if (!a) return SIN_ACCESO;\n  return { ok: true };\n}\nexport async function evtPausar(', `evtNueva: ${NIEGA}`],
  [APE, 'export async function pevTerminar(', 'export async function pevNueva(id: string, evento: string): Promise<Res> {\n  const a = await entrar(id, evento);\n  if (!a) return SIN_ACCESO;\n  return { ok: true };\n}\nexport async function pevTerminar(', `pevNueva: ${NIEGA}`],
  [AN, 'export async function nocheCancelarNeg(', 'export async function nocheNueva(id: string): Promise<Res> {\n  const a = await entrar(id); if (!a) return SIN_ACCESO;\n  return { ok: true };\n}\nexport async function nocheCancelarNeg(', `nocheNueva: ${NIEGA}`],
  [AN, 'export async function nocheCancelarNeg(', 'export const nocheOtra = async (id: string): Promise<Res> => ((await entrar(id)) ? { ok: true } : SIN_ACCESO);\nexport async function nocheCancelarNeg(', 'nocheOtra: una acción se exporta como función'],
  // La comprobación, floja o tarde.
  [AE, ...tarde(AE, 'evtMover'), `evtMover: ${NIEGA}`],
  [AE, 'const f = await noDesdeFuera(a.negocio.id, a.yo.id);', 'const f = null as Awaited<ReturnType<typeof noDesdeFuera>>;', 'cerradaAqui ya no mira el aparato'],
  [AN, 'const f = await noDesdeFuera(a.negocio.id, a.yo.id, true);', 'const f = await noDesdeFuera(a.negocio.id, a.yo.id);', 'cerradaAqui ya no mira el aparato'],
  [AP, 'if (noche || !(await llaveVale(userId, negocio, true))) return null;', 'return null;', 'quién queda cerrado cambió'],
  [AP, 'if (noche || !(await llaveVale(userId, negocio, true))) return null;', '', 'quién queda cerrado cambió'],
  [AP, "  if (noche && !(await dadoDeBaja(negocio, userId))) return null;\n", '  if (noche) return null;\n', 'quién queda cerrado cambió'],
  [AP, 'viaja ? await (await import("./llaves/config")).llavesEncendidas() : ', '', 'depende de la dirección que dice la petición'],
  [W + 'app/panel/acciones-puerta.ts', '    if (solo) throw new SinNinguno(solo);\n', '', 'su único teléfono'],
  [AE, '? "todo" : (await desdeFuera(a.negocio.id, a.yo.id)) ? "quien" : null', '? "todo" : null', 'no mira desde qué aparato'],
  [AE, 'const fuera = saltar ? null : await', 'const fuera = !saltar ? null : await', 'se vuelve a abrir una fecha saltada'],
  [W + 'app/panel/acciones-equipo.ts', 'export async function equipoInvitar(', 'export async function equipoPausa(n: string, e: string) { const L = await import("@/lib/evt-cambios"); return L.pausarVenta({ n } as never, e, true, async () => undefined); }\nexport async function equipoInvitar(', 'pausarVenta se llama fuera de sus acciones'],
  // Las pantallas.
  [ES, 'f.empezo || !!c.evt?.puertaCierra || ', 'f.empezo || ', OFRECE],
  [ES, '!x.empezo && !c.evt?.puertaCierra) {', '!x.empezo) {', OFRECE],
  [W + 'app/panel/EventosCambios.tsx', '  if (X.puertaCierra) { out.push(notaFuera(c)); return out; }', '', OFRECE],
  [EP, '...(X.puertaCierra ? {} : { tgOn: X.mod.on, onTg:', '...(false ? {} : { tgOn: X.mod.on, onTg:', OFRECE],
  [EP, '  if (X.puertaCierra) return out;', '', OFRECE],
  [EP, 'publico && X.cobra && !X.puertaCierra &&', 'publico && X.cobra &&', OFRECE],
  [EP, 'if (cerrada) out.splice(', 'if (false) out.splice(', OFRECE],
  [EP, 'F.ages.length > 1 && !cerrada', 'F.ages.length > 1', OFRECE],
  [EP, '(noSale ? e0.vivo : e0.d)', 'e0.d', OFRECE],
  [W + 'app/panel/Noche.tsx', '  if (c.noc?.baja) return { blocks: [...out, notaBaja(', '  if (false) return { blocks: [...out, notaBaja(', OFRECE],
  [W + 'app/panel/Panel.tsx', '!c.svc.noche.porFecha && !c.noc?.baja)', '!c.svc.noche.porFecha)', OFRECE],
  [NR, '  if (c.noc?.baja) out.push(notaBaja(c, c.noc.baja)); // desde aquí no se confirma ni se cancela\n', '', 'no sabe por qué no ve la noche'],
  [NR, 'if (x.st === "pending" && !c.noc?.baja) {', 'if (x.st === "pending") {', 'no sabe por qué no ve la noche'],
  [NR, '!lista && !x.llego && !c.noc?.baja) {', '!lista && !x.llego) {', 'no sabe por qué no ve la noche'],
  [AP, '  if (e === "ok") return null;\n  if (e === "revocado") return { ...no("Este teléfono', '  if (e !== "revocado") return null;\n  if (e === "revocado") return { ...no("Este teléfono', 'se entra desde otro sin aprobar'],
  [AP, '  if ((await c.query(`select 1 from businesses where id = $1 and owner_user_id = $2::uuid`, [negocio, userId])).rowCount) return null;\n', '', 'se cierra a quien no toca'],
  [AP, "\n  or (equipo_hoy_puede($1, $2::uuid, '{ord}') and exists (select 1 from businesses b where b.id = $1 and b.category_id = 'NEG-NOCHE'))", '', 'sin poder pedir permiso'],
  [AP, " and b.category_id = 'NEG-NOCHE' and 'ord' = any(m.partes)", ' and false', 'sin poder pedir permiso'],
  [AP, "and o.que = 'revocado' order by", 'order by', 'no sabe que esa persona tiene otro de baja'],
  [PP, 'conOtro(E2, es, x.otroDeBaja)', 'conOtro(E2, es, null)', 'no sabe que esa persona tiene otro de baja'],
  [PA, 'x.otroDeBaja && E2(', 'null && E2(', 'no sabe que esa persona tiene otro de baja'],
  ...['nocheMarcar', 'nocheAdelantar', 'nocheDeshacer', 'nocheAclarar'].map((n) => [AN, ...sinBaja(n), `${n}: el teléfono dado de baja marca`]),
  [AN, 'export async function nocheCancelarNeg(', 'export async function nocheEntro(id: string, numero: string): Promise<Res> {\n  const a = await entrar(id); if (!a) return SIN_ACCESO;\n  return r2(await marcarNoche(a.negocio.id, numero, "llegaron", a.yo.id));\n}\nexport async function nocheCancelarNeg(', 'nocheEntro: el teléfono dado de baja marca'],
  [PG, '{ ...hoyN, dudas: [], mesas: [], lista: [] }', '{ ...hoyN, mesas: [] }', 'le llega quién va esta noche'],
  [PG, 'baja && detN && detN.st !== "pending" && detN.st !== "change_proposed" ? null : detN', 'detN', 'le llega quién va esta noche'],
  [NR, '  if (c.noc?.baja) out.push(notaBaja(c, c.noc.baja));\n', '', 'no sabe por qué no ve la noche'],
  [NR, '    ...ayudaCita(c, (c.ruta.det ?? "").slice(6)', '    ...[].concat(c, (c.ruta.det ?? "").slice(6)', 'la ayuda que espera respuesta no se contesta'],
  [W + 'app/(app)/noche/[num]/acciones.ts', 'aclararNoche({ usuario: u.id }', 'aclararNoche({ negocio: u.id }', 'fuera de acciones-noche.ts'],
  [W + 'app/(app)/eventos/publicar/acciones.ts', 'negocio: a.negocio.id }, null, d,', 'negocio: a.negocio.id }, String(d), d,', 'guarda un evento ya creado'],
  [PG, 'telefonos: fuera ? [] : await', 'telefonos: await', 'le llegan los teléfonos de la puerta'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = a ? orig.split(a).length - 1 : 0;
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
