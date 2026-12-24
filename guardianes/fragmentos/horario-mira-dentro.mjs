// 24 dic (CIT-3) · Guardián horarioMiraDentro: nadie guarda un horario sin mirar las reservas que deja dentro (docs/diseno/plan/cierre-con-citas.md).
//   (1) lista cerrada de quién escribe un horario; cada uno pasa por mirando(a, huella, …), o está aquí con su motivo;
//   (2) la puerta (guardarMirando) toma los tres candados, compara antes y después dentro de la misma transacción y, sin la huella de la lista que se vio, deshace;
//   (3) al aceptar una hora (cita, mesa, visita; el negocio o la persona) se vuelve a mirar el horario;
//   (4) resolver no cancela ni devuelve por su cuenta: usa la función de cada motor, y la persona sin el permiso de Cobros no devuelve un depósito.
// Al revés: pruebas/alreves/alrevesHorarioMira.cjs. Lo que pasa de verdad: pruebas/e2e/fuera-de-horario.cjs.
const G = "horarioMiraDentro";
export const NOMBRE = G;
const F = "apps/web/lib/fuera-de-horario.ts", R = "apps/web/lib/cierre-citas.ts", M = "apps/web/app/panel/mirando.ts", A = "apps/web/app/panel/acciones-cierre.ts";
const ESCRIBE = /(?:insert into|update|delete from)\s+(?:business_hours|special_hours|reservation_settings|reservation_blocks)\b|\bset\b[^`;]*?\b(?:closed_on|temp_closed_until|weekly_schedule)\s*=/gi;
// Los que no pasan por la puerta: «archivo › función», y por qué.
const APARTE = new Set([
  "apps/web/app/(app)/publica/acciones.ts › *",             // el alta: un negocio que nace no tiene reservas
  "apps/web/lib/puestos.ts › hoyNoAbrimos",                 // el mercado de pulgas no lleva citas ni mesas; cancela y avisa sus apartados ahí mismo
  "apps/web/app/admin/acciones-negocios.ts › cierreTemporal", // lo cierra To'Latino: ve cuántas hay y el negocio recibe el aviso (abajo)
  "apps/web/app/admin/acciones-negocios.ts › reabrir",      // abrir no deja a nadie fuera
  "apps/web/lib/cerrar-hoy.ts › ponerCierreDeHoy",          // la escritura de «Cerrar por hoy»: solo la llama acciones.ts › cerrarPorHoy, por la puerta (abajo)
  "apps/web/lib/fila-hoy.ts › ajustarFila",                 // la fila de hoy (queue_*): no es un horario
  "apps/web/lib/fila-hoy.ts › pausarFila",
  "apps/web/app/panel/acciones-reservas.ts › mesaPaso",     // cancela una mesa por «Ese día cerramos» y cierra ese día en la misma transacción: las demás de ese día salen en Hoy para decidir
]);
const trozo = (s, desde) => { const i = s.indexOf(desde); if (i < 0) return ""; const j = s.indexOf("\nexport ", i + 10); return s.slice(i, j < 0 ? undefined : j); };

export function horarioMiraDentro({ existsSync, falla, sinComent, archivos }) {
  for (const f of [F, R, M, A]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del cierre con reservas dentro");
  const plano = (s) => s.replace(/\s+/g, " "), si = (t, ...p) => p.every((x) => t.includes(x));
  // (1)
  let vistos = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/(app|lib)\/.*\.tsx?$/.test(x) && existsSync(x))) {
    const s = sinComent(f);
    for (const m of s.matchAll(ESCRIBE)) {
      const antes = s.slice(0, m.index), k = [...antes.matchAll(/(?:^|\n)(?:export )?async function (\w+)/g)].pop(), fn = k?.[1] ?? "?";
      vistos++;
      if (APARTE.has(`${f} › *`) || APARTE.has(`${f} › ${fn}`)) continue;
      if (/^update reservation_blocks$/i.test(m[0].replace(/\s+/g, " ")) && /^ set removed_at = now\(\)/.test(s.slice(m.index + m[0].length))) continue; // quitar un cierre
      if (!k || !antes.slice(k.index).includes("await mirando(a, huella, async (c) => {")) falla(G, f, antes.split("\n").length, `${fn} escribe un horario sin mirar las reservas que deja dentro: pasa por mirando(a, huella, …)`);
    }
  }
  for (const f of archivos.filter((x) => /^apps\/web\/(app|lib)\/.*\.tsx?$/.test(x) && existsSync(x) && x !== "apps/web/lib/cerrar-hoy.ts")) for (const m of sinComent(f).matchAll(/\bponerCierreDeHoy\(/g))
    if (!/await mirando\(a, huella, async \(c\) => \{\s*await $/.test(sinComent(f).slice(0, m.index))) falla(G, f, 0, "«Cerrar por hoy» se escribe sin mirar las reservas que deja dentro");
  if (vistos < 10) falla(G, F, 0, `solo se encontraron ${vistos} sitios que escriben un horario: la búsqueda dejó de ver`);
  const cierre = trozo(sinComent("apps/web/app/admin/acciones-negocios.ts"), "export async function cierreTemporal");
  if (!cierre.includes("await avisarCierreDentro(id,")) falla(G, "apps/web/app/admin/acciones-negocios.ts", 0, "el cierre temporal no avisa al negocio de lo que tiene dentro");
  // (2)
  const fu = sinComent(F), g = plano(trozo(fu, "export async function guardarMirando")), cand = plano(trozo(fu, "export async function candados"));
  const o = ["await tx(async (c) => {", "await candados(c, negocio);", "fueraDeHorario(c, negocio)", "await escribir(c);", "fueraDeHorario(c, negocio)", "if (L.length && huellaDe(L) !== huella) throw new HayDentro(L);"];
  let i = 0; for (const x of o) { i = g.indexOf(x, i); if (i < 0) { falla(G, F, 0, `la puerta ya no hace, en este orden: «${x}»`); break; } i += x.length; }
  const pos = ["'cita:'", "'mesa:'", "'ver:'"].map((x) => cand.indexOf(x)); if (pos.some((p) => p < 0) || pos[0] > pos[1] || pos[1] > pos[2]) falla(G, F, 0, "los candados de citas, mesas y visitas no van los tres y en ese orden");
  if (/\b(update|insert into|delete from)\s+\w/i.test(fu.replace(/for update/gi, ""))) falla(G, F, 0, "la cuenta escribe: solo mira");
  if (!si(plano(sinComent(M)), "guardarMirando(a.negocio.id,", 'accesoPanel(a.negocio.id, "ord")', "lista: ord ? L.lista : null")) falla(G, M, 0, "quien no ve pedidos y citas recibiría la lista");
  // (3)
  const cf = plano(sinComent("apps/web/lib/citas-flujo.ts")), rs = plano(sinComent("apps/web/lib/reservas.ts")), vi = plano(sinComent("apps/web/lib/visitas-inm.ts"));
  if (!si(cf, "if (ok && (await cierraA(c, o, o.ymd, hm2m(o.hm)))) return", "if (await cierraA(c, o, p.ymd, p.m)) return")) falla(G, "apps/web/lib/citas-flujo.ts", 0, "una cita se acepta a una hora que ya cerró");
  if (!/paso === "confirmar" && \(await cierraMesa\(/.test(rs) || (rs.match(/await cierraMesa\(/g) ?? []).length < 3) falla(G, "apps/web/lib/reservas.ts", 0, "una mesa se acepta a una hora que ya cerró (confirmar, enviar y aceptar la otra hora)");
  if (!/paso === "confirmar" && \(await cierraVis\(/.test(vi) || (vi.match(/await cierraVis\(/g) ?? []).length < 2) falla(G, "apps/web/lib/visitas-inm.ts", 0, "una visita se acepta a una hora que ya cerró");
  // (4)
  const re = plano(sinComent(R));
  for (const m of re.matchAll(/update operations set (?!details = )/g)) falla(G, R, 0, `resolver cambia una reserva por su cuenta: ${re.slice(m.index, m.index + 60)}`);
  if (/\bpayments\b|\brefunds\b|devolver|seDebe|capturar/.test(re)) falla(G, R, 0, "resolver toca dinero: lo hace la función de cada motor");
  if (!si(re, "cancelarCitaNegocio(negocio, n, motivo, yo, pagar,") || !plano(sinComent(A)).includes('!!(await accesoPanel(a.negocio.id, "pay"))')) falla(G, A, 0, "se cancela con depósito sin preguntar por el permiso de Cobros");
}
