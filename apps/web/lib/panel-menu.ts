import "server-only";
import { cache } from "react";
import { db } from "./db";
import { qAcceso } from "./acceso-db";
import { LE_QUEDA_VIVO, TIPOS_VIVOS } from "./lo-vivo";
import { editorDe } from "./modulos-editor";
import { esperanRespuesta, PERMISO_PARTE, type ParteViva } from "./panel-vivo";
import { puedeParte, type Acceso } from "./panel";
import { TIENDA_CON_CITA } from "./citas-tienda";
import type { EntradaMenu, FuncionPanel, MenuLimpio } from "./panel-menu-comun";

/* 28 dic (LU) · El menú del panel nuevo: qué ve cada quien. Las reglas, una por una, están en docs/diseno/plan/panel-menu-reglas.md. Aquí se decide y al navegador llega la lista ya
   recortada; la pantalla la pinta sin volver a preguntar. Esconder una entrada no es el permiso: cada dirección sigue pasando por accesoPanel. Guardián panelMenuPorPermiso. */

/* Lo que hace falta del negocio para saber qué entradas aplican: nada de personas ni de dinero. */
type Negocio = { cat: string; mods: string[]; permite: string[]; pausa: string[]; vivo: string[]; pro: boolean; cola: boolean; vende: boolean; fogonCiudad: boolean; fogones: boolean; fogonVivo: boolean; envios: boolean; evtVivo: boolean; vacVivo: boolean; citaTienda: boolean; clientesComida: boolean };
const negocioDe = cache(async (id: string): Promise<Negocio | null> => (await db().query<Negocio>(
  `select b.category_id as cat, b.modules_on as mods, array(select jsonb_array_elements_text(coalesce(k.allowed_modules, '[]'::jsonb))) as permite, array(select jsonb_object_keys(coalesce(b.modules_off, '{}'::jsonb))) as pausa,
          ${TIPOS_VIVOS("b")} as vivo, coalesce(s.plan = 'pro', false) as pro, coalesce(s.plan = 'pro' and q.queue_on, false) as cola,
          (b.modules_on && array['pedidos', 'citas', 'rsv', 'cot', 'renta'] or coalesce(s.plan = 'pro' and q.queue_on, false) or ${LE_QUEDA_VIVO("b")}) as vende,
          flag_en_ciudad('comida.fogon', b.city_id) as "fogonCiudad", exists (select 1 from fogones f where f.business_id = b.id) as fogones,
          exists (select 1 from operation_encargos e join operations o on o.id = e.operation_id where e.clase = 'fogon' and o.business_id = b.id and o.status in ('pending', 'confirmed')) as "fogonVivo",
          flag_en_ciudad('reparto.envios', b.city_id) as envios, exists (select 1 from events e where e.business_id = b.id and e.status in ('live', 'paused', 'review', 'changes') and e.start_date >= (now() at time zone (select ci.timezone from cities ci where ci.id = b.city_id))::date - 1) as "evtVivo",
          exists (select 1 from job_applications a where a.business_id = b.id and a.status = 'sent') as "vacVivo", ${TIENDA_CON_CITA("b")} as "citaTienda",
          (b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.clientes', b.city_id)) as "clientesComida"
     from businesses b left join categories k on k.id = b.category_id left join business_stats_cache s on s.business_id = b.id left join reservation_settings q on q.business_id = b.id where b.id = $1`, [id])).rows[0] ?? null);

