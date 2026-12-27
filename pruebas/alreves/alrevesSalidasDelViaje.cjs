// Prueba al revés de salidasDelViaje (23 dic, Transporte TR-1; guardianes/fragmentos/salidas-del-viaje.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y
// al final todo queda limpio. Un caso con texto original null crea el archivo y después lo quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'salidasDelViaje', L = 'apps/web/lib/', S = L + 'viajes-salidas.ts', V = L + 'viajes.ts', C = L + 'viajes-cambios.ts', RD = L + 'viajes-cambio-leer.ts', A = L + 'admin-viajes.ts', E = L + 'envios.ts', B = L + 'barrido.ts', P = L + 'puede-cancelar.ts', AC = 'apps/web/app/admin/acciones-viajes-equipo.ts';
// [archivo, texto a cambiar (una vez) o null, por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  [C, "if (x.cents != null && pagar !== true) return SIN_COBROS;", "", 'bajar el precio sin «Cobros»', 'bajar el precio pide «Cobros»'],
  ['apps/web/app/panel/acciones-viajes.ts', 'motivo: String(x?.motivo ?? "") }, a.yo.id, !!(await accesoPanel(id, "pay")))));', 'motivo: String(x?.motivo ?? "") }, a.yo.id, true)));', 'la acción no mira el permiso', 'bajar el precio pide «Cobros»'],
  [S, "and (not $5::boolean or not ${MARCADO_SQL})`", "`", 'cancela lo que ya salió', 'cancelarEntero: solo lo que sigue confirmado'],
  [S, "JSON.stringify({ cobroMitad: 0,", "JSON.stringify({", 'queda anotada la mitad', 'no se cobra la mitad'],
  [S, "set seats_booked = greatest(0, seats_booked - $2)", "set seats_booked = seats_booked", 'los asientos no vuelven', 'los asientos vuelven'],
  [S, "update help_requests set status = 'resolved'", "update help_requests set status = 'open'", 'el reclamo queda abierto', 'el reclamo abierto se cierra'],
  [S, " and reason in ('nollego', 'tarde', 'cobro')", "", 'cancelar tapa un reporte de seguridad', 'solo se cierran los reclamos de dinero'],
  [S, "idem: `${VUELVE[razon].llave}-${numero}`", "idem: `${VUELVE[razon].llave}-${numero}-${Date.now()}`", 'una llave distinta cada vez', 'devolverEntero: vuelve todo'],
  [S, 'if (d.e !== "cobrada") return d;', 'return d;', 'ya cobrado al soltar', 'si al soltar ya estaba cobrado'],
  [S, "when 'negocio' then 'vbx-'", "when 'negocio' then 'vsx-'", 'el barrido usa otra llave', 'con otra llave («negocio»)'],
  [S, "o.cancel_reason in ('no_llego', ", "o.cancel_reason in (", 'el barrido no mira una razón', 'con otra llave («no_llego»)'],
  [L + 'alreves-viaje.ts', null, 'export const idem = (n: string) => `vax-${n}`;\n', 'otra devolución entera', 'la pide solo devolverEntero'],
  [L + 'alreves-viaje.ts', null, 'import { viajeEquipo } from "./admin-viajes";\nexport const x = (s: never) => viajeEquipo(s, { numero: "", que: "cancelar", motivo: "" });\n', 'otro llama a la del equipo', 'viajeEquipo solo se llama'],
  [S, 'vencio ? "no_llego" : o.hours_to >= 24', 'o.hours_to < 24 && !o.gracia ? "tarde" : vencio ? "no_llego" : o.hours_to >= 24', 'tarde antes que no llegó', 'el orden de las razones'],
  [S, 'mitad: razon === "tarde" && o.tot > 0', 'mitad: razon !== "a_tiempo" && o.tot > 0', 'la mitad si no llegó', 'la mitad solo si es tarde'],
  [S, '(conf && !o.marcado && (!equipo || o.se_fue))', 'conf', 'se cancela después de salir', 'con «Salió» o pasado el rato'],
  [S, 'o.tarde_min >= o.espera_min', 'o.tarde_min >= 0', 'no llegó en el primer minuto', 'solo pasada su espera'],
  [V, 'const s = alCancelarViaje(o);', 'const s = { ...alCancelarViaje(o) };', 'la acción con otra cuenta', 'sale de alCancelarViaje'],
  [P, 'x.salida.puede', 'x.viva', 'la pantalla con otra cuenta', 'sale de alCancelarViaje'],
  [V, 'const v = cargoVisto(visto, cargo);', 'const v = cargoVisto(cargo, cargo);', 'cobra más de lo que vio', 'más de lo que se le dijo'],
  ['apps/web/lib/monto-visto.ts', '(visto as number) >= cargo)', '(visto as number) >= 0)', 'la cuenta común deja pasar cualquier monto', 'más de lo que se le dijo'],
  [V, 'if (que === "nollego" && s.noLlego === "equipo") {', 'if (que === "nollego" && s.noLlego === null) {', 'marcó «Salió» y vuelve solo', 'espera, o lo ve el equipo'],
  [V, 'razon, sinMarcar: true,', 'razon, sinMarcar: false,', 'marcó en ese instante', 'si el negocio marcó en ese instante'],
  [S, "($2::text = 'admin' or details->>'k' is distinct from 'caja')", "true", 'la caja se cierra sola', 'la caja solo la cierra una persona'],
  [S, "cfgSql(\"viaje_cierre_h\"))} and ${SIN_AYUDA}\n", "cfgSql(\"viaje_cierre_h\"))}\n", 'se cierra con la ayuda abierta', 'ni con una ayuda abierta'],
  [S, "p.operation_id = o.id and r.status = 'pending')`", "p.operation_id = o.id and false)`", 'se cierra con el dinero en camino', 'no mientras una devolución está en camino'],
  [S, '${POR_CERRAR} for update of o`', "o.status = 'confirmed' for update of o`", 'no se mira otra vez', 'mira otra vez con la fila tomada'],
  [S, 'por: "policy", seQueda: x.queda', 'por: "policy"', 'el resto de una tarde se lleva la mitad del negocio', 'restoTarde'],
  [S, "      and not exists (select 1 from money_alert_notes n where n.alert_id = a.id)\n", '', 'pisa a quien del equipo ya la tomó', 'restoTarde'],
  [S, 'if (o.vuelto) { await cancelarEntero(', 'if (o.vuelto) { await cerrarViaje(', 'devuelto entero y «Llegaste»', 'si ya volvió todo no se cierra como hecho'],
  [B, 'viajesSalidas', 'viajesNada', 'nadie corre el barrido', 'el barrido corre las salidas'],
  [E, "respond_by = least(now() + interval '48 hours', scheduled_at)", "respond_by = now() + interval '48 hours'", 'el precio pasa de su fecha', 'el precio de una mudanza vale'],
  [E, "least(now() + interval '48 hours', o.scheduled_at)", "now() + interval '48 hours'", 'el precio escrito pasa de su fecha', 'el precio de una mudanza vale'],
  [C, 'cents < 100 || cents >= o.tot) return no(', 'cents < 100) return no(', 'proponer un precio mayor', 'un precio mayor no entra'],
  [C, 'if (p.cents >= o.tot || o.pay', 'if (o.pay', 'aceptar un precio mayor', 'un precio mayor no entra'],
  [C, 'if (o.status !== "confirmed" || o.marcado || o.past) return CAMBIO;', 'if (o.status !== "confirmed") return CAMBIO;', 'cambiar lo que ya salió', 'solo lo confirmado que no ha salido'],
  [C, "o, { ymd: p.ymd, m: p.m! })) !== \"ok\"", "o, { ymd: p.ymd, m: p.m! })) === \"x\"", 'proponer una fecha sin permiso', 'la hora nueva pide su permiso'],
  [C, 'if (!p || p.id !== String(id)) return CAMBIO;', 'if (!p) return CAMBIO;', 'acepta otro cambio del que vio', 'se acepta el cambio que se vio'],
  [C, 'await soltarAsientos(c, o.id, viejo);', '', 'se queda con dos asientos', 'primero el asiento nuevo'],
  [RD, " and respond_by > now()", "", 'acepta un cambio vencido', 'un cambio vencido no se acepta'],
  [C, 'idem: `vpr-${id}`', 'idem: `vpr-${op}`', 'otra llave para la diferencia', 'vuelve la diferencia'],
  [C, "= 'vpr-' || c.id::text", "= 'vpr-' || o.id::text", 'el barrido con otra llave', 'busca la diferencia'],
  [A, 's.puede("tx", "aprobar")) return no(', 's.puede("tx", "ver")) return no(', 'cualquiera del equipo cancela', 'viajeEquipo: permiso de dinero'],
  [A, 'if (await esSuPersona(db(), s.id, o.uid)) return no(', 'if (false) return no(', 'su propio viaje', 'nunca lo suyo'],
  [A, 'if (await esSuNegocio(db(), s.id, o.bid)) return no(', 'if (false) return no(', 'el de su negocio', 'nunca lo suyo'],
  [A, '[x.numero, s.ciudadesRol]', '[x.numero, []]', 'cualquier ciudad', 'las de su rol'],
  [A, 'await auditar(c, {', 'void (async (..._x: unknown[]) => undefined)(c, {', 'sin auditoría', 'la auditoría en la misma transacción'],
  [A, 'if (x.que === "cancelar" && v.disputa) return no(', 'if (false) return no(', 'devuelve con una disputa', 'con una disputa del banco'],
  [AC, 'if (!s || !s.puede("tx", "aprobar")) return', 'if (!s) return', 'la acción sin permiso', 'la acción del equipo pide'],
  [S, "p.proposed->>'run' is not null order by 1", "p.proposed->>'run' is not null", 'los candados en cualquier orden', 'siempre en el mismo orden'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
let bien = 0;
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a !== null && orig.split(a).length !== 2) { console.log(`  ✗ «${que}»: el texto a cambiar aparece ${orig.split(a).length - 1} veces en ${f}`); continue; }
  let l; fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  try { l = correr(); } finally { if (a === null) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.find((x) => x.includes(msg));
  if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
