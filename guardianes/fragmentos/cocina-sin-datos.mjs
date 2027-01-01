/* C-4b (E1 y E2; 1505) · La pantalla de la cocina ve platos, notas y alergia: nunca quién pidió, su teléfono, su dirección ni el dinero. El ticket lleva el nombre de pila (o quién recibe) y las cuentas, nunca
   teléfono ni dirección. Los dos, solo para quien atiende pedidos en ese negocio. Al revés: pruebas/alreves/alrevesCocinaSinDatos.cjs. */
const G = "cocinaSinDatos";
export const NOMBRE = G;
const L = "apps/web/lib/cocina-estaciones.ts", AC = "apps/web/app/panel/acciones-comida.ts";
export function cocinaSinDatos({ existsSync, falla, sinComent, ultimaFn }) {
  for (const f of [L, AC]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), l = sinComent(L), ac = sinComent(AC), trozo = (n) => { const i = l.indexOf(`export async function ${n}(`); if (i < 0) { no(L, `falta ${n}`); return ""; } const j = l.indexOf("\nexport ", i + 10); return l.slice(i, j < 0 ? undefined : j); };
  const coc = trozo("cocinaDe"), tik = trozo("ticketDe"), he = trozo("estacionHecha");
  if (/\busers\b|user_id|first_name|last_name|phone|telefono|_cents|details|recibe|user_addresses/.test(coc)) no(L, "la pantalla de la cocina no lee quién pidió, su teléfono, su dirección ni el dinero");
  if (!coc.includes("where b.id = $1 and atiende_pedidos(b.id, $2::uuid)`") || !coc.includes("if (!b) return null;") || !coc.includes("where o.business_id = $1 and o.kind = 'order'")) no(L, "la cocina es solo de su negocio y de quien atiende pedidos ahí");
  if (/last_name|phone|telefono|details|user_addresses|\.email/.test(tik)) no(L, "el ticket no lleva teléfono, dirección ni apellido");
  if (!tik.includes("o.business_id = $1 and o.number = $2") || !tik.includes("atiende_pedidos(o.business_id, $3::uuid)") || !tik.includes("soloLectura()")) no(L, "el ticket es solo de su negocio y de quien atiende pedidos ahí, y no del equipo que mira");
  if ((coc.match(/VE_LA_NOTA\("o"\)/g) ?? []).length < 2 || (tik.match(/VE_LA_NOTA\("o"\)/g) ?? []).length < 2 || !coc.includes("mira ? f.lineas.map((l) => ({ ...l, i: null }))")) no(L, "las notas, solo mientras el negocio las puede ver y nunca al equipo que mira");
  if (!he.includes("atiende_pedidos(o.business_id, $3::uuid)") || !he.includes("where o.business_id = $1 and o.number = $2") || /update operations\b/.test(he)) no(L, "«hecho» lo dice quien atiende pedidos ahí, y no mueve el pedido");
  for (const [f, p] of [["topeFranja", "cat"], ["estacionGuardar", "cat"], ["estacionQuitar", "cat"], ["estacionPlatos", "cat"], ["cocinaHecha", "ord"]]) {
    const i = ac.indexOf(`export async function ${f}(`); if (i < 0 || !new RegExp(`await entrar\\(id, "${p}"\\);\\s*if \\(!a\\) return SIN_ACCESO;`).test(ac.slice(i, i + 400))) no(AC, `${f} pide su permiso antes de tocar nada`); }
  if (!/e\.business_id = o\.business_id/.test(String(ultimaFn("operation_estaciones_antes") ?? "")) || !/e\.business_id = new\.business_id/.test(String(ultimaFn("item_estacion_antes") ?? ""))) no("packages/db/migrations", "la base no deja mezclar platos, pedidos y estaciones de dos negocios");
}
