/* 1 ene · Comida, el negocio reclama una devolución al momento (docs/diseno/plan/comida-ayuda-motor.md, C1 a C6): solo quien aprueba dinero decide, nunca lo suyo; vuelve lo que de verdad costó, calculado
   aquí; el envío se anota antes de salir y sale uno; y quien pidió la ayuda no lo lee. Al revés: pruebas/alreves/alrevesReclamoDelNegocio.cjs. Prueba: pruebas/e2e/ayuda-reclamo.cjs. */
const G = "reclamoDelNegocio";
export const NOMBRE = G;
const R = "apps/web/lib/ayuda-reclamo.ts", D = "apps/web/lib/drive-dinero.ts", M = "apps/web/lib/ayuda-momento.ts", B = "apps/web/lib/barrido.ts", S = "packages/db/migrations/1515_reclamo_del_negocio.sql";
export function reclamoDelNegocio({ existsSync, falla, sinComent, ultimaFn, readFileSync }) {
  for (const f of [R, D, M, B, S]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), r = sinComent(R), de = (a, b) => r.slice(r.indexOf(a), b ? r.indexOf(b) : undefined);
  const abre = de("export async function reclamarAlMomento(", "export type ReclamoNegocio"), dec = de("export async function decidirReclamo(", "const HORAS_LLAVE"), paga = de("export async function pagarReclamo(", "const atascado =");
  if (!abre.includes("if (!i || (negocio && !i.hoy))") || !abre.includes("if (s && i.hoy)") || !abre.includes('if (!i.vivo)') || !abre.includes('if (i.st !== "done")') || !abre.includes("for update of h, i`")) no(R, "se reclama dentro del plazo, una devolución hecha, y cada quien la suya");
  if (!/if \(!s\.puede\("colas", "aprobar"\) \|\| !s\.puede\("tx", "aprobar"\) \|\| !\(s\.colas \?\? \[\]\)\.includes\("reclamo"\)\) return no\(/.test(dec)) no(R, "decide quien lleva la cola y aprueba dinero");
  if (!/if \(P\.desconocido\) return SUYO_DECIDIR;\s*if \(await esSuPersona\(c, s\.id, \.\.\.P\.cuentas\)\) return SUYO_DECIDIR;\s*if \(await esSuNegocio\(c, s\.id, \.\.\.P\.negocios\)\) return SUYO_DECIDIR;/.test(dec)) no(R, "nadie del equipo decide lo suyo ni lo de su negocio");
  if (!dec.includes('const costo = salida === "business" ? null : await costoParaElNegocio(c, k.dev);') || !dec.includes('if (salida === "doordash" && !entrega) return no(')) no(R, "vuelve lo que de verdad le costó, calculado aquí, y «DoorDash» solo si lo llevó DoorDash");
  const o = ["for update of h`", "for update of k`", "await costoParaElNegocio(", "update refund_claims set status = 'decided'", "insert into refund_claim_payouts", "await anotarReclamoDoorDash(", "await pagarReclamo(r.id)"].map((x) => dec.indexOf(x));
  if (o.some((x, i) => x < 0 || (i && x < o[i - 1]))) no(R, "solicitud, reclamo, costo, decidir, anotar el pago y, después del commit, mandarlo");
  const q = ["pg_advisory_xact_lock(hashtext('reclamo-pago:'", "values ($1::bigint, 'sent')", "if (p.horas >= H)", "await pasarela.buscarRecobroDrive(", "await pasarela.transferir("].map((x) => paga.indexOf(x));
  if (q.some((x, i) => x < 0 || (i && x < q[i - 1])) || !paga.includes("u.outcome = 'sent' and u.at < now() - make_interval(mins =>") || !paga.includes("${LISTO}")) no(R, "el envío se anota antes de salir, sale uno a la vez y, pasadas las horas de la llave, pregunta primero");
  if (!/const LISTO = `[^`]*r\.status = 'done' and not cobro_en_disputa\(r\.payment_id\)[^`]*v\.kind = 'refund_share'/.test(r)) no(R, "espera con una disputa abierta o con la parte del negocio sin cobrar");
  if (!/and \$\{AYUDA_DE_HOY\(\)\}`, \[numero, negocio\]/.test(de("export async function reclamoDelNegocio(", "export type CasoReclamo"))) no(R, "el negocio lee solo lo suyo de hoy");
  if (!sinComent(D).includes("`drive-reclamo-${x.reclamo}`")) no(D, "el gasto va con su llave propia, aparte de la de Ayuda");
  if (!/if \(x\?\.st === "failed"\) await \(await import\("\.\/ayuda-reclamo"\)\)\.reclamoDeFallida\(devolucion\);/.test(sinComent(M))) no(M, "si la devolución falla después de pagado el reclamo, lo ve el equipo de dinero");
  { const z = sinComent(`apps/web/lib/cierre-dia.ts`); if (!z.includes("z.outcome = 'done'") || !z.includes('ENTRE("x.at")') || !z.includes("tuyo: t.cob + tip - t.com - t.tax - r.dev + r.vuelve }")) no("apps/web/lib/cierre-dia.ts", "lo repuesto va aparte, el día en que se pagó, y no cambia lo tuyo"); }
  if (!sinComent(B).includes("barrerReclamos()")) no(B, "el barrido manda lo que no salió");
  const s = readFileSync(S, "utf8"), a = String(ultimaFn("refund_claims_antes") ?? ""), p = String(ultimaFn("refund_claim_payouts_antes") ?? "");
  if ((s.match(/using \(\(select acceso_ve_todo\(\)\)\) with check \(\(select acceso_ve_todo\(\)\)\)/g) ?? []).length !== 3) no(S, "solo el equipo y el sistema leen estas tablas");
  if (!a.includes("i.state <> 'done' or i.claim_until <= now()") || !a.includes("old.status = 'open' and new.status in ('decided', 'void')")) no(S, "la base cuida el plazo, y lo decidido no se cambia");
  if (!p.includes("k.cost_cents <> new.amount_cents") || !p.includes("new.account is distinct from operacion_cuenta_cobro(k.operation_id)")) no(S, "el pago es el de ese reclamo y a la cuenta que cobró");
  if ((s.match(/for each row execute function reparto_solo_insercion\(\)/g) ?? []).length !== 2 || !s.includes("refund_claim_payout_sends (payout_id) where outcome = 'done'")) no(S, "lo enviado no se borra, y hecho hay uno");
  if (!/when \(new\.state = 'failed' and old\.state = 'done'\) execute function instant_refunds_reclamo\(\)/.test(s)) no(S, "si la devolución falla, el reclamo abierto se cierra");
}
