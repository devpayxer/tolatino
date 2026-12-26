/* citaDelNegocioConfirmada (23 dic, Citas · salidas, B-2; dinero y permisos) · Lo que hace el negocio con una cita confirmada que no empezó (lib/citas-negocio.ts):
   1. Cancelarla devuelve TODO lo pagado (deberDevolucion y saldar, con la llave de esa cita y a nombre del negocio), y con dinero de por medio pide además el permiso de Cobros.
   2. Pasarla exige que la otra persona reciba citas, haga el servicio, trabaje y esté libre a esa hora y, en Doctores y Profesionales, su licencia verificada y sin vencer; una silla
      rentada con su depósito no se pasa. Se vuelve a mirar dentro del candado.
   3. Una sola propuesta abierta por cita, de cualquiera de los dos lados: la miran los tres que proponen.
      La del negocio la guarda una sola función (citas-salidas › abrirPropuesta), con el plazo del cliente de Configuración y nunca después de la hora propuesta, de la cita confirmada ni, con el
      depósito retenido, de lo que vive la retención (23 dic: cita_tope_envio, 0596).
      Retirarla cierra solo la del negocio, solo si nadie la contestó. En una solicitud nueva no se retira: «No puedo» la cierra y suelta la retención, en el mismo candado.
   4. Las cuatro acciones van dentro del candado del negocio y con la cita bloqueada, la vista no escribe, y el panel entra con «ord» y deja auditoría.
   Al revés: pruebas/alreves/alrevesCitaDelNegocio.cjs. Lo que pasa de verdad: pruebas/e2e/cita-negocio-salidas.cjs. */
