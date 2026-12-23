// 23 dic (Fiestas · FI-1a, P3; decisión GO) · Guardián fiestasEquipo: el equipo cancela o cierra una fiesta (dinero y permisos), y qué proveedores bajan en la lista.
//   (1) equipoFiesta exige tx:aprobar, la ciudad, que no sea suya ni de su negocio y que no haya un caso abierto, ANTES de escribir, con el candado de la fiesta;
//   (2) la auditoría va en la misma transacción que el cambio, y el dinero después, con las llaves de siempre;
//   (3) cuentan al negocio solo las que él canceló o a las que no llegó, y se miran en la misma transacción en cada sitio que las escribe;
//   (4) nadie más escribe baja_hasta;
//   (5) Seguridad · S-46 y S-59: aceptar una fecha (el negocio, o el cliente otra hora) mira que el paquete siga publicado, bloqueado y antes que la fecha; y el servidor
//       no aparta un paquete en un día en que no se vende.
// Al revés: pruebas/alreves/alrevesFiestasDia.cjs. Prueba: pruebas/e2e/fi1a-equipo.cjs.
const G = "fiestasEquipo";
export const NOMBRE = G;
const E = "apps/web/lib/fiestas-equipo.ts", V = "apps/web/lib/fiestas-vigilar.ts", D = "apps/web/lib/fiestas-dia.ts", R = "apps/web/lib/fiestas-reservas.ts";
const u = (t) => t.replace(/\s+/g, " ");
const orden = (t, ...p) => { let i = 0; for (const x of p) { i = t.indexOf(x, i); if (i < 0) return false; i += x.length; } return true; };

export function fiestasEquipo({ readdirSync, existsSync, falla, sinComent }) {
  for (const f of [E, V, D, R]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del equipo en Fiestas");
  const t = u(sinComent(E)), v = u(sinComent(V));
  if (!orden(t, 'if (!s.puede("tx", "aprobar")) return no(', "await tx(")) falla(G, E, 0, "el equipo decide una fiesta sin el permiso de dinero");
  if (!t.includes("o.city_id = any($2::text[])") || !orden(t, "if (await esSuPersona(", "if (await esSuNegocio(", "pg_advisory_xact_lock(hashtext('fiesta:'", "leerFiesta(c, W, V, true)", "from help_requests where operation_id", "update operations set status")) falla(G, E, 0, "el equipo escribe una fiesta sin mirar antes su ciudad, si es suya, el candado o un caso abierto");
  if (!orden(t, "await puedeTerminar(c, o.id)", "await marcarTerminada(c, o.id)", 'action: "fiestas.cerrar"', "update operations set status = 'cancelled'", 'action: "fiestas.cancelar"', "await devolverTodo(") || !t.includes("`fbx-${numero}` : `fcx-${numero}`")) falla(G, E, 0, "la decisión del equipo va sin auditoría en su transacción, o el dinero sin su llave de siempre");
  if (!v.includes("o.confirmed_at is not null and o.cancel_reason in ('negocio', 'no_llego')")) falla(G, V, 0, "al negocio le cuentan fiestas que no canceló él");
  const n = (f) => (u(sinComent(f)).match(/await vigilarCancelan\(c,/g) ?? []).length;
  if (n(R) !== 1 || n(D) !== 2 || n(E) !== 1) falla(G, R, 0, "una fiesta que el negocio cancela o a la que no llega no se cuenta en la misma transacción");
  const r = u(sinComent(R)), viva = r.slice(r.indexOf("async function paqueteVivo("), r.indexOf("export async function responderFecha("));
  if (!viva.includes("from items where id = any($1::bigint[]) order by id for share`") || !viva.includes('v.length === l.length && v.every((x) => x.st === "live")')) falla(G, R, 0, "paqueteVivo no bloquea o no mira que el paquete siga publicado");
  for (const [fn, si] of [["responderFecha", 'if (paso !== "nopuedo" && !(await paqueteVivo(c, negocio, o0.id))) return no('], ["fiestaCliente", 'if (que === "aceptar" && !(await paqueteVivo(c, o0.biz, o0.id))) return no(']])
    if (!orden(r.slice(r.indexOf(`export async function ${fn}(`)), "await tx(", si, "await leerFiesta(c,", "update operations set status")) falla(G, R, 0, `${fn}: acepta una fecha sin mirar antes que el paquete siga publicado`);
  if (!orden(r.slice(r.indexOf("export async function pedirFecha(")), 'if (!vis && !seVendeEl(s, f.day)) { await c.query("rollback"); return no(', "pasarela.retener(")) falla(G, R, 0, "pedirFecha: aparta un paquete en un día en que no se vende");
  if (!orden(r.slice(r.indexOf("export async function pedirFecha(")), "ya = await yaEntro();", "a.amount_cents <> $3::int", "await soltarVerificacion(vieja.pi,", '.e !== "liberada") { await c.query("rollback"); return no(', "pasarela.retener(")) falla(G, R, 0, "pedirFecha: reusa la verificación del banco de otro depósito");
  if (!orden(viva, "from businesses where id = $1 for key share", "from items where id")) falla(G, R, 0, "paqueteVivo: el negocio se bloquea antes que el artículo");
  for (const raiz of ["apps/web/app", "apps/web/lib"]) for (const r of readdirSync(raiz, { recursive: true })) {
    const f = `${raiz}/${r}`;
    if (/\.tsx?$/.test(f) && f !== V && /set\s+baja_hasta|\(business_id, baja_hasta\)/.test(sinComent(f))) falla(G, f, 0, "escribe baja_hasta: es un derivado de lib/fiestas-vigilar.ts");
  }
}
