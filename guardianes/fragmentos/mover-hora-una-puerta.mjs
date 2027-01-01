// 22 dic (Citas · salidas, docs/diseno/plan/citas-dinero-salidas.md) · Guardián moverHoraUnaPuerta. El fallo real: cuatro sitios cambiaban a mano la hora de una cita; dos no movían la
// franja de la visita y uno no soltaba los recordatorios de la hora de antes.
//   (1) la hora de una cita la escribe SOLO moverHora (apps/web/lib/citas-salidas.ts); los demás archivos de abajo mueven otra clase de operación, nunca una cita;
//   (2) moverHora mueve la franja y olvida los recordatorios, el «voy tarde» y el aviso de espera, y solo de una cita que no ha empezado;  (3) los cuatro caminos la usan, y aceptar la
//   hora del negocio vuelve a mirar a la persona y la hora;  (4) lo que vuelve al cancelar es UNA cuenta (alCancelar) para la acción y la pantalla, y cerrar una cita sin marcar no cobra nada, y devuelve solo por seDebe (KC).
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesMoverHora.cjs. Lo que pasa de verdad: pruebas/e2e/cita-salidas.cjs.
const G = "moverHoraUnaPuerta";
export const NOMBRE = G;
const L = "apps/web/lib/", S = `${L}citas-salidas.ts`, F = `${L}citas-flujo.ts`, C = `${L}citas.ts`, V = `${L}visitas-cambio.ts`;
const OTRAS = ["catering" /* C-8a: la fecha de la propuesta que la persona aceptó */, "evento-privado", "fiestas-reservas", "inscripciones", "noche-reservas", "reparto-envios", "reservas", "viajes", "viajes-cambios", "visitas-inm"].map((x) => `${L}${x}.ts`);
const u = (t) => t.replace(/\s+/g, " ");

