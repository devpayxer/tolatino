// 24 dic · Guardián urgenciaSigueASuCita (0738; datos personales de quien pide ayuda: CE, nace con su «al revés»). La solicitud de una urgencia y la cita de quien la tomó cambian juntas.
//   (1) Lista cerrada: cada lugar del código de citas que cancela una (por archivo y cuántos), y los que pueden ser de una urgencia llaman a cayoEm en esa misma transacción.
//   (2) Quien la dejó no vuelve a recibirla: la base lo impide, los candidatos lo saltan y la salida no lo reactiva. Y con em_suelta_n dejadas en un día, no recibe ni toma otras.
//   (3) Si cancela la persona, no se vuelve a mandar.
//   (4) Un solo orden de candados: «cita:»+negocio → la cita → «em:»+persona → la solicitud.
//   (5) Quien ya no va pierde lo de la persona: el teléfono, y la copia de cómo entrar que llevaba su cita (la dirección y el destino los cuida lugarDelCarro).
//   (6) El barrido termina lo que se cortó.
// Al revés: pruebas/alreves/alrevesUrgenciaSigueASuCita.cjs. De verdad: pruebas/e2e/urgencia-otra.cjs y urgencia-carreras.cjs.
export const NOMBRE = "urgenciaSigueASuCita";
const L = "apps/web/lib/", U = `${L}urgencia-otra.ts`, RO = `${L}urgencia-ronda.ts`, S = `${L}solicitudes.ts`, M = "packages/db/migrations/0738_urgencia_vuelve_a_salir.sql";
/* Archivo → [cuántas veces cancela una cita, las llamadas a cayoEm que tiene que haber]. citas-flujo: citaCliente sí puede; las otras tres son de una cita que nadie confirmó (una urgencia nace
   confirmada) y las recoge el barrido si algún día no fuera así. Uno más: se decide aquí y, si puede ser de una urgencia, llama a cayoEm. */