const VIVO_PEDIDOS = ["order", "market_order", "hold"], VIVO_CITAS = ["appointment", "party", "trip", "enrollment", "visit", "plan"], VIVO_MESAS = ["table", "night", "private_event"];
const on = (x: Negocio, m: string) => x.mods.includes(m), queda = (x: Negocio, L: string[]) => x.vivo.some((k) => L.includes(k));
const PARTES_FUNCION = ["cat", "evt", "page"];
/* Inicio sale con cualquier función que se atiende a mano: así nadie con «Hoy y pedidos» queda dando vueltas entre una pantalla suelta y otra. */
const atiende = (x: Negocio) => x.vende || x.cat === "NEG-AUTO" || x.cat === "NEG-HOGAR" || (x.cat === "NEG-FOOD" && (x.fogonCiudad || x.fogonVivo));
/* Una entrada: su parte (la misma que page.tsx pide para abrir «a»; null = todo miembro activo), cuándo aplica y qué cuenta (lib/panel-vivo.ts). `orden` es el del aterrizaje. */
type Entrada = { k: EntradaMenu["k"]; g: EntradaMenu["g"]; parte: string | null; a: string; sale: (x: Negocio, acc: Acceso) => boolean; cuenta?: ParteViva[]; orden: number };
export const ENTRADAS: readonly Entrada[] = [
  { k: "inicio", g: "inicio", parte: "ord", a: "/hoy", sale: atiende, orden: 1 },
  { k: "miscitas", g: "inicio", parte: "own", a: "/citas", sale: (_x, acc) => !puedeParte(acc.partes, "ord"), orden: 2 },
  { k: "pedidos", g: "fun", parte: "ord", a: "/hoy/pedidos", sale: (x) => on(x, "pedidos") || queda(x, VIVO_PEDIDOS), cuenta: ["pedidos", "encargos", "mercado", "apartados"], orden: 10 },
  { k: "citas", g: "fun", parte: "ord", a: "/hoy/citas", sale: (x) => on(x, "citas") || queda(x, VIVO_CITAS), cuenta: ["citas", "fiestas", "viajes", "inscripciones", "visitas"], orden: 10 },
  { k: "menu", g: "fun", parte: "cat", a: "/vendes/menu", sale: (x) => editorDe(x.cat) === "menu", orden: 10 },
  { k: "rsv", g: "fun", parte: "ord", a: "/hoy/reservaciones", sale: (x) => on(x, "rsv") || x.cola || queda(x, VIVO_MESAS), cuenta: ["mesas", "noche", "privados"], orden: 10 },
  { k: "cot", g: "fun", parte: "ord", a: "/hoy/cotizaciones", sale: (x) => x.cat === "NEG-AUTO" || x.cat === "NEG-HOGAR", cuenta: ["solicitudes"], orden: 10 },
  { k: "productos", g: "fun", parte: "cat", a: "/vendes/productos", sale: (x) => editorDe(x.cat) === "shop", orden: 10 },
  { k: "servicios", g: "fun", parte: "cat", a: "/vendes/servicios", sale: (x) => !editorDe(x.cat) || (x.cat === "NEG-TIENDA" && on(x, "svc")), orden: 10 },
  { k: "delivery", g: "fun", parte: "dlv", a: "/entrega", sale: (x) => (x.cat === "NEG-FOOD" || x.cat === "NEG-MERC") && (on(x, "pedidos") || queda(x, VIVO_PEDIDOS)), orden: 10 },
  { k: "fogon", g: "fun", parte: "ord", a: "/fogon", sale: (x, acc) => x.cat === "NEG-FOOD" && (x.fogonVivo || (x.fogonCiudad && (x.fogones || !mueveFunciones(acc)))), orden: 10 },
  { k: "renta", g: "fun", parte: "cat", a: "/vendes?ver=renta", sale: (x) => on(x, "renta"), orden: 10 },
  { k: "envios", g: "fun", parte: "dlv", a: "/envios", sale: (x, acc) => x.envios && !acc.soloVer, cuenta: ["envios"], orden: 10 },
  { k: "eventos", g: "fun", parte: "evt", a: "/eventos", sale: (x) => x.permite.includes("eventos") && (on(x, "eventos") || x.evtVivo), orden: 10 },
  { k: "nov", g: "fun", parte: "page", a: "/pagina/nov", sale: (x) => on(x, "nov"), orden: 10 },
  { k: "jobs", g: "fun", parte: "cat", a: "/vendes/jobs", sale: (x, acc) => (on(x, "jobs") || x.vacVivo) && !acc.negocio.reservado, orden: 10 },
  { k: "clientes", g: "base", parte: "ord", a: "/clientes", sale: (x) => x.vende, orden: 11 },
  { k: "mensajes", g: "base", parte: "msg", a: "/mensajes", sale: () => true, orden: 4 },
  { k: "cobros", g: "base", parte: "pay", a: "/cobros", sale: () => true, orden: 12 },
  { k: "pagina", g: "tuyo", parte: "page", a: "/pagina", sale: () => true, orden: 3 },
  { k: "equipo", g: "tuyo", parte: "team", a: "/pagina/equipo", sale: () => true, orden: 13 },
];
const suyas = (acc: Acceso, x: Negocio) => ENTRADAS.filter((e) => (e.parte === null || puedeParte(acc.partes, e.parte)) && e.sale(x, acc));

/* Comida: las fichas son de «Clientes» (cli), que «Hoy y pedidos» no incluye. Quien la tiene sin «ord» también ve la entrada (y dentro, solo las fichas). */
const soloClientes = (acc: Acceso, x: Negocio) => x.clientesComida && !puedeParte(acc.partes, "ord") && puedeParte(acc.partes, "cli");
const conClientes = (acc: Acceso, x: Negocio, L: Entrada[]) => (soloClientes(acc, x) ? ENTRADAS.filter((e) => e.k === "clientes" || L.includes(e)) : L);

