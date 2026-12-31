// 22 dic (Citas · dinero, D4 y D5 de docs/diseno/plan/citas-dinero-salidas.md) · Guardián citaCierraConTotal: quien pasa una cita a terminada guarda su total final, y lo hace
// por UNA función, cerrarCita (apps/web/lib/cita-cierre.ts). El fallo real: cuatro cierres ponían «done» y dejaban el total de la reserva; el estimado aprobado no estaba en él.
//   (1) nadie pasa una operación a 'done' fuera de los archivos de abajo (cada uno, otra clase de operación);  (2) en citas-flujo, solo «no llegó» y «no había nadie» ('noshow');
//   (3) cerrarCita escribe el total y el impuesto de cita_total_final en el mismo update que cierra, y solo si sigue confirmada;  (4) «entregado», «recibí» y «terminada» la usan;
//   (7) el total nunca es menos que el depósito cobrado, y las funciones que leen payments como su dueño solo las llama la app;
//   (5) Auto y Hogar no se cierran con los pasos de Belleza;  (6) cómo se pagó en persona lo escribe solo marcarPagoLocal, una vez, y no crea pagos.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesCitaCierraConTotal.cjs. Lo que pasa de verdad: pruebas/e2e/cita-total-final.cjs.
const G = "citaCierraConTotal";
export const NOMBRE = G;
const L = "apps/web/lib/", C = L + "cita-cierre.ts", F = L + "citas-flujo.ts", M = "packages/db/migrations/0582_cita_total_final.sql";
// Cierran OTRA clase de operación (pedido, mesa, fiesta, noche, viaje, renta, envío, inscripción, visita de inmueble…), o la consulta de Profesionales con su total ya escrito.
const OTRAS = ["alcohol-entrega", "apartados", "apartados-encargo", "catering-cobro" /* C-8a: un evento con comida, con su total ya acordado */, "drive-despacho", "drive-staff" /* un pedido que DoorDash no entregó */, "envios", "evento-privado", "fiestas-reservas", "fogon-cerrar" /* un pedido de una venta con fecha */, "inscripciones", "mercado", "ninos-sigue", "noche-reservas", "rentas",
  "repartidor", "reservas", "total-escrito", "viajes", "viajes-salidas", "visitas-inm"].map((x) => `${L}${x}.ts`);

