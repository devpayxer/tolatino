// 24 dic (CIT-3 y Belleza pieza A) · Guardián horarioMiraDentro: nadie guarda un cambio que deja reservas sin resolver sin mirarlas y devolverlas (docs/diseno/plan/cierre-con-citas.md y belleza-cierre.md).
//   (1) lista cerrada de quién escribe un horario, un módulo de reservas, la pausa, el estado, la categoría o la forma de trabajar de un negocio, quién está en el equipo y recibe citas, y los servicios
//       que se ocultan, se quitan o cambian de manos; cada uno pasa por la puerta (mirando, mirandoEn, o su `hacer` con ella), o está aquí con su motivo;
//   (2) la puerta (mirandoEn) toma los tres candados, compara antes y después dentro de la misma transacción, anota lo suelto por decidir y devuelve la lista; no escribe nada más;
//   (3) al aceptar una hora (cita, mesa, visita; el negocio o la persona) se vuelve a mirar el horario;
//   (5) la decisión se guarda antes de cumplirse, se toma con un plazo, mira que su causa siga en pie y la acción entra con «ord»; nadie sale del equipo con citas por delante;
//   (4) resolver no cancela ni devuelve por su cuenta: usa la función de cada motor, y la persona sin el permiso de Cobros no devuelve un depósito.
// Al revés: pruebas/alreves/alrevesHorarioMira.cjs. Lo que pasa de verdad: pruebas/e2e/fuera-de-horario.cjs.
const G = "horarioMiraDentro";
export const NOMBRE = G;
const F = "apps/web/lib/fuera-de-horario.ts", R = "apps/web/lib/cierre-citas.ts", M = "apps/web/app/panel/mirando.ts", A = "apps/web/app/panel/acciones-cierre.ts";
const SET = "\\bset\\b[^`;]*?\\b";
const ESCRIBE = [
  /(?:insert into|update|delete from)\s+(?:business_hours|special_hours|reservation_settings|reservation_blocks)\b/gi,
  new RegExp(`${SET}(?:closed_on|temp_closed_until|weekly_schedule|takes_bookings|show_on_page|hidden_by_admin|svc_model|modules_off)\\s*=`, "gi"),
  /update businesses\b[^`;]*?\bset\b[^`;]*?\bstatus\s*=\s*(?:'(?:hidden|suspended|closed|merged)'|\$\d)/gi,
  /update businesses\b[^`;]*?\bset\b(?:(?!\bwhere\b)[^`;])*?\bcategory_id\s*=/gi,
  /\bmodules_on\s*=[^`;]*?'(?:citas|rsv|svc)'/gi,
  /update business_members\b[^`;]*?\bstatus = 'removed'/gi,
  /update items set [^`;]*?\b(?:sell = \$\d+|removed_at = now\(\))[^`;]*?'svc'/gi,
  /delete from staff_services\b/gi,
];
// Los que no pasan por la puerta: «archivo › función», y por qué.
const APARTE = new Set([
  "apps/web/app/(app)/publica/acciones.ts › *",             // el alta: un negocio que nace no tiene reservas
  "apps/web/lib/puestos.ts › hoyNoAbrimos",                 // el mercado de pulgas no lleva citas ni mesas; cancela y avisa sus apartados ahí mismo
  "apps/web/app/admin/acciones-negocios.ts › reabrir",      // abrir no deja a nadie fuera
  "apps/web/lib/cerrar-hoy.ts › ponerCierreDeHoy",          // la escritura de «Cerrar por hoy»: solo la llama acciones.ts › cerrarPorHoy, por la puerta (abajo)
  "apps/web/lib/fila-hoy.ts › ajustarFila",                 // la fila de hoy (queue_*): no es un horario
  "apps/web/lib/fila-hoy.ts › pausarFila",
  "apps/web/lib/fila-hoy.ts › barrerFila",                  // los que esperan en la fila de hoy (walkin_queue): no es el negocio ni su horario
  "apps/web/app/panel/acciones-reservas.ts › mesaPaso",     // cancela una mesa por «Ese día cerramos» y cierra ese día en la misma transacción: las demás de ese día salen en Hoy para decidir
  "apps/web/app/panel/acciones-equipo.ts › equipoCancelar", // una invitación que nadie aceptó: no tiene citas
  "apps/web/app/panel/acciones-equipo.ts › equipoResponder", // quien pidió unirse y no entró: no tiene citas
  "apps/web/lib/equipo-invitacion.ts › aceptarEquipo",      // quien entra al equipo: no tiene citas todavía
  "apps/web/app/panel/acciones-equipo.ts › retirar",        // solo la escritura: cada uno que la llama va por la puerta (abajo)
  "apps/web/lib/equipo-salida.ts › *",                      // la segunda mitad de quitar a alguien: solo sin ninguna cita por delante (abajo)
  "apps/web/lib/negocio-cambios.ts › ponerDueno",           // cambia el dueño: nadie se frena, sus citas salen en Hoy porque se calculan siempre (regla 5)
  "apps/web/lib/negocio-cambios.ts › aplicarFusion",        // el duplicado con algo vivo no se fusiona
  "apps/web/lib/vivienda-textos.ts › decidirTexto",         // vivienda justa: quita la nota escrita de un día especial, no el día ni sus horas
  "apps/web/app/admin/acciones-colas.ts › decidirReclamo",  // cambia el dueño: lo mismo que ponerDueno
  "apps/web/lib/pausas.ts › revisarModulo",                 // solo la llama ayuda-estafa.ts, en el mismo camino
  "apps/web/lib/pausas.ts › levantarModulo",                // quita una pausa, o deja la que ya había debajo: nada nuevo se frena
  "apps/web/lib/pausas.ts › moduloDebajo",                  // con una revisión arriba el módulo ya está en pausa: solo anota la otra debajo
  "apps/web/lib/ayuda-estafa.ts › *",                       // la pausa por posible estafa: su propio camino, que ya decide lo vivo (S-40)
]);
// La función del archivo que lleva la puerta puesta para todas las suyas: hacer(…, true) en el panel; hacer(…, false, V) en el Super Admin.
const PUERTAS = ["await mirando(a, ", "await mirandoEn(c, "];
const trozo = (s, desde) => { const i = s.indexOf(desde); if (i < 0) return ""; const j = s.indexOf("\nexport ", i + 10); return s.slice(i, j < 0 ? undefined : j); };

