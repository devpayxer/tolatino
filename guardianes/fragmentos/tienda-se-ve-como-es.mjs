// 23 dic (TIE-0, S1, S2, S5 y S6; docs/diseno/plan/tiendas-completa.md; decisión FL; permisos y dinero: nace con su «al revés») · Guardián tiendaSeVeComoEs.
// Lo que se vio en pantalla: un producto marcado «Agotado» se apartaba (#A-9513), lo de 21+ y lo de «solo en la tienda» desaparecían de la página, lo que va en plan
// con el plan apagado también, y los días de cambio que la tienda pone no salían en ningún sitio. Afirma:
//   (a) AGOTADO_SQL manda en los tres caminos de lib/apartados*.ts: la lista sale en 0 (también las tallas y lo de encargo), y apartar() y encargar() dicen que no
//       con el artículo leído en la transacción, antes de retener la tarjeta;
//   (b) la vitrina es exactamente lo que se ve y NO se aparta (PRODUCTO_MERCADO_VIVO sin ARTICULO_TIENDA_VIVO), y lib/tienda-vitrina.ts no la lee nadie que aparte o cobre;
//   (c) la página la enseña sin nada que tocar para apartar, y dice los días de cambio en la nota y en la hoja del producto.
// Al revés: pruebas/alreves/alrevesTiendaSeVe.cjs. De punta a punta: pruebas/e2e/tie0-tienda.cjs y tie0-tienda-ui.cjs.
import { readdirSync } from "node:fs";
export const NOMBRE = "tiendaSeVeComoEs";

export function tiendaSeVeComoEs({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", AP = `${W}/lib/apartados.ts`, AE = `${W}/lib/apartados-encargo.ts`, V = `${W}/lib/tienda-vitrina.ts`, T = `${W}/app/(app)/n/[id]/Tienda.tsx`, P = `${W}/app/(app)/n/[id]/page.tsx`;
  for (const f of [AP, AE, V, T, P]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la tienda");
  const no = (f, t) => falla(G, f, 0, t), ap = sinComent(AP), ae = sinComent(AE), v = sinComent(V), t = sinComent(T);
  const tramo = (s, a, z) => { const i = s.indexOf(a), j = i < 0 ? -1 : s.indexOf(z, i); return i < 0 ? "" : s.slice(i, j < 0 ? undefined : j); };

  // (a) · «Agotado» cierra el apartado y el encargo.
  const lista = tramo(ap, "export async function tiendaVenta(", "\nexport ");
  if (!lista.includes('${AGOTADO_SQL("i", RELOJ("i"))} as ago') || !/ago \? \{ quedan: 0, tallas: x\.tallas\.map\(\(t\) => \(\{ \.\.\.t, quedan: 0 \}\)\) \} : x\.encargo \?/.test(lista))
    no(AP, "tiendaVenta: lo marcado «Agotado» sale en 0, también por encargo y en cada talla");
  const camino = (f, s, ini, corte) => {
    const c = tramo(s, ini, corte), lee = c.indexOf('${AGOTADO_SQL("items", RELOJ("items"))} as ago from items'), dice = c.search(/if \(ago\) return \{ ok: false, msg: agotado\(ago\.n\)/), cobra = c.indexOf("retenerPedido(");
    if (lee < 0 || dice < lee || cobra < dice || !/const ago = [^\n]*\.find\(\(x\) => x\.ago\);/.test(c)) no(f, `${ini.match(/function (\w+)/)[1]}: lo marcado «Agotado» se rechaza en la transacción, antes de retener la tarjeta`);
  };
  camino(AP, ap, "export async function apartar(", "\nexport ");
  camino(AE, ae, "export async function encargar(", "\nexport ");

  // 24 dic · Y otra talla de algo agotado (estaAgotado), con la misma regla y el artículo tomado.
  if (!/const estaAgotado = [^\n]*\n[^\n]*\$\{AGOTADO_SQL\("items", RELOJ\("items"\)\)\} as ago from items [^\n]*for update/.test(ap)) no(AP, "estaAgotado: otra talla de lo marcado «Agotado» ni se ofrece ni se acepta (AGOTADO_SQL, con el artículo tomado)");

  // (b) · La vitrina: lo que se ve y no se aparta.
  if (!v.includes('and ${PRODUCTO_MERCADO_VIVO("i")} and i.price_cents > 0') || !v.includes(`and not coalesce(\${ARTICULO_TIENDA_VIVO("i")} and ($2::boolean or i.shop_kind is distinct from 'plan'), false)`))
    no(V, "la vitrina es lo que se ve (PRODUCTO_MERCADO_VIVO) menos lo que se aparta (ARTICULO_TIENDA_VIVO; lo en plan, solo con el plan encendido)");
  if (!v.includes("${esAlcoholSql(\"i\")}") || !/coalesce\(i\.age_min > 0 or [^\n]* or i\.restricted = 'tabaco', false\) as edad/.test(v)) no(V, "lo de 21+ (edad, alcohol o tabaco) se dice");
  const ver = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? ver(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of [...ver(`${W}/lib`), ...ver(`${W}/app`)])
    if (f !== V && f !== P && /\bvitrinaTienda\(/.test(sinComent(f))) no(f, "la vitrina solo la enseña la ficha: de esa lista no se aparta ni se cobra");
  if (!/local: f\.cat === "NEG-TIENDA" \? await vitrinaTienda\(f\.id, !!plan\) : null/.test(sinComent(P))) no(P, "la ficha de una tienda trae su vitrina, con el plan de verdad");

  // (c) · La página.
  const sec = tramo(t, 'data-screen-label={serv ? "Tienda · servicios" : "Tienda · se compra en la tienda"}', "{c && nC > 0 ? (");
  // TIE-1 · Los servicios de la tienda van en su grupo, con el mismo trato: ninguno de los dos grupos deja apartar.
  if (!/local\.arts\.filter\(\(x\) => !x\.serv\), false\], \[E2\("Servicios en la tienda", "In-store services"\), local\.arts\.filter\(\(x\) => x\.serv\), true\]/.test(t)) no(T, "todo lo de la vitrina sale: lo que se compra y los servicios, cada uno en su grupo");
  if (!sec || !/<MenuItemRow [^>]*\boff\b/.test(sec) || !/"21\+ · SOLO EN LA TIENDA"/.test(sec)) no(T, "lo que se compra en la tienda sale con su precio y su etiqueta");
  if (/onOpen|onPlus|onMinus|onClick|agregar\(|<Button/.test(sec)) no(T, "lo que se compra en la tienda no lleva botón: nunca se aparta");
  if (!t.includes("{cambios ? ` ${cambios}` : \"\"}") || !/\{cambios && <div data-cambios/.test(t)) no(T, "los días de cambio de la tienda se dicen en la nota y en la hoja del producto");
  if ((t.match(/disabled=\{agotada \|\| falta/g) ?? []).length !== 2) no(T, "la hoja de un producto agotado no deja apartar ni encargar");
}
