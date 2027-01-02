/* 1 ene · Comida, devolver al momento (docs/diseno/plan/comida-ayuda-motor.md, B1 a B10): todo lo que puede decir que no se mira con la persona, la tarjeta, los cobros y el pedido tomados; a la
   persona no se le dice la causa; se anota y solo después del commit se manda; y la solicitud sigue a su devolución aunque falle días después. Al revés: pruebas/alreves/alrevesDevolverAlMomento.cjs.
   Prueba: pruebas/e2e/ayuda-al-momento.cjs. */
const G = "devolverAlMomento";
export const NOMBRE = G;
const W = "apps/web/lib", M = `${W}/ayuda-momento.ts`, P = `${W}/ayuda-platos.ts`, C = `${W}/cobros.ts`, A = `${W}/ayuda.ts`, S = "packages/db/migrations/1514_ayuda_al_momento.sql";
const CAUSAS = ["bloqueo", "cuenta", "su_negocio", "dueno_anterior", "alcohol", "entrega_abierta", "cobro", "sin_huella", "otra_devolucion", "disputa", "sin_monto", "sin_foto", "foto", "monto", "veces"];
export function devolverAlMomento({ existsSync, falla, sinComent, ultimaFn, readFileSync }) {
  for (const f of [M, P, C, A, S]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), m = sinComent(M), p = sinComent(P), c = sinComent(C);
  const causa = m.slice(m.indexOf("const CAUSA = `"), m.indexOf("where h.id = $1::bigint`;")), faltan = CAUSAS.filter((x) => !causa.includes(`then '${x}'`));
  if (faltan.length) no(M, `ya no mira: ${faltan.join(", ")}`);
  if (!causa.includes("cuenta_que_queda(x.user_id) = cuenta_que_queda(h.user_id) or x.card_fingerprint = p.card_fingerprint") || !causa.includes("x.state in ('pending', 'done', 'fuera')")) no(M, "el límite cuenta las cuentas unidas, la misma tarjeta y la que va en camino");
  for (const k of ["ayuda_momento_cents", "ayuda_momento_veces", "ayuda_momento_dias", "ayuda_reclamo_dias"]) if (!causa.includes(`\${cfgSql("${k}")}`)) no(M, `${k} sale de Configuración`);
  const dec = m.slice(m.indexOf("export async function decidirAlMomento("), m.indexOf("export async function mandarAlMomento("));
  if (!/flag_en_ciudad\('comida\.devolver_al_momento', o\.city_id\)`, \[help\]\)\)\.rowCount\) return null;/.test(dec)) no(M, "con el interruptor apagado no sale ninguna");
  if (!dec.includes("idem: `aym-${help}-p${d.pago}`") || !dec.includes("centavos: d.total, por: \"policy\", actorId: null") || /ejecutarDevolucionPago|pasarela/.test(dec)) no(M, "se anota con su llave fija y el monto de la base, y aquí no se llama al banco");
  if (!causa.includes('or foto_de_salud(g.id)') || !p.includes('and not foto_de_salud(media.id) order by id for update')) no(P, "la foto de un reporte de salud no sirve para otra cosa");
  if (!/await volverAcceso\(c, antes\)/.test(dec)) no(M, "devuelve la declaración de quien pide");
  const pide = p.slice(p.indexOf("export async function pedirPorPlatos("), p.indexOf("export type PlatoAyuda"));
  const o = ["pg_advisory_xact_lock(hashtext('persona:'", "await candadoTarjeta(c, userId, numero);", "for update of p`", "for update of o`", "await decidirAlMomento(c, h.id);", "await pasarLoDeAntes(", "mandarAlMomento(dev)"].map((x) => pide.indexOf(x));
  if (o.some((x, i) => x < 0 || (i && x < o[i - 1])) || !pide.includes("const { dev, ya, ...si } = r;") || !pide.includes("return ya.igual ? { ok: true as const, dev: null, ya: ya.id,")) no(P, "persona, tarjeta, cobros, pedido, decidir y, después del commit, mandar; la respuesta solo dice si salió al momento");
  const cli = m.slice(m.indexOf("export async function alMomentoDelCliente("), m.indexOf("export const salioAlMomento"));
  if (!cli || /\bwhy\b|huella|card_fingerprint/.test(cli)) no(M, "ni la persona ni el negocio leen la causa ni la huella");
  if (!/i\.state in \('pending', 'done', 'fuera'\)`, \[numero, userId\]/.test(cli) || !cli.includes("i.state <> 'no' and ${AYUDA_DE_HOY()}`")) no(M, "cada quien lee lo suyo, y solo lo que salió");
  if (!/\?\? AYUDA_2\.exec\(idem\) \?\? AL_MOMENTO\.exec\(idem\);/.test(c) || !/if \(AL_MOMENTO\.test\(r\.idem\)\) await bloquearCaso\(c as PoolClient, r\.idem\);/.test(c)) no(C, "la solicitud se toma antes que el cobro, también al dar por fallida");
  if ((c.match(/AL_MOMENTO\.test\((?:r|h)\.idem(?: \?\? "")?\)\) (?:\{ )?await avisaMomento\(/g) ?? []).length !== 3) no(C, "el negocio se entera cuando queda hecha, cuando el banco la rechaza y cuando falla días después");
  const t = String(ultimaFn("refunds_al_momento") ?? "");
  for (const [x, q] of [["status = 'open', respond_by = plazo_ayuda(h.business_id, now())", "rechazada, vuelve al negocio con plazo nuevo"], ["if operacion_de_dueno_anterior(h.business_id, h.operation_id) then", "la de un dueño anterior va al equipo"], ["greatest(0, refunded_cents - x.amount_cents)", "fallida después, se resta lo sumado"], ["if s = x.state then return null; end if;", "una sola vez"]]) if (!t.includes(x)) no(S, q);
  const s = readFileSync(S, "utf8");
  if ((s.match(/using \(\(select acceso_ve_todo\(\)\)\) with check \(\(select acceso_ve_todo\(\)\)\)/g) ?? []).length !== 2 || !/after update of status, manual_at on refunds for each row when \(new\.idem_key like 'aym-%'\)/.test(s)) no(S, "solo el equipo y el sistema leen estas tablas, y la base sigue a la devolución");
  if (!/if \(tpl === "biz_help" && \(!h\.abierta \|\| \(await \(await import\("\.\/ayuda-momento"\)\)\.salioAlMomento\(h\.hnum\)\)\)\) return;/.test(sinComent(A))) no(A, "al negocio no se le pide contestar lo que ya se devolvió");
}