// La última transacción que se abrió antes de escribir es la de la puerta: con dos en la misma función, la otra no tapa a la que no mira.
const suelta = (t) => Math.max(...PUERTAS.map((p) => t.lastIndexOf(p))) < t.lastIndexOf("await tx(");

export function horarioMiraDentro({ existsSync, falla, sinComent, archivos }) {
  for (const f of [F, R, M, A]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del cierre con reservas dentro");
  const plano = (s) => s.replace(/\s+/g, " "), si = (t, ...p) => p.every((x) => t.includes(x));
  // (1)
  let vistos = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/(app|lib)\/.*\.tsx?$/.test(x) && existsSync(x))) {
    const s = sinComent(f);
    for (const R1 of ESCRIBE) for (const m of s.matchAll(R1)) {
      const antes = s.slice(0, m.index), k = [...antes.matchAll(/(?:^|\n)(?:export )?async function (\w+)/g)].pop(), fn = k?.[1] ?? "?";
      vistos++;
      if (APARTE.has(`${f} › *`) || APARTE.has(`${f} › ${fn}`)) continue;
      if (/^update reservation_blocks$/i.test(m[0].replace(/\s+/g, " ")) && /^ set removed_at = now\(\)/.test(s.slice(m.index + m[0].length))) continue; // quitar un cierre
      const cuerpo = k ? s.slice(k.index, (() => { const j = s.indexOf("\n}\n", m.index); return j < 0 ? undefined : j; })()) : "";
      if (PUERTAS.some((p) => cuerpo.includes(p)) || (/hacer\(/.test(cuerpo) && /\}, true(?:\);|, async \(a\) => )|, false, (?:V|\{ dentro: \[\] \})\);/.test(cuerpo) && PUERTAS.some((p) => s.includes(p)))) continue;
      falla(G, f, antes.split("\n").length, `${fn} cambia algo que puede dejar reservas sin resolver sin pasar por la puerta: mirando(a, …) o mirandoEn(c, …)`);
    }
  }
  for (const f of archivos.filter((x) => /^apps\/web\/(app|lib)\/.*\.tsx?$/.test(x) && existsSync(x) && x !== "apps/web/lib/cerrar-hoy.ts")) for (const m of sinComent(f).matchAll(/\bponerCierreDeHoy\(/g))
    if (!/await mirando\(a, async \(c\) => \{\s*await $/.test(sinComent(f).slice(0, m.index))) falla(G, f, 0, "«Cerrar por hoy» se escribe sin mirar las reservas que deja dentro");
  if (vistos < 30) falla(G, F, 0, `solo se encontraron ${vistos} sitios que escriben un horario: la búsqueda dejó de ver`);
  const cierre = trozo(sinComent("apps/web/app/admin/acciones-negocios.ts"), "export async function cierreTemporal");
  if (!cierre.includes("await avisarCierreDentro(id,")) falla(G, "apps/web/app/admin/acciones-negocios.ts", 0, "el cierre temporal no avisa al negocio de lo que tiene dentro");
  // (2)
  const fu = sinComent(F), g = plano(trozo(fu, "export async function mirandoEn")), cand = plano(trozo(fu, "export async function candados"));
  const enOrden = (t, f, que, ...o) => { let i = 0; for (const x of o) { i = t.indexOf(x, i); if (i < 0) { falla(G, f, 0, `${que}: ya no hace, en este orden, «${x}»`); return; } i += x.length; } };
  enOrden(g, F, "la puerta", "await candados(c, negocio);", "await mirar(c, negocio)", "await escribir();", "await mirar(c, negocio)", "insert into booking_decisions", "dentro: unaPorReserva(nuevas)");
  if (!plano(fu).includes("return tx((c) => mirandoEn(c, negocio, () => escribir(c)));")) falla(G, F, 0, "guardar y mirar van en la misma transacción");
  const pos = ["'cita:'", "'mesa:'", "'ver:'"].map((x) => cand.indexOf(x)); if (pos.some((p) => p < 0) || pos[0] > pos[1] || pos[1] > pos[2]) falla(G, F, 0, "los candados de citas, mesas y visitas no van los tres y en ese orden");
  if (/\b(update|insert into|delete from)\s+\w/i.test(fu.replace(/for update|do update set/gi, "").replace("insert into booking_decisions", ""))) falla(G, F, 0, "la cuenta escribe: solo mira y anota lo que queda por decidir");
  if (!si(plano(sinComent(M)), "await guardarMirando(id, escribir)", 'accesoPanel(id, "ord")', "lista: ord ? L.lista : null", "if (!ord) await avisarPorDecidir(id, g.dentro,")) falla(G, M, 0, "quien no ve pedidos y citas recibiría la lista, o quien decide no recibiría el aviso");
  // (3)
  const cf = plano(sinComent("apps/web/lib/citas-flujo.ts")), rs = plano(sinComent("apps/web/lib/reservas.ts")), vi = plano(sinComent("apps/web/lib/visitas-inm.ts"));
  if (!si(cf, "if (ok && (await cierraA(c, o, o.ymd, hm2m(o.hm)))) return", "if (await cierraA(c, { ...o, mid: con }, p.ymd, p.m)) return")) falla(G, "apps/web/lib/citas-flujo.ts", 0, "una cita se acepta a una hora que ya cerró");
  if (!/paso === "confirmar" && \(await cierraMesa\(/.test(rs) || (rs.match(/await cierraMesa\(/g) ?? []).length < 3) falla(G, "apps/web/lib/reservas.ts", 0, "una mesa se acepta a una hora que ya cerró (confirmar, enviar y aceptar la otra hora)");
  if (!/paso === "confirmar" && \(await cierraVis\(/.test(vi) || (vi.match(/await cierraVis\(/g) ?? []).length < 2) falla(G, "apps/web/lib/visitas-inm.ts", 0, "una visita se acepta a una hora que ya cerró");
  // (4)
  const re = plano(sinComent(R));
  for (const m of re.matchAll(/update operations set (?!details = )/g)) falla(G, R, 0, `resolver cambia una reserva por su cuenta: ${re.slice(m.index, m.index + 60)}`);
  if (/\bpayments\b|\brefunds\b|devolver|seDebe|capturar/.test(re)) falla(G, R, 0, "resolver toca dinero: lo hace la función de cada motor");
  if (!si(re, "cancelarCitaNegocio(negocio, n, motivo, yo, pagar,") || !plano(sinComent(A)).includes('!!(await accesoPanel(a.negocio.id, "pay"))')) falla(G, A, 0, "se cancela con depósito sin preguntar por el permiso de Cobros");
  // (5)
  enOrden(plano(trozo(sinComent(R), "export async function decidir")), R, "decidir", "salidasDe(x, pagar).includes(d.que)", "insert into booking_decisions", "await cumplir(");
  const cu = re.slice(re.indexOf("async function cumplir("), re.indexOf("async function hacerla("));
  enOrden(cu, R, "cumplir una decisión", "set tries = tries + 1, next_at = now() +", "done_at is null and what is not null and next_at <= now()", "z.clave === f.clave", "const paga = f.pagar && (await sigueCobrando(f));", "salidasDe(x, paga).includes(f.que)", "await hacerla({ ...f, pagar: paga }", "avisarPorDecidir(f.biz, [x]");
  if (!/const sigueCobrando = [^`]*`select equipo_hoy_puede\(\$1, \$2::uuid, array\['pay'\]\) or exists \(/.test(re)) falla(G, R, 0, "cumplir una decisión no vuelve a mirar el permiso de Cobros");
  if (!si(plano(sinComent(A)), 'accesoPanel(id, "ord")') || /export async function \w+\([^)]*\)[^{]*\{(?! const a = await entrar\(id\); if \(!a\) return)/.test(plano(sinComent(A)).replace(/Promise<[^{]*?(?:\{[^}]*\}[^{]*?)*> \{/g, "{"))) falla(G, A, 0, "una acción de decidir no entra con «Hoy y pedidos»");
  const EQ = "apps/web/app/panel/acciones-equipo.ts", eqs = existsSync(EQ) ? sinComent(EQ) : "", llaman = [...eqs.matchAll(/(async function )?\b(?:retirar|empezarSalida)\(/g)].filter((m) => !m[1]);
  if (llaman.length < 3) falla(G, EQ, 0, "no encuentro quién saca a alguien del equipo (retirar)");
  for (const m of llaman) { const antes = eqs.slice(0, m.index), fn = antes.slice(antes.lastIndexOf("async function ")); if (!PUERTAS.some((p) => fn.includes(p)) || suelta(fn)) falla(G, EQ, antes.split("\n").length, "sacar a alguien del equipo sin mirar lo que deja dentro: mirando(a, …) o mirandoEn(c, …)"); }
  const ES = "apps/web/lib/equipo-salida.ts", sal = existsSync(ES) ? plano(sinComent(ES)) : "";
  if (!/leaving is not null and m\.status = 'active' and not \$\{LE_QUEDA\}`, \[m\.id\]/.test(sal)) falla(G, ES, 0, "la baja del equipo se da con citas por delante");
  if (!sal.includes("set takes_bookings = false, panel_access = '{}', leaving =")) falla(G, ES, 0, "quien está saliendo del equipo sigue recibiendo citas o con su acceso");
  for (const [f, t] of [["apps/web/lib/ficha.ts", "hidden_by_admin is null and leaving is null"], ["apps/web/lib/citas.ts", "m.hidden_by_admin is null and m.leaving is null and b.svc_model = 'chair'"]]) if (!plano(sinComent(f)).includes(t)) falla(G, f, 0, "quien está saliendo del equipo sigue en la página");
}