export function moverHoraUnaPuerta({ existsSync, falla, sinComent, archivos }) {
  for (const f of [S, F, C, V]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de las salidas de una cita");
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    const t = sinComent(f);
    for (const m of t.matchAll(/update operations\b/g)) {
      const z = t.indexOf("`", m.index), q = t.slice(m.index, z < 0 ? undefined : z);
      if (f === S || !/\bscheduled_at\s*=/.test(q.split(/\bwhere\b/)[0]) || (OTRAS.includes(f) && !/'appointment'/.test(q))) continue;
      falla(G, f, t.slice(0, m.index).split("\n").length, "cambia la hora de una cita a mano: se mueve con moverHora (lib/citas-salidas.ts)");
    }
  }
  const s = sinComent(S), fn = (t, n) => { const i = t.search(new RegExp(`(export )?async function ${n}\\(|export function ${n}\\(`)); return i < 0 ? "" : u(t.slice(i, t.indexOf("\n}", i))); };
  const mo = fn(s, "moverHora"), fl = u(sinComent(F)), usos = (t) => t.split("await moverHora(").length - 1;
  if ((s.match(/\bscheduled_at\s*=/g) ?? []).length !== 1 || !/scheduled_at = \$\{at\}, late_notice_at = null, details = \(\$\{WIN_CON\}\) - 'rec24' - 'rec2' - 'late' - 'espera' - 'plazoAntes' - 'sm'/.test(mo) || !/jsonb_build_object\('win', \$3::int \+ 120\)/.test(s))
    falla(G, S, 0, "moverHora: con la hora se mueve la franja y se olvidan los recordatorios, el «voy tarde», el aviso de espera y lo que se le preguntó de antes");
  if (!/kind = 'appointment' and status in \('pending', 'change_proposed', 'confirmed'\) and coalesce\(status_detail, ''\) = any\(case when \$6::boolean then array\['', 'road'\] else array\[''\] end\) returning/.test(mo) || !/x\.tarde === true, x\.con \?\? null\]/.test(mo)) falla(G, S, 0, "moverHora: solo mueve una cita viva que no ha empezado (en camino, solo la hora tardía que aceptó el cliente)");
  // 24 dic (S-87) · «tarde» la manda un solo sitio: el sí del cliente a la hora que el negocio propuso, con el negocio en camino y a domicilio.
  const tardes = [F, C, V, `${L}citas-negocio.ts`, `${L}citas-no-atendida.ts`, `${L}planes.ts`].filter((x) => existsSync(x)).flatMap((x) => (sinComent(x).match(/\bmoverHora\([^{]*\{[^{}]*\btarde\b/g) ?? []).map(() => x));
  if (tardes.length !== 1 || tardes[0] !== F || !/tarde = o\.status === "confirmed" && o\.detail === "road" && aDom\(o\.det\), firme/.test(fl) || !/confirma: true, tarde, por: \{ evento: "alt_accepted"/.test(fl)) falla(G, F, 0, "una cita «en camino» cambia de hora solo con el sí del cliente a la que propuso el negocio");
  if (/_cents|pay_mode|payments/.test(mo)) falla(G, S, 0, "moverHora: solo mueve la hora, nunca toca el dinero");
  for (const [f, n] of [[F, 2], [C, 1], [V, 1]]) if (usos(sinComent(f)) < n) falla(G, f, 0, `los caminos que cambian la hora usan moverHora (aquí, ${n})`);
  const a = fl.indexOf("if (!p.viva) return no("), b = fl.indexOf("const libre = await sigueLibre(c, o, p.ymd, p.m, con); if (libre) return"), d = fl.indexOf("confirma: true");
  if (a < 0 || b < a || d < b) falla(G, F, 0, "aceptar la hora del negocio mira, dentro del candado, el plazo, la persona y la hora");
  if (!/const S = alCancelar\(o\), nadie = S\.razon === "no_llego", lic = S\.razon === "lic_vencida";/.test(fl) || !/cancelar: alCancelar\(S\)/.test(sinComent(C))) falla(G, F, 0, "qué vuelve al cancelar sale de alCancelar, en la acción y en la pantalla");
  // 23 dic · Un cambio tardío lo acepta el negocio aunque confirme al instante: si no, mover la cita y cancelarla después devolvería el depósito que se perdía. En los dos motores.
  if (!/if \(o\.status === "pending" \|\| \(A\.x\.pol\.auto && !cambioTarde\(o, A\.x\.pol\.cxh\)\)\) \{/.test(sinComent(V)) || !/if \(cam\.status === "pending" \|\| \(quien\.auto && !cambioTarde\(cam, P\.x\.pol\.cxh\)\)\) \{/.test(sinComent(C))
    || !/cambioTarde = \([^)]*\): boolean => o\.status === "confirmed" && o\.mins < cxh \* 60;/.test(sinComent("apps/web/lib/cambio-cita.ts"))) falla(G, V, 0, "un cambio de hora tardío no se confirma solo: lo acepta el negocio");
  const al = fn(s, "alCancelar");
  if (!/bellDom\(o\.det\) && !d && o\.fin >= o\.nl_min \? "no_llego"/.test(al) || !/aDom\(o\.det\) && \(!d \|\| road\) && o\.fin >= o\.nl_min \? "no_llego" : conf && \(!d \|\| road\) && o\.det\.lic_vencida \? "lic_vencida" : road \? "camino"/.test(al) || !/razon === "tarde" \|\| razon === "camino"/.test(al)) falla(G, S, 0, "alCancelar: «no llegó» solo a domicilio y pasado su tiempo; en camino, cuenta como tarde");
  // 23 dic (Hogar H-1b, reglas 3 y 4c de docs/diseno/plan/plazo-del-negocio.md) · Una solicitud vencida no revive al moverla, su tope sale del envío original, y cancelar gratis porque el
  // negocio confirmó tarde vale solo antes de la hora y para quien eligió la hora antes de que empezara el plazo con costo.
  if (!/plazo_cita\(q\.business_id, \$\{at\}, q\.sent_at\)/.test(mo) || !/\(status <> 'pending' or \(coalesce\(respond_by > now\(\), true\) and \$\{CABE_MOVER\}\)\)/.test(mo)) falla(G, S, 0, "moverHora: la solicitud vencida no revive y su plazo no pasa del tope desde que se envió");
  if (!/o\.conf_tarde && o\.mins_to > 0 \? "confirmo_tarde"/.test(al) || !/o\.confirmed_at > \$\{LIBRE_HASTA\}, false\) and \$\{LIBRE_HASTA\} > greatest\(o\.sent_at, \(select max\(e\.at\)/.test(u(s))) falla(G, S, 0, "cancelar gratis por una confirmación tardía: solo antes de la hora y si la eligió antes de que empezara el plazo con costo");
  const si = fn(s, "sinMarcar");
  if (!si || /devolver|soltarRetencion|cobrarOperacion|update payments|insert into (payments|refunds)/.test(si) || !/status = 'expired', status_detail = 'sinmarcar'/.test(si)) falla(G, S, 0, "cerrar una cita sin marcar no cobra nada nuevo, y lo que vuelve va solo por seDebe y saldar");
}