const CANCELA = {
  [`${L}citas-flujo.ts`]: [4, ['cayoEm(c, o.id, "cliente")']],
  [`${L}citas-negocio.ts`]: [1, ['cayoEm(c, o.id, "cancelled")']],
  [`${L}citas-no-atendida.ts`]: [1, ['cayoEm(c, opId, "late")']],
  [U]: [1, ['hecho = await cayoEm(c, o.id, cx ? "cliente" : d === "in" ? "not_there" : "late");']],
};
export function urgenciaSigueASuCita({ existsSync, falla, sinComent, archivos, readFileSync }) {
  const G = NOMBRE, faltan = [U, RO, S, M].filter((f) => !existsSync(f));
  if (faltan.length) { for (const f of faltan) falla(G, f, 0, "no existe: la urgencia que se cae no volvería a salir"); return; }
  const pide = (f, t, x, m) => { if (!t.includes(x)) falla(G, f, 0, m); };
  const enOrden = (f, t, xs, m) => { let i = 0; for (const x of xs) { const j = t.indexOf(x, i); if (j < 0) { falla(G, f, 0, m); return; } i = j + x.length; } };
  // (1)
  const RE = /update operations(?: \w+)? set status = 'cancelled'/g;
  for (const f of archivos.filter((x) => /^apps\/web\/lib\/(?:citas-[\w-]+|ayuda-cita[\w-]*|urgencia-[\w-]+)\.ts$/.test(x))) {
    const t = sinComent(f), n = (t.match(RE) ?? []).length, [van, llaman] = CANCELA[f] ?? [0, []];
    if (n !== van) falla(G, f, 0, `cancela una cita en ${n} lugar(es) y la lista dice ${van}: si puede ser la de una urgencia llama a cayoEm en la misma transacción, y se anota aquí`);
    for (const x of llaman) { const i = t.indexOf(x); if (i < 0) { falla(G, f, 0, `cancela una cita sin llamar a «${x}»: la solicitud diría «va en camino» sin nadie`); continue; }
      const antes = [...t.slice(0, i).matchAll(RE)].at(-1); if (!antes || /\bawait tx\(|^export /m.test(t.slice(antes.index, i))) falla(G, f, 0, "cayoEm va después de cancelar la cita y dentro de la misma transacción"); }
  }
  const u = sinComent(U), ro = sinComent(RO), s = sinComent(S), m = readFileSync(M, "utf8");
  // (2)
  pide(M, m, "(fell_at is null or status not in ('sent', 'taken'))", "la base deja mandarle otra vez la urgencia a quien la dejó (request_targets_fell_chk)");
  pide(U, u, "set status = 'closed', fell_at = now(), fell_why = $3, fell_op = $4::bigint where request_id = $1::bigint and business_id = $2", "quien la dejó no queda marcado (fell_at): la recibiría otra vez");
  pide(RO, ro, "status in ('expired', 'lost') and fell_at is null", "la salida reactiva a quien la dejó");
  const cand = /async function candEm\([\s\S]*?\n\}/.exec(s)?.[0] ?? "";
  if ((cand.match(/\$\{NO_FALLO\("/g) ?? []).length !== 2 || (cand.match(/\$\{SIN_SOLTAR_DE_MAS\("b\.id"\)\}/g) ?? []).length !== 2) falla(G, S, 0, "candEm: los candidatos de Hogar y de Auto saltan a quien dejó esta urgencia y a quien pasó el límite del día (em_suelta_n)");
  if (!/const NO_FALLO = [^\n]*fell_at is not null/.test(s)) falla(G, S, 0, "NO_FALLO mira fell_at");
  const ac = /export async function aceptarEm\([\s\S]*?\n\}/.exec(s)?.[0] ?? "";
  enOrden(S, ac, ['if (t.st === "sent" && !(await c.query', 'select ${SIN_SOLTAR_DE_MAS("$1")} as bien', "const gana = "], "aceptarEm toma una urgencia sin mirar el límite de las que ese negocio dejó");
  // (3)
  const cae = /export async function cayoEm\([\s\S]*?\n\}/.exec(u)?.[0] ?? "";
  if (!/if \(por === "cliente"\) \{[\s\S]*?set status = 'cancelled', updated_at = now\(\)[\s\S]*?return "cancelled";\s*\}/.test(cae) || cae.indexOf('return "cancelled"') > cae.indexOf("volverASalir(")) falla(G, U, 0, "cayoEm: si cancela la persona, la solicitud queda cancelada y no se manda a nadie");
  pide(U, cae, 'por !== "cancelled" || s.tiempo', "cayoEm: si cancela el negocio sale sola solo dentro de em_sola_h");
  // (4)
  enOrden(U, cae, ["await candadoEm(c, u.uid);", "for update of r"], "cayoEm toma «em:»+persona antes que la fila de la solicitud");
  const cl = /export async function urgenciaCliente\([\s\S]*?\n\}/.exec(u)?.[0] ?? "";
  enOrden(U, cl, ["pg_advisory_xact_lock(hashtext('cita:' || $1))", "for update of o", "cayoEm("], "urgenciaCliente: «cita:»+negocio, la fila de la cita y después cayoEm");
  pide(U, cl, "o.number = $1 and o.user_id = $2::uuid for update of o", "urgenciaCliente: solo la cita de esa persona");
  const sc = /export async function solicitudCliente\([\s\S]*?\n\}/.exec(s)?.[0] ?? "";
  enOrden(S, sc, ['if (numero.startsWith("E-")) await candadoEm(c, userId);', "for update of r"], "solicitudCliente toma «em:»+persona antes que la fila de la solicitud");
  // (5)
  pide(`${L}ve-telefono.ts`, sinComent(`${L}ve-telefono.ts`), "not (${o}.status = 'cancelled' and ${o}.details ? 'emer') and (", "quien canceló una urgencia sigue viendo el teléfono de la persona");
  pide(`${L}ve-telefono.ts`, sinComent(`${L}ve-telefono.ts`), "(not (${o}.status = 'done' and coalesce(${o}.status_detail, '') = 'noshow' and ${o}.details ? 'emer')) and (", "quien cerró una urgencia con «No había nadie» sigue viendo el teléfono de la persona");
  const va = /export async function volverASalir\([\s\S]*?\n\}/.exec(s)?.[0] ?? "";
  pide(S, va, "set details = details - 'accesoNota' where id = $1::bigint", "la cita de quien la dejó se queda con cómo entrar a la casa");
  // (6)
  const ba = /export async function barrerUrgencias\([\s\S]*?\n\}/.exec(u)?.[0] ?? "";
  pide(U, ba, "r.status = 'taken' and r.accepted_at > now() - interval '3 days' and o.status = 'cancelled'", "el barrido no recoge una cita de urgencia cancelada por otro camino");
  pide(U, ba, "when o.cancel_reason in ('no_llego', 'no_atendio') then 'late' when o.cancelled_by = 'business'", "el barrido toma un «No llegó» como si la persona ya no la quisiera");
  pide(U, ba, "'em_ronda:' || r.number || ':' || r.em_round", "el barrido no termina los avisos de una salida que se cortó");
  pide(`${L}barrido.ts`, sinComent(`${L}barrido.ts`), "barrerUrgencias()", "el barrido no corre las urgencias que se caen");
}
