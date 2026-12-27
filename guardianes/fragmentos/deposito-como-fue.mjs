// 24 dic (dinero) · Guardián depositoComoFue: el depósito de una cita se dice como fue, y una llave cuya retención se soltó no se usa otra vez.
//   (1) quien confirma (el negocio, o la cita que se confirma sola) deja la marca depPorDecir con la cita y el aviso sale de decirDeposito (al aceptar la otra hora la deja la base, 0795, y se dice tras el commit), que mira el cobro en la base: «depósito cobrado» solo si se
//       cobró; si se va a reintentar, «confirmada» a secas y el barrido lo dice después, una vez; si ya no se puede, se le dice a la persona y al negocio;
//   (2) la cita, el recibo y el panel leen el depósito por pagoDicho: lo que ya no se puede cobrar no se dice retenido ni pagado;
//   (3) los dos envíos (Belleza; Auto y Hogar) vuelven a mirar su clave con el candado puesto y bloquean las fotos ANTES de retener, con la llave del intento con su tarjeta (el monto lo compara la pasarela: guardianes montoAutorizado e intentoConTarjeta) y la misma metadata;
//   (4) la llave se gasta antes de soltar (con reintentos; si la base no contesta y no se sabe si la cita quedó, no se suelta y queda la alerta; si se sabe que no quedó, se suelta igual), se suelta
//       con el candado de la cita todavía puesto, y pasarela.retener nunca contesta «retenido» con un intento cancelado.
// Al revés: pruebas/alreves/alrevesDepositoComoFue.cjs. Lo que pasa de verdad: pruebas/e2e/deposito-y-llave.cjs.
import { readFileSync } from "node:fs";
const G = "depositoComoFue", OH = "packages/db/migrations/0795_otra_hora_deposito_por_decir.sql";
export const NOMBRE = G;
const L = "apps/web/lib/", D = `${L}cita-deposito.ts`, DC = `${L}deposito-comun.ts`, F = `${L}citas-flujo.ts`, C = `${L}citas.ts`, V = `${L}visitas.ts`, P = `${L}citas-panel.ts`, CO = `${L}cobros.ts`, PA = `${L}pagos/pasarela.ts`, B = `${L}barrido.ts`, IT = `${L}pagos/intento-tarjeta.ts`;
const u = (t) => t.replace(/\s+/g, " ");
export function depositoComoFue({ existsSync, falla, sinComent, archivos }) {
  for (const f of [D, DC]) if (!existsSync(f)) return falla(G, f, 0, "falta la pieza que dice el depósito de una cita");
  const d = u(sinComent(D)), dc = u(sinComent(DC)), fl = u(sinComent(F)), c = u(sinComent(C)), v = u(sinComent(V)), co = u(sinComent(CO)), pa = u(sinComent(PA)), it = u(sinComent(IT));
  // (1)
  if (!dc.includes('pago === "captured" || pago === "partially_refunded" || pago === "refunded"') || !d.includes('return !p ? "sin" : depositoCobrado(p) ? "cobrado" : p === "held" ? "despues" : "nunca";')) falla(G, D, 0, "«cobrado» es solo lo que la base tiene cobrado");
  if (!d.includes('if (e === "cobrado") { await AVISOS.cliente(numero, nuevo ? "cita_ok_dep" : "cita_dep_cobrado", { dep: monto }, { unaVez: dep }); await anotar(o.id, dep, null); return; }')) falla(G, D, 0, "«depósito cobrado» se dice solo cuando se cobró, y una vez");
  if (!d.includes('if (!cerrada) await AVISOS.cliente(numero, "cita_dep_no", { dep: monto }, { unaVez: dep }); await AVISOS.negocio(numero, "biz_cita_dep_no", { dep: soloCobros(monto, { es: "la cita", en: "booking" }), sigue: cerrada ?') || !/await AVISOS\.negocio\(numero, "biz_cita_dep_no", .{0,700}?\}, \{ unaVez: dep \}\); await anotarNunca\(o\.id, dep, !cerrada\);/.test(d)) falla(G, D, 0, "si el depósito ya no se puede cobrar, se le dice una vez a la persona y una vez al negocio");
  if (!d.includes('cerrada = o.st === "done", nuevo = o.marca === "nuevo" && !cerrada')) falla(G, D, 0, "con la cita ya cerrada no se dice «confirmada» ni qué pagar");
  if (!d.includes("not exists (select 1 from notif_once n where n.key = left($2::text || ':' || m.user_id::text, 200))")) falla(G, D, 0, "la marca no se quita hasta que el aviso le quedó también al negocio");
  if (!existsSync(OH) || !u(readFileSync(OH, "utf8").replace(/^\s*--.*$/gm, "")).includes(`create trigger cita_otra_hora_deposito before update of status on operations for each row when (new.kind = 'appointment' and old.status = 'change_proposed' and new.status = 'confirmed' and coalesce(new.deposit_cents, 0) > 0) execute function cita_otra_hora_deposito();`) || !u(readFileSync(OH, "utf8")).includes(`|| '{"depPorDecir":"espera"}'::jsonb;`)) falla(G, OH, 0, "al aceptar la otra hora también queda por decir su depósito");
  if (!d.includes('if (nuevo) { await AVISOS.cliente(numero, "cita_ok", {}, { unaVez: ok }); await anotar(o.id, ok, e === "sin" ? null : "espera"); }')) falla(G, D, 0, "si el cobro se va a reintentar, se dice «confirmada» y la cita queda por decir");
  if (!fl.includes(`deposit_cents > 0 then details || '{"depPorDecir":"nuevo"}'::jsonb else details end where id = $1::bigint`) || !fl.includes('if (!o.dep) return avisarCliente(numero, "cita_ok"); await cobrarOperacion(o.id); await (await import("./cita-deposito")).decirDeposito(numero);')) falla(G, F, 0, "al confirmar, el aviso del depósito sale de lo que pasó con el cobro");
  if (!fl.includes('await avisarNeg(numero, "biz_cita_alt_ok"); if (o.dep) await (await import("./cita-deposito")).decirDeposito(numero); };')) falla(G, F, 0, "al aceptar la otra hora, su depósito se dice en el momento, tras el commit");
  if (!c.includes('if (o.st === "confirmed" && o.dep > 0) return (await import("./cita-deposito")).decirDeposito(numero);')) falla(G, C, 0, "la cita que se confirma sola dice del depósito lo que pasó con el cobro");
  for (const [f, t] of [[C, c], [V, v]]) if (!t.includes('...(auto && dep > 0 ? { depPorDecir: "nuevo" } : {})')) falla(G, f, 0, "la cita que se confirma sola guarda que falta decir su depósito");
  for (const f of archivos.filter((x) => /^apps\/web\/(app|lib)\/.*\.tsx?$/.test(x) && x !== D && existsSync(x))) if (/avisar(?:Cliente|Neg)?\([^;]*["'](?:cita_ok_dep|cita_dep_cobrado|cita_dep_no|biz_cita_dep_no)["']/.test(sinComent(f))) falla(G, f, 0, "el depósito de una cita se dice solo desde lib/cita-deposito.ts, que mira el cobro");
  if (!u(sinComent(B)).includes('["citasDeposito", async () => (await import("./cita-deposito")).barrerDepositos()]')) falla(G, B, 0, "el barrido dice el depósito que quedó por decir");
  // (2)
  if (!dc.includes('(pago === "held" || pago === "released") && ["confirmed", "done"].includes(operacion) && CAPTURA_TERMINAL.has(codigo ?? "") ? "failed" : pago')) falla(G, DC, 0, "lo que ya no se puede cobrar no se dice retenido");
  if (!c.includes("pago: pagoDicho(r.status, r.pago, r.pfallo)") || !u(sinComent(P)).includes('pago: pagoDicho(["ok", "in", "road", "work", "ready", "est", "xtra", "done", "nos"].includes(r.st) ?')) falla(G, C, 0, "la cita y el panel leen el depósito por pagoDicho");
  // (3)
  if (!dc.includes("and uploaded_by = $2 and owner_kind = 'user' and status = 'visible' for update`")) falla(G, DC, 0, "las fotos de la cita se bloquean: son de la persona y están a la vista");
  for (const [f, t, llave] of [[C, c, "cita"], [V, v, "visita"]]) {
    const ret = t.indexOf("await pasarela.retener("), can = t.lastIndexOf("select pg_advisory_xact_lock(hashtext('cita:' || $1))", ret), ya = t.lastIndexOf("select number, status from operations where user_id = $1 and client_key = $2`, [userId, f.clave])", ret), fo = t.lastIndexOf("if (!(await fotosListas(c, userId, fotos))) { await c.query(\"rollback\");", ret);
    if (ret < 0 || can < 0 || ya < can) falla(G, f, 0, "con el candado puesto se vuelve a mirar si ese envío ya guardó su cita, antes de retener");
    if (fo < 0 || fo < can) falla(G, f, 0, "las fotos se comprueban antes de retener la tarjeta");
    const suya = `\`${llave}-\${f.clave}-\${pm.slice(-24)}\``, pide = t.slice(ret, ret + 500);
    if (!pide.includes(`pago: \`${llave}-\${f.clave}-\`, idem: ${suya},`) || !pide.includes("meta: { booking_key: f.clave,") || !new RegExp(`retenido = \\{[^;]*, llave: ${suya.replace(/[$(){}.]/g, "\\$&")} \\};`).test(t)) falla(G, f, 0, "la llave de la retención es la del intento con su tarjeta y dice de qué pago es (con otro monto, la pasarela suelta lo de antes), y quien la suelta sabe cuál es");
  }
  for (const [f, t] of [[C, c], [V, v]]) {
    const sp = t.indexOf('await c.query("savepoint retenida");'), ret = t.lastIndexOf("await pasarela.retener(", sp), acc = t.lastIndexOf('if (ret.estado === "accion")', sp), man = t.indexOf('mandado = true; await c.query("commit"); retenido = null;');
    if (sp < 0 || ret < 0 || acc < ret || man < sp || !t.includes('if (retenido && !mandado) { await c.query("rollback to savepoint retenida").catch(() => undefined); await soltarSuelta(retenido.pi, { ...retenido, sinGuardar: true }); retenido = null; } await c.query("rollback").catch(() => undefined); if (retenido) await soltarSuelta(retenido.pi, retenido);')) falla(G, f, 0, "si la cita no se guardó, se suelta antes de dejar el candado; si se pidió guardar, primero se mira si quedó");
    if (!t.includes('if (retenido) { await c.query("rollback to savepoint retenida"); await soltarSuelta(retenido.pi, { ...retenido, sinGuardar: true }); retenido = null; } await c.query("rollback"); return no("Una de las fotos')) falla(G, f, 0, "si una foto ya no está, se suelta antes de dejar el candado");
  }
  // (4)
  const s = co.indexOf('const libro = x.llave ? await gastarLlave(pi, { ...x, llave: x.llave }) : "suelta"; if (libro === "guardada") return { e: "retenida", alertada: false }; if (libro === "no_se_sabe") return noSeSabe(pi, x); const r = await pasarela.liberar(pi)'), lib = co.indexOf("pasarela.liberar(", s);
  if (!co.includes('if (x.sinGuardar) return "suelta"; if (i >= 2) return "no_se_sabe";')) falla(G, CO, 0, "si la base no contesta: lo que no se guardó se suelta igual, y lo que no se sabe se vuelve a preguntar y queda la alerta");
  if (s < 0 || lib < s || !co.includes("if (!x.pago && (await qAcceso({ sistema: \"cobros\" }, `select 1 from payments where stripe_payment_intent = $1::text limit 1`, [pi])).rowCount) return \"guardada\";")) falla(G, CO, 0, "la llave se gasta antes de soltar la retención, y la de una operación guardada no se suelta");
  if (!it.includes("else if ((await db().query(`select 1 from payment_actions where pi = $1 and status = 'soltada'`, [f.pi])).rowCount) { if (!(await m.soltar(f.pi, { monto: f.monto, persona: f.uid }))) return espera;")) falla(G, IT, 0, "una retención que se mandó soltar y sigue viva en el banco se suelta antes de retener otra");
  if (!pa.includes('if (ya?.status === "canceled") return otraVez(ya.id);') || !pa.includes('if (eco.repetida && pi.status === "requires_capture" && (await this.intento(pi.id))?.estado === "canceled") return await otraVez(pi.id);') || !/const otraVez = async \(pi: string\): Promise<Retencion> => \{ if \(!x\.usuario\) return \{ ok: false,/.test(pa)) falla(G, PA, 0, "un intento cancelado nunca se contesta como retenido");
}
