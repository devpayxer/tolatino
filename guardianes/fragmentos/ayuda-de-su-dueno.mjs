/* 1 ene · Una ayuda es de quien tenía el negocio cuando se vendió (lib/ayuda-de-quien, la regla de Cobros y del cierre): todo lo que el negocio lee o toca de ella mira de quién es, y lo que queda abierto
   de antes lo atiende el equipo. Al revés: pruebas/alreves/alrevesAyudaDeSuDueno.cjs. Prueba: pruebas/e2e/ayuda-de-su-dueno.cjs. */
import { readdirSync } from "node:fs";
const G = "ayudaDeSuDueno";
export const NOMBRE = G;
const W = "apps/web", R = `${W}/lib/ayuda-de-quien.ts`, S = `${W}/lib/de-quien-sql.ts`, MQ = `${W}/lib/mesa-qr-cobro.ts`, MY = `${W}/lib/mayoreo.ts`, AY = `${W}/lib/ayuda.ts`, AC = `${W}/lib/ayuda-cita.ts`, NC = `${W}/lib/negocio-cambios.ts`, AP = `${W}/app/panel/acciones-pedidos.ts`, CN = `${W}/lib/citas-no-atendida.ts`, CL = `${W}/lib/cita-no-llego.ts`, CO = `${W}/app/admin/acciones-colas.ts`;
// Lista cerrada: la ficha en revisión y «Posible estafa» (del equipo), la visita de garantía (la pide el cliente, con lo suyo) y las faltas de un consultorio (ahí `h` son sus ajustes).
const FUERA = [`${W}/lib/ayuda-estafa.ts`, `${W}/lib/admin-colas.ts`, `${W}/lib/visita-garantia.ts`, `${W}/lib/salud-faltas.ts`];
export function ayudaDeSuDueno({ existsSync, falla, sinComent, readFileSync }) {
  const no = (f, m) => falla(G, f, 0, m), SITIOS = { [AY]: 5, [AC]: 6, [CN]: 1, [CL]: 1, [CO]: 1, [`${W}/lib/ayuda-plan.ts`]: 1, [`${W}/lib/lugar-pedido.ts`]: 2, [`${W}/lib/garantia-reclamo.ts`]: 1, [`${W}/lib/fotos-privadas.ts`]: 1, [`${W}/lib/boletos-despues.ts`]: 1, [`${W}/lib/ve-telefono.ts`]: 1, [`${W}/app/api/ayuda/foto/[id]/route.ts`]: 1 };
  for (const f of [R, S, NC, AP, MQ, MY, ...Object.keys(SITIOS)]) if (!existsSync(f)) return no(f, "ya no está: el guardián se quedó sin qué mirar");
  const r = sinComent(R), s = sinComent(S);
  if (!s.includes("`(not negocio_tuvo_otro_dueno(${p}.business_id) or not coalesce(operacion_de_dueno_anterior(${p}.business_id, ${p}.operation_id), true))`") || !s.includes("`(${VENTA_DE_HOY(h)} or ${VISITA_DE_HOY(h)})`")) no(S, "la regla es la de Cobros y del cierre, y sin saber de quién es no se enseña; cambiarla es decisión del fundador");
  if (!s.includes("`(${h}.reason in ('noatendio', 'sifui') and exists (select 1 from operations ov") || !s.includes("negocio_dueno_al(ov.business_id, coalesce(ov.done_at, ov.scheduled_at)) = cuenta_que_queda(bv.owner_user_id)")) no(S, "solo «No me atendieron» y «Sí fui» son de quien atendió la visita a esa hora");
  if (!/h\.status = 'open'[^`]*and not \$\{AYUDA_DE_HOY\(\)\} for update of h skip locked/.test(r) || !r.includes("insert into queue_items")) no(R, "lo de antes que espera respuesta pasa al equipo, con su caso");
  for (const [f, n] of Object.entries(SITIOS)) if ((sinComent(f).match(/\$\{AYUDA_DE_HOY\(/g) ?? []).length !== n) no(f, `tiene que mirar de quién es la ayuda en ${n} ${n === 1 ? "sitio" : "sitios"} (AYUDA_DE_HOY)`);
  // Ninguna consulta nueva toma ayudas por su negocio sin la regla.
  const anda = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === ".next" ? [] : e.isDirectory() ? anda(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of [...anda(`${W}/lib`), ...anda(`${W}/app`)]) { if (FUERA.includes(f) || !readFileSync(f, "utf8").includes("help_requests h")) continue;
    for (const m of sinComent(f).matchAll(/h\.business_id = \$\d/g)) if (!/^[^`]*AYUDA_DE_HOY\(/.test(sinComent(f).slice(m.index))) no(f, "toma ayudas por su negocio sin mirar de quién son (AYUDA_DE_HOY)"); }
  if ((sinComent(AC).match(/return NO_ESTA;/g) ?? []).length !== 3) no(AC, "no se acepta una devolución en persona (ni una rebaja) que ofreció quien ya no está: la arregla el equipo");
  const ay = sinComent(AY), ac = sinComent(AC);
  if (!ay.includes('if (tpl === "biz_help" && !h.deHoy) return;') || !ac.includes('if (!h || (tpl.startsWith("biz_") && !h.deHoy)) return;')) no(AY, "el aviso al negocio solo sale si la ayuda es suya");
  if (!ay.includes("await pasarLoDeAntes(c, o.business_id, o.id);") || !ac.includes("await pasarLoDeAntes(c, o.business_id, o.id);")) no(AY, "al pedir ayuda por algo de antes, la atiende el equipo desde el principio");
  if (ac.indexOf("await pasarLoDeAntes(c, o.business_id, o.id);") < ac.indexOf("if (alEquipo) {")) no(AC, "un caso urgente entra a la cola con su prioridad alta: lo de antes se pasa después");
  for (const f of [CN, CL]) if (!/if \(o\.deHoy\) await avisarNegocio\(/.test(sinComent(f))) no(f, "el aviso de cómo terminó solo le llega al negocio si la ayuda es suya");
  const nc = sinComent(NC); if (!/if \(b\.owner !== uid\) await \(await import\("\.\/ayuda-de-quien"\)\)\.pasarLoDeAntes\(c, bid\);\s*await cerrarVivos/.test(nc)) no(NC, "al cambiar el dueño, las ayudas abiertas pasan al equipo");
  for (const [f, x] of [[AP, "if (!p.suyo) return no("], [MQ, "if (!o.deHoy) return no("], [MY, 'if (o.status === "done" && !(await c.query']]) if (!sinComent(f).includes("${VENTA_DE_HOY(") || !sinComent(f).includes(x)) no(f, "devolver dinero de un pedido que vendió otra persona lo decide el equipo");
  if (!sinComent(`${W}/app/api/ayuda/foto/[id]/route.ts`).includes("if (!ok && m.biz && !m.reservada && m.deHoy)")) no(R, "la foto de una ayuda la ve el negocio solo si es suya");
}
