// 23 dic (Transporte, mandato TR-1: dinero; CE, nace con su «al revés») · Guardián salidasDelViaje. Las reglas de docs/diseno/plan/transporte-tr1-dinero-salidas.md:
//   (1) y (4) cancelar algo confirmado devolviendo todo pasa por UNA función (cancelarEntero) y su dinero por otra (devolverEntero), con una llave por reserva y motivo;
//   (2), (3) y (5) si el cliente cancela, lo que pasa sale de alCancelarViaje, en la acción y en la pantalla; si el negocio marcó que salió, no vuelve solo;
//   (6) y (7) lo que nadie marcó se pregunta antes de cerrarse, y la caja no se cierra sola;
//   (8) y (9) el precio de una mudanza y el cambio de algo confirmado se aceptan por el id que se vio, dentro de su plazo; un precio mayor no entra;
//   (12) el equipo: permiso de dinero, sus ciudades, nunca lo suyo, motivo y auditoría en la misma transacción;
//   (13) el candado de la salida va antes que la fila.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesSalidasDelViaje.cjs.
const G = "salidasDelViaje";
export const NOMBRE = G;

export function salidasDelViaje({ existsSync, falla, sinComent, archivos }) {
  const L = "apps/web/lib/", S = `${L}viajes-salidas.ts`, V = `${L}viajes.ts`, C = `${L}viajes-cambios.ts`, R = `${L}viajes-cambio-leer.ts`, A = `${L}admin-viajes.ts`, E = `${L}envios.ts`, B = `${L}barrido.ts`,
    P = `${L}puede-cancelar.ts`, AY = `${L}ayuda-etapa.ts`, AC = "apps/web/app/admin/acciones-viajes-equipo.ts";
  for (const f of [S, V, C, R, A, E, B, P, AY, AC]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de las salidas de un viaje");
  const no = (f, t) => falla(G, f, 0, t), u = (t) => t.replace(/\s+/g, " ");
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`function ${n}\\(`)); if (i < 0) { no(f, `${n}: esa función no existe (el guardián nombra la de verdad)`); return ""; } return u(t.slice(i, t.indexOf("\n}", i))); };
  const orden = (t, ...x) => x.every((y, i) => t.includes(y) && (!i || t.indexOf(x[i - 1]) < t.indexOf(y)));
  const s = u(sinComent(S));

  // (1) y (4) Una sola puerta para cancelar devolviendo todo, y una para el dinero.
  const ce = fn(S, "cancelarEntero"), de = fn(S, "devolverEntero");
  if (!ce.includes("o.kind = 'trip' and o.status = 'confirmed' and (not $5::boolean or not ${MARCADO_SQL})") || !ce.includes("if (!u.rowCount) return false;")) no(S, "cancelarEntero: solo lo que sigue confirmado, una vez, y si se pide, solo sin marcar");
  if (!ce.includes("cobroMitad: 0")) no(S, "cancelarEntero: si falló el negocio no se cobra la mitad");
  if (!ce.includes("update run_seats set status = 'cancelled'") || !ce.includes("greatest(0, seats_booked - $2)")) no(S, "cancelarEntero: los asientos vuelven a la salida");
  if (!ce.includes("update help_requests set status = 'resolved'")) no(S, "cancelarEntero: el reclamo abierto se cierra, para que nadie devuelva otra vez");
  if (!ce.includes("status <> 'resolved' and reason in ('nollego', 'tarde', 'cobro')")) no(S, "cancelarEntero: solo se cierran los reclamos de dinero; un reporte de seguridad sigue con el equipo");
  const rt = s.slice(s.indexOf("const restoTarde ="));
  if (s.indexOf("const restoTarde =") < 0 || !rt.includes("(o.details->>'cobroMitad')::int > 0 and p.amount_cents - p.refunded_cents > (o.details->>'cobroMitad')::int") || !rt.includes("r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = 'vcx-' || o.number") || !rt.includes("not exists (select 1 from money_alert_notes n where n.alert_id = a.id)")
    || !s.includes("idem: `vcx-${x.number}`, por: \"policy\", seQueda: x.queda")) no(S, "restoTarde: el resto de una cancelación tarde sale con la llave de siempre, sin otra en camino, dejando la mitad del negocio y sin pisar a quien del equipo ya la tomó");
  if (!de.includes("idem: `${VUELVE[razon].llave}-${numero}`") || /seQueda/.test(de)) no(S, "devolverEntero: vuelve todo, con una llave por reserva y motivo");
  if (!/if \(d\.e !== "cobrada"\) return d;/.test(de)) no(S, "devolverEntero: si al soltar ya estaba cobrado, se devuelve");
  const llaves = [...s.matchAll(/(?!llave)\b(\w+): "(v[a-z]x)"/g)].map((m) => [m[1], m[2]]).concat([...s.matchAll(/(\w+): \{ llave: "(v[a-z]x)"/g)].map((m) => [m[1], m[2]])), sql = s.match(/const LLAVE_SQL = `([^`]*)`/)?.[1] ?? "", lista = s.match(/o\.cancel_reason in \(([^)]*)\)/)?.[1] ?? "";
  if (llaves.length !== 7) no(S, "las llaves de lo que vuelve entero cambiaron: son siete (el guardián las compara con las del barrido)");
  for (const [r, k] of llaves) if (!sql.includes(`when '${r}' then '${k}-'`) || !lista.includes(`'${r}'`)) no(S, `el barrido busca lo que faltó devolver con otra llave («${r}»): devolvería dos veces o ninguna`);
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && existsSync(x) && x !== S)) {
    const t = sinComent(f);
    if (/cancel_reason = '(?:no_llego|negocio|salida|sin_servicio|equipo)'[^`]*kind = 'trip'/.test(t.replace(/from [^`]*/g, ""))) no(f, "un viaje confirmado se cancela devolviendo todo solo con cancelarEntero");
    // Cancelar la salida entera (viajes › cancelarSalida) la pide pasajero por pasajero, con la misma llave.
    if (/`(?:vnx|vbx|vsx|vfx|vax)-/.test(f === V ? t.replace("idem: `vsx-${o.num}`", "") : t)) no(f, "la devolución entera de un viaje la pide solo devolverEntero (su llave)");
    if (/\bviajeEquipo\(/.test(t) && f !== A && f !== AC) no(f, "viajeEquipo solo se llama desde la acción del Super Admin");
  }

  // (2), (3) y (5) Qué pasa si el cliente cancela.
  const al = fn(S, "alCancelarViaje"), vc = fn(V, "viajeCliente");
  if (!al.includes('!conf ? "solicitud" : o.se_fue ? "sin_servicio" : vencio ? "no_llego" : o.hours_to >= 24 ? "a_tiempo" : o.gracia ? "gracia" : "tarde"')) no(S, "alCancelarViaje: el orden de las razones (la culpa del negocio antes que «tarde»)");
  if (!al.includes('mitad: razon === "tarde" && o.tot > 0 ? Math.floor(o.tot / 2) : 0')) no(S, "alCancelarViaje: la mitad solo si es tarde");
  if (!al.includes("equipo = vencio && (o.marcado || o.termino)") || !al.includes("(conf && !o.marcado && (!equipo || o.se_fue))")) no(S, "alCancelarViaje: con «Salió» o pasado el rato de marcarlo, no se cancela solo");
  if (!al.includes("vencio = conf && o.tarde_min >= o.espera_min")) no(S, "alCancelarViaje: «no llegó» solo pasada su espera");
  if (!vc.includes("const s = alCancelarViaje(o);") || !/salida: alCancelarViaje\(o\)/.test(sinComent(V)) || !/x\.salida\.puede/.test(sinComent(P))) no(V, "lo que pasa al cancelar sale de alCancelarViaje, en la acción y en la pantalla");
  if (!orden(vc, "const cargo = Math.min(cobra, queda); const v = cargoVisto(visto, cargo); if (!v.vale) return no(v.msg.es, v.msg.en);", "soltarAsientos(c, o.id);", "update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'") || !/export function cargoVisto[\s\S]*?Number\.isSafeInteger\(visto\) && \(visto as number\) >= cargo\) return \{ vale: true/.test(sinComent("apps/web/lib/monto-visto.ts"))) no(V, "viajeCliente: nunca se cobra más de lo que se le dijo al confirmar");
  if (!orden(vc, 's.noLlego === "espera") return no(', 's.noLlego === "equipo") {', 's.noLlego !== "cancela") return ya;', "cancelarEntero(")) no(V, "viajeCliente: «no llegó» espera, o lo ve el equipo, antes de devolver");
  if (!/cancelarEntero\(c, \{ id: o\.id, razon, sinMarcar: true,/.test(vc)) no(V, "viajeCliente: si el negocio marcó en ese instante, no se devuelve solo");

  // (6) y (7) Lo que nadie marcó.
  const cv = fn(S, "cerrarViaje");
  if (!cv.includes("status = 'confirmed' and ($2::text = 'admin' or details->>'k' is distinct from 'caja')")) no(S, "cerrarViaje: la caja solo la cierra una persona");
  if (!/const POR_CERRAR = `\$\{ABIERTO\} and o\.details->>'k' is distinct from 'caja' and \$\{FIN_SQL\} < now\(\) - \$\{HORAS\(cfgSql\("viaje_cierre_h"\)\)\} and \$\{SIN_AYUDA\}/.test(s) || !/negocio_se_fue\(o\.business_id\) or exists \([^)]*p\.kind = 'full' and p\.status = 'refunded'\) or \$\{DATO_PREG\} < now\(\)/.test(s)) no(S, "el cierre solo: nunca la caja, ni con una ayuda abierta, ni sin haber preguntado");
  if (!/r\.status = 'pending'\)`/.test(s)) no(S, "el cierre solo: no mientras una devolución está en camino");
  if (!orden(fn(S, "sinMarcar"), "candadoViaje(", "${POR_CERRAR} for update of o", 'if (o.vuelto) { await cancelarEntero(', 'razon: "sin_servicio"', "cerrarViaje(")) no(S, "sinMarcar: mira otra vez con la fila tomada; si ya volvió todo no se cierra como hecho, y si el negocio se fue, vuelve todo");
  const ba = sinComent(B);
  if (!/viajesSalidas/.test(ba) || !/viajesCambios/.test(ba)) no(B, "el barrido corre las salidas y los cambios de los viajes");

  // (8) y (9) El precio y los cambios.
  const ho = u(sinComent(E)), h48 = ho.split("interval '48 hours'").length - 1;
  if (!h48 || (ho.match(/least\(now\(\) \+ interval '48 hours', (?:o\.)?scheduled_at\)/g) ?? []).length !== h48) no(E, "el precio de una mudanza vale 48 horas o hasta su fecha, lo que llegue antes");
  const pc = fn(C, "proponerCambio"), rc = fn(C, "responderCambio"), dd = fn(C, "devolverDiferencia"), ca = fn(R, "cambioAbierto");
  if (!pc.includes("cents >= o.tot) return no(") || !rc.includes("if (p.cents >= o.tot ||")) no(C, "un precio mayor no entra por un cambio: se cobra aparte");
  if (!pc.includes('if (o.status !== "confirmed" || o.marcado || o.past) return CAMBIO;')) no(C, "proponerCambio: solo lo confirmado que no ha salido");
  // Seguridad · S-122
  if (!orden(pc, "if (x.cents != null && pagar !== true) return SIN_COBROS;", "await tx(") || !u(sinComent("apps/web/app/panel/acciones-viajes.ts")).includes('motivo: String(x?.motivo ?? "") }, a.yo.id, !!(await accesoPanel(id, "pay"))))')) no(C, "proponerCambio: bajar el precio pide «Cobros», y la acción le pasa el permiso de verdad");
  if (/update operations/.test(pc)) no(C, "proponerCambio: hasta que el cliente acepta, manda lo acordado");
  if (!pc.includes('permisoDelGuardado(c, o, { ymd: p.ymd, m: p.m! })) !== "ok"') || !rc.includes('permisoDelGuardado(c, o, { ymd: p.ymd!, m: p.m! })) !== "ok"')) no(C, "la hora nueva pide su permiso, al proponer y al aceptar");
  if (!orden(rc, "cambioAbierto(c, o.id, true)", "if (!p || p.id !== String(id)) return CAMBIO;", "if (o.marcado) return CAMBIO;", "update operations")) no(C, "responderCambio: se acepta el cambio que se vio, con su fila tomada y sin haber salido");
  if (!orden(rc, "tomarAsientos(", "soltarAsientos(c, o.id, viejo)")) no(C, "responderCambio: primero el asiento nuevo y después se suelta el viejo");
  if (!ca.includes("status = 'open' and respond_by > now()")) no(R, "cambioAbierto: un cambio vencido no se acepta");
  if (!dd.includes("idem: `vpr-${id}`") || !dd.includes("seQueda: cents")) no(C, "devolverDiferencia: vuelve la diferencia, con la llave de la propuesta");
  if (!u(sinComent(C)).includes("= 'vpr-' || c.id::text")) no(C, "el barrido busca la diferencia que faltó con la misma llave");

  // (12) El equipo.
  const eq = fn(A, "viajeEquipo");
  if (!orden(eq, 'if (!s.puede("tx", "aprobar")) return no(', "if (mot.length < 4) return no(", "o.city_id = any($2::text[])", "if (await esSuPersona(db(), s.id, o.uid)) return no(", "if (await esSuNegocio(db(), s.id, o.bid)) return no(", "candadoViaje(")) no(A, "viajeEquipo: permiso de dinero, motivo, su ciudad y nunca lo suyo, antes de tocar nada");
  if (!eq.includes("[x.numero, s.ciudadesRol]")) no(A, "viajeEquipo: las ciudades son las de su rol");
  if (!orden(eq, "cancelarEntero(c,", "auditar(c, {", "return { ok: true }; });", 'devolverEntero(o.id, x.numero, "equipo", s.id)')) no(A, "viajeEquipo: la auditoría en la misma transacción, y el dinero después de guardar");
  if (!eq.includes('if (x.que === "cancelar" && v.disputa) return no(')) no(A, "viajeEquipo: con una disputa del banco no se devuelve dos veces");
  if (!/if \(!s \|\| !s\.puede\("tx", "aprobar"\)\) return/.test(sinComent(AC))) no(AC, "la acción del equipo pide el permiso de dinero");

  // (13) El candado antes que la fila.
  if (!fn(S, "candadoViaje").includes("order by 1") || !fn(S, "candadoViaje").includes("pg_advisory_xact_lock(hashtext('salida:' || $1))")) no(S, "candadoViaje: el candado de la salida, siempre en el mismo orden");
  for (const [f, n] of [[V, "viajeCliente"], [V, "negocioCancela"], [V, "abordo"], [C, "proponerCambio"], [C, "responderCambio"]]) { const t = fn(f, n); if (!orden(t, "await candadoViaje(", "leerViaje(c,")) no(f, `${n}: primero el candado de la salida y después la fila`); }
}