export function citaCierraConTotal({ readFileSync, existsSync, falla, sinComent, archivos }) {
  for (const f of [C, F, M]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo del cierre de una cita");
  const linea = (t, i) => t.slice(0, i).split("\n").length;
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    const t = sinComent(f);
    if (!/operations/.test(t)) continue;
    // Cada consulta es un texto entre acentos graves (así se escribe el SQL en el repo): lo que va entre «set» y «where» de un update de operations.
    for (const m of t.matchAll(/update operations\b/g)) {
      const z = t.indexOf("`", m.index), q = t.slice(m.index, z < 0 ? undefined : z), set = q.split(/\bwhere\b/)[0];
      if (f !== C && /\blocal_paid(_at)?\s*=/.test(set)) falla(G, f, linea(t, m.index), "cómo se pagó una cita en persona solo lo anota marcarPagoLocal (lib/cita-cierre.ts)");
      if (f === C || OTRAS.includes(f) || !/\bstatus\s*=\s*'done'/.test(set)) continue;
      if (f === F && /status_detail\s*=\s*'noshow'/.test(set)) continue;
      falla(G, f, linea(t, m.index), "pasa una cita a terminada sin guardar su total final: se cierra con cerrarCita (lib/cita-cierre.ts)");
    }
  }
  const c = sinComent(C), flujo = sinComent(F), u = (s) => s.replace(/\s+/g, " ");
  const fn = (t, n) => { const i = t.search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : u(t.slice(i, t.indexOf("\n}", i))); };
  const ce = fn(c, "cerrarCita"), ma = fn(c, "marcarPagoLocal");
  if (!/set status = 'done', status_detail = 'done'/.test(ce) || !/\(total_cents, tax_cents\) = \(case when x\.oficio then t\.total when x\.puso then \$2::int else o\.total_cents end, case when x\.oficio then t\.tax else o\.tax_cents end\)/.test(ce) || !/cita_total_final\(x\.id\) t where/.test(ce))
    falla(G, C, 0, "cerrarCita: el total y el impuesto salen de cita_total_final en el mismo update que cierra");
  if (!/o\.kind = 'appointment' and o\.status = 'confirmed'`/.test(ce) || !/return r\.rowCount === 1;/.test(ce)) falla(G, C, 0, "cerrarCita: solo cierra una cita que sigue confirmada, una vez");
  if (/subtotal_cents\s*=/.test(c)) falla(G, C, 0, "subtotal_cents no se toca al cerrar: es la base del estimado");
  const cp = u(flujo);
  if (!/if \(d !== "ready" \|\| !\(await cerrarCita\(c, o\.id\)\)\) return ya;/.test(cp)) falla(G, F, 0, "«entregado» cierra con cerrarCita");
  if (!/o\.detail !== "ready" \|\| !\(await cerrarCita\(c, o\.id\)\)\) return ya;/.test(cp)) falla(G, F, 0, "«recibí» cierra con cerrarCita");
  if (!/if \(!\(await cerrarCita\(c, o\.id, cierre\?\.final \?\? null\)\)\) return ya;/.test(cp)) falla(G, F, 0, "«terminada» cierra con cerrarCita");
  const corte = cp.indexOf('const noTrajo = paso === "nollego" && rubro === "auto" && !aDom(o.det) && !o.det?.emer; if ((rubro === "auto" || rubro === "hogar") && !noTrajo) return no(') /* la única salida: «No llegó» en el taller (AUT-19) */, llego = cp.indexOf('if (paso === "llego")');
  if (corte < 0 || llego < 0 || corte > llego) falla(G, F, 0, "«llegó», «no llegó» y «terminada» de Belleza se rechazan en Auto y Hogar");
  if (!/\(o\.local_paid is null or \(o\.local_paid = 'unpaid' and \$2 <> 'unpaid'\)\) and cita_en_persona\(o\.id\) > 0 for update of o`/.test(ma) || ma.indexOf("for update of o") > ma.indexOf("set local_paid")) falla(G, C, 0, "marcarPagoLocal: se anota una vez; de «todavía no» se pasa a pagado, y solo si queda algo por pagar en persona");
  // 25 dic · Lo que la tarjeta no dejó cobrar al cerrar pasa a pagarse en persona: se suelta con su alerta anotada, lo repite el barrido, conserva su monto (la alerta sigue abierta) y la cierra quien anota que le pagaron.
  const ES = "apps/web/lib/estimados.ts", es = sinComent(ES), pp = fn(es, "pasarAEnPersona"), cl = fn(es, "cobrarLiquidacion");
  if (!/p\.capture_target_cents > 0 and o\.kind = 'appointment' and o\.status = 'done' and \$\{YA_NO_SE_COBRA\}/.test(pp) || !/if \(s\.e !== "liberada"\) \{ await qAcceso\(\{ sistema: "estimados" \}, `update payments set updated_at = now\(\) where id = \$1::bigint and status = 'held'`, \[p\.id\]\); continue; \}[\s\S]*set status = 'released'/.test(pp) || /set [^`]*capture_target_cents/.test(pp) || cl.indexOf("await pasarAEnPersona(opId);") < cl.indexOf("alertarNoSeCobra(") || !/\(x\) => pasarAEnPersona\(x\.op\)/.test(fn(es, "repararEstimados"))) falla(G, ES, 0, "lo que la tarjeta no dejó cobrar al cerrar la cita se queda retenido: el negocio no puede anotar que le pagaron en persona");
  if (!/if \(como !== "unpaid" && monto === falta\) \{[\s\S]*status = 'released' and capture_target_cents > 0 and failure_code in \$\{CAPTURA_TERMINAL_SQL\}[\s\S]*cerrarAlertaSola\("hold_stuck", `cobrar:\$\{p\.id\}`/.test(ma)) falla(G, C, 0, "le pagaron en persona lo que la tarjeta no dejó cobrar y la alerta del equipo se queda abierta");
  // 25 dic · «Pagado» en local_paid dice que no falta nada: con algo de la tarjeta por resolverse, o anotando solo una parte, se guarda el monto. Si no, la tarjeta se cae después y el recibo dice que se pagó todo.
  if (!/bool_or\(p\.status = 'held' and p\.capture_target_cents > 0\), false\) as viva/.test(ma) || !ma.includes('const conMonto = como !== "unpaid" && (T.viva || monto < falta); if (conMonto) await c.query(`update operations set counter_cents = counter_cents + $2::int') || !ma.includes("else await c.query(`update operations set local_paid = $2,")) falla(G, C, 0, "se anota «pagado» entero cuando todavía puede faltar lo de la tarjeta: el recibo diría que se pagó todo");
  if (/into payments|update payments|comision\(/.test(c)) falla(G, C, 0, "cómo se pagó en persona es un dato: no crea pagos ni comisión");
  const mg = u(readFileSync(M, "utf8"));
  if (!/select greatest\(coalesce\(e\.base_cents, o\.subtotal_cents\).* \+ l\.fin, cita_deposito\(o\.id\)\)::integer/.test(mg) || !/final = Math\.max\(piso, r\.base - credito \+/.test(sinComent(`${L}estimados.ts`))) falla(G, M, 0, "el total final nunca es menos que el depósito cobrado, y las dos cuentas (cita_total_final y dineroDe) ponen el mismo piso");
  for (const f of ["cita_deposito", "cita_en_persona"]) if (!mg.includes(`revoke execute on function ${f}(bigint) from public; grant execute on function ${f}(bigint) to tolatino_app;`)) falla(G, M, 0, `${f} lee payments como su dueño: solo la app la puede llamar`);
  if (!/x\.status = 'done' and x\.status_detail = 'done' and x\.details->>'rubro' in \('auto', 'hogar'\)/.test(u(readFileSync(M, "utf8")))) falla(G, M, 0, "la corrección solo toca citas de Auto y Hogar terminadas de verdad");
}