/* A dónde entra: la primera de SU menú (la misma lista, para que el aterrizaje y el menú no den vueltas). La vista del equipo, siempre a la página del negocio. */
export async function primeraLimpia(acc: Acceso): Promise<string> {
  if (acc.soloVer) return "/pagina";
  const x = await negocioDe(acc.negocio.id);
  if (x && soloClientes(acc, x) && !suyas(acc, x).some((e) => e.orden < 11)) return "/clientes"; // el orden de «clientes»
  return (x ? suyas(acc, x) : []).reduce<Entrada | null>((a, e) => (!a || e.orden < a.orden ? e : a), null)?.a ?? "/mas";
}

/* Agregar función: cada una con la parte que pide su acción de siempre. La vista del equipo no entra. */
export const mueveFunciones = (acc: Acceso) => !acc.soloVer && PARTES_FUNCION.some((p) => puedeParte(acc.partes, p));
const FUNCIONES: readonly { k: FuncionPanel["k"]; mod: string; parte: string; pro?: true; a: string; aplica: (x: Negocio) => boolean; vivo?: (x: Negocio) => boolean }[] = [
  { k: "pedidos", mod: "pedidos", parte: "cat", a: "/vendes/pedidos", aplica: (x) => x.permite.includes("pedidos"), vivo: (x) => queda(x, VIVO_PEDIDOS) },
  { k: "citas", mod: "citas", parte: "cat", a: "/vendes/citas", aplica: (x) => x.permite.includes("citas") && (x.cat !== "NEG-TIENDA" || x.citaTienda), vivo: (x) => queda(x, VIVO_CITAS) },
  { k: "rsv", mod: "rsv", parte: "cat", pro: true, a: "/vendes/reservaciones", aplica: (x) => x.cat === "NEG-FOOD", vivo: (x) => queda(x, VIVO_MESAS) },
  { k: "eventos", mod: "eventos", parte: "evt", a: "/eventos", aplica: (x) => x.permite.includes("eventos"), vivo: (x) => x.evtVivo },
  { k: "nov", mod: "nov", parte: "page", pro: true, a: "/pagina/nov", aplica: (x) => x.permite.includes("nov") },
  { k: "jobs", mod: "jobs", parte: "cat", pro: true, a: "/vendes/jobs", aplica: (x) => x.permite.includes("jobs"), vivo: (x) => x.vacVivo },
];
function funciones(acc: Acceso, x: Negocio): FuncionPanel[] {
  if (!mueveFunciones(acc)) return [];
  const L = FUNCIONES.filter((f) => puedeParte(acc.partes, f.parte) && f.aplica(x)).map((f): FuncionPanel => ({ k: f.k, on: on(x, f.mod), a: f.a, ...(f.pro ? { pro: true as const } : {}), ...(f.pro && !x.pro ? { falta: true as const } : {}), ...(x.pausa.includes(f.mod) ? { pausa: true as const } : {}), ...(f.vivo?.(x) ? { queda: true as const } : {}) }));
  // El Fogón no tiene interruptor: se prende con su primera venta, en su propia pantalla.
  if (x.cat === "NEG-FOOD" && x.fogonCiudad && !x.pausa.includes("fogon") && !x.fogones && puedeParte(acc.partes, "ord")) L.push({ k: "fogon", on: false, a: "/fogon", ir: true });
  return L;
}

export async function menuDelPanel(acc: Acceso): Promise<MenuLimpio> {
  const x = await negocioDe(acc.negocio.id);
  if (!x) return { entradas: [], funciones: [], volver: !acc.soloVer };
  const E = conClientes(acc, x, suyas(acc, x)), num: Partial<Record<EntradaMenu["k"], number>> = {};
  // Los números son de personas que esperan: la vista del equipo no los pide. Solo lo de las partes que tiene quien mira; si fallan, el menú sale sin ellos.
  if (!acc.soloVer) {
    const partes = E.flatMap((e) => e.cuenta ?? []).filter((p) => puedeParte(acc.partes, PERMISO_PARTE[p]));
    const [n, m] = await Promise.all([
      esperanRespuesta(acc.negocio.id, partes, 0).then((r) => r.esperan).catch(() => ({}) as Partial<Record<ParteViva, number>>),
      puedeParte(acc.partes, "msg") ? qAcceso<{ n: number }>({ negocio: acc.negocio.id }, `select count(*)::int as n from chat_threads where business_id = $1 and biz_unread > 0`, [acc.negocio.id]).then((r) => r.rows[0]?.n ?? 0).catch(() => 0) : 0,
    ]);
    for (const e of E) { const s = (e.cuenta ?? []).reduce((t, p) => t + (n[p] ?? 0), 0); if (s) num[e.k] = s; }
    if (m) num.mensajes = m;
  }
  return { entradas: E.map(({ k, g, a }) => ({ k, g, a, ...(num[k] ? { n: num[k] } : {}) })), funciones: funciones(acc, x), volver: !acc.soloVer };
}
