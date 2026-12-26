import { dosIdiomas } from "@/lib/dos-idiomas";
/* E-1 · Alta de un taller de Auto por subcategoría (docs/diseno/plan/auto-e.md, punto 1 y cambios 1-5, 10, 11, 18, 22, 23). Parte PURA, la usan
   la pantalla (Publica) y el servidor: qué servicios sugeridos tocan a cada subcategoría elegida (de service_templates, que controla el Super Admin en
   Catálogo › Experiencia y servicios), cuáles salen marcados de fábrica, el tope y qué preguntas del perfil se hacen. El servidor NUNCA toma lo que
   dice la pantalla: vuelve a leer las plantillas (lib/onb/alta-auto.ts) y aquí solo comparte las reglas.
   Comparado (regla 4): Thumbtack Pro y Angi (el alta es por servicio, con el precio por tipo de trabajo que pone el profesional) y RepairPal
   (garantía del taller visible): el dueño marca lo que hace y pone su precio después, en su panel; nada sale a la venta sin precio. */
export type SubAlta = { id: string; es: string; en: string; familia: string; biz: string[]; ubic: "req" | "opt" | "no" | null };
/* CA-5 · mod: servicio, plato o producto (u: su unidad); cat: la categoría de estos datos (el alta común sirve a toda categoría con catalog_on). */
export type SugAlta = { id: string; sub: string; n: [string, string]; k: string; dur: number | null; mod?: "svc" | "menu" | "shop"; u?: string | null; v?: string /* cómo se vende (ventaTpl) */; permiso?: [string, string] /* CA-7a · el permiso que pide */ };
export type AutoAlta = { cat?: string; subs: SubAlta[]; tpl: SugAlta[] };

/* Tope de servicios que crea el alta (cambio 22: hay hasta 14 plantillas por subcategoría y 5 subcategorías) y cuántos salen marcados por especialidad. */
export const TOPE_ALTA = 24;
export const POR_SUB = 3;
/* Las preguntas del perfil que hace el alta, en este orden (las del panel: lib/catalogo-sub-comun.ts ESP). «Sala de espera» y «Transporte de
   cortesía» salen de lo que marcó en «Lo que tienes» (paso 2) y van a esp si su especialidad las pide (cambio 4). */
export const PREG_ESP = ["marcas", "tipos_veh", "vende_piezas", "instala", "pago_plazos"] as const;
export const PREG_TOOL = ["h24", "zona", "garantia"] as const;
export const CHIP_ESP: Record<string, string> = { "Sala de espera": "espera_sala", "Te llevan": "transporte_cortesia" };
export const ZONAS = [10, 15, 20, 30] as const;
export const GARANTIAS: [number, number][] = [[3, 3000], [12, 12000], [24, 24000]];
/* La zona del panel es 10, 15, 20 o 30 millas: lo que llega fuera se lleva a la siguiente (tope 30). */
export const zonaAuto = (z: unknown) => ZONAS.find((x) => x >= (Number(z) || 0)) ?? 30;

const nn = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/* Las subcategorías elegidas (Publica las guarda por nombre) que tienen perfil, en el orden en que se eligieron. */
export function subsElegidas(a: AutoAlta | null, nombres: readonly string[]): SubAlta[] {
  if (!a) return [];
  const out: SubAlta[] = [];
  for (const n of nombres) { const s = a.subs.find((x) => nn(x.es) === nn(n)); if (s && !out.includes(s)) out.push(s); }
  return out;
}
/* 24 dic (BEL-22) · El mismo servicio en dos especialidades («Tinte completo» en Salón y en Colorista) es UNO: sale en la primera que eligió y se crea una vez.
   Es el mismo si coinciden el nombre, el módulo, cómo se vende (unidad, tipo de producto, solo en tienda), si es extra y si pide permiso (el que lo pide nunca se cambia por el que no). La pantalla y el servidor usan esta clave. */
