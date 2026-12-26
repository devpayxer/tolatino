// 24 dic · Guardián llegadaConTope (Seguridad · S-87; dinero: CE, nace con su «al revés»). Cuándo valen «Voy en camino», «Llegué» y «No había nadie» en una visita a domicilio.
//   (1) Los tres pasan por llegadaPuede (citas-salidas) con la cita bloqueada y ANTES de escribir, y el panel usa la misma cuenta.   (2) «Voy en camino» y «Llegué» tienen tope después de la franja, que
//   nunca pasa de la hora en que el cliente puede marcar «No llegó».   (3) «Llegué» le avisa siempre al cliente, una vez: en una urgencia, em_dice; en las demás, cita_llego.   (4) «No había nadie» exige haber llegado, nada aprobado, ninguna Ayuda sin resolver, la
//   espera desde lo último entre «Llegué» y la hora de la cita (o la prometida) más lo que el cliente avisó, y que siga a tiempo.   (5) Empezar cierra solo el cambio de HORA; aceptar, también.
// Al revés: pruebas/alreves/alrevesLlegadaConTope.cjs. De verdad: pruebas/e2e/llegada-tope.cjs.
export const NOMBRE = "llegadaConTope";
const L = "apps/web/lib/", S = `${L}citas-salidas.ts`, F = `${L}citas-flujo.ts`, N = `${L}citas-negocio.ts`;
export function llegadaConTope({ existsSync, falla, sinComent }) {
  for (const f of [S, F, N]) if (!existsSync(f)) return falla(NOMBRE, f, 0, "falta una pieza de la llegada");
  const mal = (f, m) => falla(NOMBRE, f, 0, m), u = (t) => t.replace(/\s+/g, " "), s = u(sinComent(S)), f = u(sinComent(F)), n = u(sinComent(N));
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  const entre = (x, a, b) => { const i = x.indexOf(a), j = i < 0 ? -1 : x.indexOf(b, i); return i < 0 || j < 0 ? "" : x.slice(i, j); };
  // (1)
  const ca = entre(f, 'if (paso === "camino")', 'if (paso === "llegue")'), ll = entre(f, 'if (paso === "llegue")', 'if (paso === "recibido")'), na = entre(f, 'llegadaPuede(o, "nadie")', 'if ((rubro === "auto" || rubro === "hogar") && !noTrajo) return no(');
  for (const [k, x, escribe] of [["camino", ca, 'await pasa("road"'], ["llegue", ll, 'await pasa("in"'], ["nadie", na, "status_detail = 'noshow'"]])
    if (!orden(x, `llegadaPuede(o, "${k}")`, "if (espera) return { ok: false, msg: espera };", escribe)) mal(F, `«${k}» pasa por llegadaPuede antes de escribir nada`);
  // 25 dic · En CADA sitio que lo ofrece, no en uno cualquiera: «No había nadie» se ofrece en dos («No pude entrar» y el menú de la cita) y quitarlo de uno no se veía.
  if (!['puede: !llegadaPuede(o, "camino")', 'puede: !llegadaPuede(o, "llegue")', 'const falta = llegadaPuede(o, "nadie");', 'puede: !falta, no: falta,', 'nadie = dom && !quieta ? llegadaPuede(o, "nadie") : null'].every((k) => n.includes(k))) mal(N, "el panel ofrece cada paso con la misma cuenta que lo acepta");
  // (2)
  const lp = entre(s, "export function llegadaPuede(", "export const negocioCancela"), dos = entre(lp, 'if (paso !== "nadie") {', "if (o.aprobado)");
  if (!dos.includes("if (o.fin < o.lleg_tope) return null;") || (dos.match(/return null/g) ?? []).length !== 1) mal(S, "«Voy en camino» y «Llegué» tienen tope después de la franja");
  if (!s.includes('least(${cfgSql("llegue_tope_min")}, ${cfgSql("cita_nollego_min")}) as lleg_tope')) mal(S, "el tope de «Llegué» nunca pasa de la hora en que el cliente puede marcar «No llegó»");
  if (!dos.includes('paso === "llegue" && o.mins_to > LLEGUE_ANTES_MIN') || !dos.includes('paso === "camino" && o.mins_to > o.cam_min')) mal(S, "ni «Llegué» ni «Voy en camino» se marcan antes de su momento");
  // (3)
  if (!orden(ll, 'await pasa("in", "arrived");', 'despues = async () => { if (o.det?.emer) await (await import("./urgencia-otra")).avisarLlego(numero); else await avisarCliente(numero, "cita_llego"); };')) mal(F, "«Llegué» le avisa siempre al cliente, con un solo aviso: em_dice en una urgencia, cita_llego en las demás");
  // (4)
  if (!orden(lp, "if (o.aprobado) return APROBADA;", 'if (o.detail === "est") return', 'if (o.detail !== "in") return', "if (o.ayuda_viva) return", "if (o.prometio == null && o.fin >= o.nl_min) return", "Math.max(o.llego_tras, horaPrometida(o)) + o.nadie_min + Math.max(0, Math.min(60, Number(o.det?.late) || 0))", "return o.mins_to <= 0 && o.pasan >= desde ? null"))
    mal(S, "«No había nadie» pide haber llegado, nada aprobado, ninguna Ayuda sin resolver, ser a tiempo y esperar al cliente desde su hora");
  if (!s.includes("case when o.details ? 'emer' then ceil(extract(epoch from ${PROMETIDA_SQL} - o.scheduled_at) / 60)::int end as prometio") || !s.includes("export const horaPrometida = (o: { prometio: number | null }): number => Math.max(0, o.prometio ?? 0);")) mal(S, "la hora prometida de una urgencia sale de operations.arrive_by");
  if (!/h\.status <> 'resolved'\) as ayuda_viva/.test(s) || !/e\.kind = 'arrived'\), o\.updated_at\) - o\.scheduled_at\) \/ 60\)::int as llego_tras/.test(s)) mal(S, "la espera y la Ayuda se leen de la base");
  if (!/in \('work', 'xtra', 'ready'\) or exists \(select 1 from estimate_lines l where l\.operation_id = o\.id and l\.decision = 'ok'\)\)`/.test(s)) mal(S, "«aprobado» = trabajando o listo, o una línea del estimado con su sí");
  // (5)
  if (!/const cerrarCambio = [^;]*where operation_id = \$1::bigint and kind = 'time' and status = 'open'`/.test(f)) mal(F, "empezar cierra solo el cambio de hora");
  if (!/kind = 'time' and side = 'business' and status = 'open' order by change_proposals\.id desc limit 1 for update`/.test(f)) mal(F, "«aceptar» y «no, gracias» contestan solo un cambio de hora");
}