export const NOMBRE = "citaDelNegocioConfirmada";
export function citaDelNegocioConfirmada({ existsSync, falla, sinComent }) {
  const lee = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const L = "apps/web/lib/", F = `${L}citas-negocio.ts`, S = lee(F), A = lee("apps/web/app/panel/acciones-citas.ts");
  const mal = (f, m) => falla(NOMBRE, f, 0, m);
  /* El cuerpo de una función, hasta la siguiente. */
  const de = (T, n) => { const i = T.search(new RegExp(`function ${n}\\b`)); if (i < 0) return ""; const r = T.slice(i + 9), j = r.search(/(?:export )?(?:async )?function \w+/); return j < 0 ? r : r.slice(0, j); };
  const orden = (T, ...X) => { let k = -1; return X.every((x) => { const n = T.indexOf(x, k + 1); if (n < 0) return false; k = n; return true; }); };
  const P = de(S, "pasarCita"), Q = de(S, "aQuien") + de(S, "libresPara") + de(S, "pueden") + de(S, "leerEquipo"), H = de(S, "proponerHora"), G = de(S, "agenda"), C = de(S, "cancelarCitaNegocio"), V = de(S, "salidasNegocio"), T0 = de(S, "retirarHora"), SF = `${L}citas-salidas.ts`, AB = de(lee(SF), "abrirPropuesta");
  if (!P || !de(S, "aQuien") || !H || !G || !C || !V || !T0 || !AB) return mal(F, "faltan las acciones del negocio sobre una cita confirmada (pasar, proponer, retirar, cancelar y su vista)");

  if (!C.includes("if (conDinero(o) && pagar !== true) return SIN_COBROS;") || !orden(C, "conDinero(o)", "status = 'cancelled'")) mal(F, "cancelar una cita con dinero de por medio pide el permiso de Cobros, antes de cambiarla");
  if (!/const conDinero = \(o: Pick<Op, "pay" \| "amount" \| "dep" \| "refunded">\) => o\.pay === "held" \|\| \(\(o\.pay === "captured" \|\| o\.pay === "partially_refunded"\) &&/.test(S)) mal(F, "«con dinero» cuenta lo retenido y lo cobrado sin devolver");
  if (!orden(C, "status = 'cancelled'", 'deuda = await deberDevolucion(c, { opId: o.id, razon: "negocio", actorId });', "if (!r.ok) return r;", "await saldar(deuda!)") || !/negocio: +\{ vuelve: true, llave: "cbx-"/.test(lee(`${L}cita-razones.ts`)) || !lee(SF).includes('por: x.razon === "negocio" ? "business" : "policy"')) mal(F, "si cancela el negocio se devuelve todo lo pagado (escrito al cancelar, saldado después de guardar, con la llave de esa cita y a su nombre)");
  if (/alCancelar\(|\bcxh\b/.test(C)) mal(F, "la devolución del negocio no depende de si es tarde");
  if (!/mot\.length < 4\) return no\(/.test(C)) mal(F, "el negocio cancela con un motivo");

  if (!Q.includes("p.recibe && p.id !== o.mid") || !Q.includes("from staff_services s") || !Q.includes("L.filter((p) => hacen.some((h) => h.id === p.id && h.si))")) mal(F, "se pasa solo a quien recibe citas y hace ese servicio");
  if (!de(S, "aQuien").includes("libresPara(E, o, relevo)") || !de(S, "libresPara").includes("pueden(E, o)") || !Q.includes("trabaja(x, p, i, m, o.dur)") || !Q.includes("m < z.e && z.s < m + o.dur + o.buf")) mal(F, "se pasa solo a quien trabaja a esa hora y la tiene libre con su margen");
  if (!/rubro === "salud" \|\| o\.det\?\.rubro === "pro"/.test(Q) || !Q.includes("l.member_id is not null and l.status = 'valid' and licencia_vale(l.id, (d.ymd::date + time '12:00') at time zone $3)") || !Q.includes("L.filter((p) => E.lic.some((l) => l.id === p.id && l.ymd === o.ymd))")) mal(F, "en Doctores y Profesionales se pasa solo a quien tiene su licencia verificada y sin vencer");
  if (!/sillas && pagada && de === "renter"\) return nadie\(/.test(Q) || !Q.includes('!(sillas && pagada && p.kind === "renter")')) mal(F, "una cita con depósito no entra ni sale de una silla rentada");
  if (!orden(P, "await aQuien(c, o)", "sigueLibre(c, o, o.ymd, hm2m(o.hm), a)", "cambiarPersona(c,")) mal(F, "antes de pasarla se vuelve a mirar a la persona dentro del candado");

  if (![Q, G].every((x) => x.includes("await propuestaAbierta(c, o.id)")) || !orden(H, "await agenda(c, o)", "await abrirPropuesta(c,")) mal(F, "una cita tiene una sola propuesta abierta: se mira antes de proponer y de pasarla");
  for (const f of ["visitas-cambio.ts", "citas.ts"]) if (!/await propuestaAbierta\(c, /.test(lee(L + f))) mal(L + f, "una cita tiene una sola propuesta abierta: el cliente también la mira antes de pedir un cambio");
  if (!/insert into change_proposals[^`]*'business', least\(now\(\) \+ make_interval\(hours => \$\{cfgSql\("cita_prop_h"\)\}\), \(\$4::date \+ make_interval\(mins => \$5::int\)\) at time zone \$6, case when o\.status = 'pending' and exists \(select 1 from payments p where p\.operation_id = o\.id and p\.kind = 'deposit' and p\.status = 'held'\) then cita_tope_envio\(o\.sent_at\) end, case when o\.status = 'confirmed' and o\.scheduled_at > now\(\) then o\.scheduled_at end\)/.test(AB)) mal(SF, "la propuesta del negocio vence sola, en el plazo del cliente y nunca después de la hora propuesta, de la hora de la cita ni de lo que vive la retención");
  for (const f of ["citas-negocio.ts", "citas-flujo.ts", "citas.ts", "visitas-cambio.ts"]) if (/insert into change_proposals[^`]*'business'/.test(lee(L + f))) mal(L + f, "la hora que propone el negocio la guarda solo abrirPropuesta (citas-salidas.ts): un solo plazo para todas");
  if (!orden(de(lee(`${L}citas-flujo.ts`), "citaPaso"), 'paso === "otra"', "await abrirPropuesta(c,", "status = 'change_proposed'")) mal(`${L}citas-flujo.ts`, "«Otra hora» en una solicitud nueva usa el mismo plazo (abrirPropuesta)");
  if (!orden(de(lee(`${L}citas-flujo.ts`), "citaPaso"), "pg_advisory_xact_lock(hashtext('cita:' || $1))", 'alt = !ok && o.status === "change_proposed"', 'if (o.status !== "pending" && !alt) return', "if (alt) await c.query(`update change_proposals set status = 'declined'", "side = 'business' and status = 'open'", "if (!ok) await seDebe(c, { opId: o.id", "await saldar(llaveSalida(numero))")) mal(`${L}citas-flujo.ts`, "«No puedo» con otra hora propuesta va en el mismo candado, cierra esa propuesta y suelta la retención; confirmar, no");
  if (!orden(T0, "if (!proponible(o)) return YA;", "update change_proposals p set status = 'declined'", "p.side = 'business' and p.status = 'open'", "if (!p) return no(")) mal(F, "retirar cierra solo la propuesta del negocio que nadie contestó");

  // 24 dic (S-87) · Con la franja pasada y nadie allí, otra hora todavía se propone (también en camino); y cancelar vale en la casa, o con el estimado sin contestar (también en el taller), solo mientras el cliente no aprobó nada.
  if (!/const tardia = \(o: Op\) => o\.status === "confirmed" && aDom\(o\.det\) && \(!o\.detail \|\| o\.detail === "road"\) && o\.fin >= 0;/.test(S) || !S.includes("const proponible = (o: Op) => sinEmpezar(o) || tardia(o);") || !H.includes("if (!proponible(o) && !nueva) return YA;") || !/\bnueva = porContestar\(o\)[;,]/.test(H) || !S.includes('const porContestar = (o: Op) => o.status === "pending" && !o.detail;') || !G.includes("if (o.mins_to < PROPONER_MIN && !tardia(o))")) mal(F, "otra hora se propone antes de empezar o, a domicilio, desde que termina la franja si nadie llegó");
  if (!C.includes("if (!negocioCancela(o) && !deQuienSeFue) return") || !/negocioCancela = \(o: [^=]*\): boolean => o\.status === "confirmed" && \(!o\.detail \|\| o\.detail === "road" \|\| \(!o\.aprobado && \(o\.detail === "est" \|\| \(aDom\(o\.det\) && o\.detail === "in"\)\)\)\);/.test(lee(SF))) mal(F, "el negocio cancela sin empezar, en camino o, sin nada aprobado, con el estimado sin contestar o ya en la casa; con algo aprobado, no");

  for (const [n, T] of [["pasarCita", P], ["proponerHora", H], ["retirarHora", T0], ["cancelarCitaNegocio", C]]) if (!orden(T, "txAuditada(alGuardar", "pg_advisory_xact_lock(hashtext('cita:' || $1))", "citaDelNegocio(c, negocio, numero, true)")) mal(F, `${n} trabaja dentro del candado del negocio y con la cita bloqueada`);
  if (!V.includes("|| soloLectura()) return null;") || /\b(?:update|insert into|delete from)\b/.test(V + G + Q)) mal(F, "la vista del panel no escribe, y al equipo que solo mira no le ofrece nada");
  if (/\b(?:update|insert into) payments\b/.test(S)) mal(F, "el dinero se mueve por sus puertas, nunca a mano");
  for (const [n, x] of [["citaPasar", "cita.pasar"], ["citaProponer", "cita.proponer"], ["citaRetirar", "cita.retirar"], ["citaCancelar", "cita.cancelar"]]) { const T = de(A, n); if (!orden(T, "await entrar(id)", "if (!a) return", `auditar(c, a, "${x}"`)) mal("apps/web/app/panel/acciones-citas.ts", `${n} pide el permiso de citas y deja su rastro en la auditoría`); }
  if (!/cancelarCitaNegocio\([^;]*!!\(await accesoPanel\(id, "pay"\)\)/.test(de(A, "citaCancelar"))) mal("apps/web/app/panel/acciones-citas.ts", "cancelar dice si quien toca tiene el permiso de Cobros");
}