export const claveSug = (nombre: string, mod: string | null | undefined, k: string | null | undefined, permiso: boolean, venta = "") => `${nn(nombre)}|${mod ?? "svc"}|${venta}|${k === "extra" ? 1 : 0}|${permiso ? 1 : 0}`;
export function sinRepetir<T>(l: readonly T[], clave: (t: T) => string): T[] {
  const v = new Set<string>();
  return l.filter((t) => { const k = clave(t); return v.has(k) ? false : (v.add(k), true); });
}
const claveAlta = (t: SugAlta) => claveSug(t.n[0], t.mod, t.k, !!t.permiso, t.v);
/* Los sugeridos de esas subcategorías (en su orden, sin repetir) y los marcados: los que eligió o, si no tocó la lista, los primeros POR_SUB de cada una. */
export function sugeridosDe(a: AutoAlta | null, nombres: readonly string[]): SugAlta[] {
  const s = subsElegidas(a, nombres);
  return sinRepetir(s.flatMap((e) => (a?.tpl ?? []).filter((t) => t.sub === e.id)), claveAlta);
}
export function marcadas(a: AutoAlta | null, nombres: readonly string[], tpls: unknown): string[] {
  const L = sugeridosDe(a, nombres), elegidas = new Set(subsElegidas(a, nombres).map((e) => e.id)), deClave = new Map(L.map((t) => [claveAlta(t), t.id]));
  const queda = new Map((a?.tpl ?? []).filter((t) => elegidas.has(t.sub)).map((t) => [t.id, deClave.get(claveAlta(t))!])); // un repetido de un borrador de antes cuenta como el que se ve
  const pedidas = Array.isArray(tpls) ? [...new Set(tpls.map(String).filter((x) => queda.has(x)).map((x) => queda.get(x)!))]
    : subsElegidas(a, nombres).flatMap((e) => L.filter((t) => t.sub === e.id && !t.permiso).slice(0, POR_SUB).map((t) => t.id));
  return pedidas.slice(0, TOPE_ALTA);
}
/* Lo que el perfil de sus especialidades pide (unión de biz_fields) y la familia de cada una. */
export const pide = (s: readonly SubAlta[]) => new Set(s.flatMap((x) => x.biz));
export const familias = (s: readonly SubAlta[]) => new Set(s.map((x) => x.familia));

/* «Lo que sigue» de un taller recién publicado, por familia (cambio 10): lo calcula el servidor (lib/onb/alta-auto.ts loQueSigue) y la pantalla
   solo lo pinta. Cada paso dice si ya está y a qué parte del panel lleva. */
export type Sigue = { que?: { es: string; en: string }; k: "revision" | "permiso" | "especialidad" | "precio" | "vender" | "h24" | "pro" | "punto" | "grua" | "cotiza" | "medida" | "cobro" | "destino" | "salidas" | "asientos" | "muestra" | "citas" | "foto" | "menu"; ok: boolean; n?: number; vence?: string | null; rev?: boolean; mod?: "menu" | "shop"; href: string; dom?: "auto" | "hogar" /* el punto, para quien va a domicilio */ };
/* 24 dic · Por qué se pide el punto a quien va a domicilio (Auto: sin él no se le reserva; Hogar: con él se sabe quién queda en su zona y le llegan las emergencias). */
export const SIGUE_PUNTO: Record<"auto" | "hogar", [string, string]> = {
  auto: ["Vas donde está el carro: hasta que lo pongas, tu página no ofrece ese servicio a domicilio.", "You go to the car: until you add it, your page does not offer that home service."],
  hogar: ["Con él sabemos quién está dentro de tu zona y te llegan las emergencias.", "We use it to know who is in your area and to send you emergencies."],
};
/* COM-29 · El paso del precio, con la palabra de lo que se vende: un plato se pide y un producto se vende (un servicio se reserva: sigueT). */
export const SIGUE_PRECIO: Record<"menu" | "shop", { uno: [string, string]; n: (n: number) => [string, string]; t: [string, string]; s: [string, string] }> = {
  menu: { uno: ["Pon el precio a tu plato", "Set the price of your dish"], n: (n) => [`Pon el precio a tus ${n} platos`, `Set the price of your ${n} dishes`], t: ["Pon el precio a tus platos", "Set the price of your dishes"],
    s: ["Sin precio no salen en tu página ni se pueden pedir.", "Without a price they do not show on your page and cannot be ordered."] },
  shop: { uno: ["Pon el precio a tu producto", "Set the price of your product"], n: (n) => [`Pon el precio a tus ${n} productos`, `Set the price of your ${n} products`], t: ["Pon el precio a tus productos", "Set the price of your products"],
    s: ["Sin precio no salen en tu página ni se venden.", "Without a price they do not show on your page or get sold."] },
};
/* Los textos de cada paso, en el idioma que se pide (E2 con los textos fijos: entran al catálogo de cadenas). */
export const sigueT = (k: Sigue["k"], es: unknown): { t: string; s: string } => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return ({
  revision: { t: E2("Algo tuyo está en revisión", "Something of yours is under review"), s: E2("Lo que escribiste pide una licencia, un permiso o una revisión legal: no sale todavía. Ábrelo para ver cómo seguir.", "What you typed needs a license, a permit or a legal review: it is not showing yet. Open it to see what’s next.") },
  permiso: { t: E2("Manda tu permiso a verificar", "Send your permit for verification"), s: E2("Hasta que esté verificado, lo que lo pide no sale en tu página ni se vende.", "Until it is verified, what needs it does not show on your page or get sold.") },
  especialidad: { t: E2("Escoge la especialidad de lo que escribiste", "Pick the specialty of what you typed"), s: E2("Una de tus especialidades pide permiso: cada servicio dice de cuál es antes de salir en tu página.", "One of your specialties needs a permit: each service says which one it belongs to before it shows on your page.") },
  precio: { t: E2("Pon el precio a tus servicios", "Set the price of your services"), s: E2("Sin precio no salen en tu página ni se reservan.", "Without a price they do not show on your page or get booked.") },
  vender: { t: E2("Revisa tus servicios y ponlos en tu página", "Check your services and put them on your page"), s: E2("Se guardaron con el precio del alta. No salen hasta que los revises.", "They were saved with the price from sign-up. They do not show until you check them.") },
  h24: { t: E2("Atiende las 24 horas", "Be open 24 hours"), s: E2("Las urgencias llegan a quien atiende las 24 horas.", "Emergencies go to shops open 24 hours.") },
  pro: { t: E2("Sigue con Pro", "Stay on Pro"), s: E2("Las urgencias llegan a los talleres Pro.", "Emergencies go to Pro shops.") },
  punto: { t: E2("Pon tu punto en el mapa", "Put your point on the map"), s: E2("Con él calculamos quién está más cerca del carro varado.", "We use it to find who is closest to the stranded car.") },
  grua: { t: E2("Prepara tu servicio de grúa", "Get your tow service ready"), s: E2("Ponle precio de salida y marca qué urgencias atiende. Sin las dos cosas no te llega ninguna.", "Set its call-out price and mark which emergencies it covers. Without both, none reach you.") },
  cotiza: { t: E2("Muestra un servicio que se cotiza", "Show a quoted service"), s: E2("Así te llegan las solicitudes de precio de tu especialidad.", "So price requests for your specialty reach you.") },
  medida: { t: E2("Marca tus llantas por medida", "Mark your tires by size"), s: E2("En el servicio de llantas: «el precio depende de la medida».", "In the tire service: “price depends on the size”.") },
  // Transporte (TR-2, regla 5): lib/viajes-falta.ts
  destino: { t: E2("Marca a dónde va cada servicio", "Mark where each service goes"), s: E2("En tu estado, a otro estado o a otro país: de eso sale el permiso que pide.", "Within your state, to another state or to another country: that decides the permit it needs.") },
  salidas: { t: E2("Marca a qué hora sales", "Mark your departure times"), s: E2("Sin hora de salida nadie puede apartar un asiento.", "Without a departure time nobody can book a seat.") },
  asientos: { t: E2("Di cuántos asientos tienes", "Say how many seats you have"), s: E2("Así nunca se venden más de los que caben.", "So you never sell more than fit.") },
  muestra: { t: E2("Muestra al menos un servicio", "Show at least one service"), s: E2("Todavía no hay ninguno en tu página.", "There are none on your page yet.") },
  citas: { t: E2("Enciende las reservas", "Turn on bookings"), s: E2("Apagadas, tu página solo dice que te llamen.", "While off, your page only says to call you.") },
  foto: { t: E2("Pon una foto a tus servicios", "Add a photo to your services"), s: E2("Se ve en tu lista, junto al precio.", "It shows in your list, next to the price.") },
  menu: { t: E2("Agrega tu menú", "Add your menu"), s: E2("Tu página todavía no tiene platos. Sin ellos nadie te puede pedir.", "Your page has no dishes yet. Without them nobody can order from you.") },
  cobro: { t: E2("Conecta tu cuenta de cobro", "Connect your payout account"), s: E2("Para cobrar con tarjeta en la app. Sin ella, los depósitos esperan y tus clientes no los ven.", "To take cards in the app. Without it, deposits wait and your clients don’t see them.") },
} as Record<Sigue["k"], { t: string; s: string }>)[k]; };
