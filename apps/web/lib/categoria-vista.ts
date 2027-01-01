import "server-only";
import { SUBS_A_LA_VISTA, TIENE_SUB_A_LA_VISTA, CON_FILTRO } from "./visible-publico";
import { db } from "./db";
import { CTE, DESDE, DESDE_CONTAR, unaVez, condicionClave, condiciones, type Cond, type Filtro, type Regla } from "./categoria";
import type { Punto } from "./punto";
import { QUIEN_BELLEZA } from "./quien-belleza";
import type { Familia } from "./catalogo-sub";

/* C-019 → C-021 · EL MOTOR de la página de categoría (Prototipo TLBEL, TLHOG y TLCAT; Comida, C-018, comparte la carcasa visual: Armazon.tsx).
   Cada categoría es UNA configuración (CFGS): sus grupos de filtros —con su forma de sumar: «o» dentro del grupo, «y» entre grupos—, las filas de iconos
   (pestañas), el botón de Patrocinados, los atajos del teléfono y lo que sale en la tarjeta. Todo sale de datos reales (filter_options activos,
   subcategorías vivas, derivados de businesses.filter_values, delivery/trade_settings…); lo que no tiene dato no sale.
   El servidor decide: la URL solo trae claves que la categoría ofrece (se validan contra los grupos) y NUNCA se arma SQL con su texto: cada opción trae su
   condición (`pred`) con los valores como parámetros. Los contadores son consultas agregadas (count … filter): un número fijo por página, nunca una por
   negocio ni una por fila. */

export type Bi = { es: string; en: string };
export type Opc = { id: string; label: string; pred: Cond; icono?: string; /* nombre en español (subcategorías) */ es?: string; /* nunca se oculta aunque hoy no haya ninguno (Abierto ahora, Verificados) */ siempre?: boolean };
export type Grupo = {
  id: string; /* parámetro de la URL: «f» (las etiquetas de filter_options) o el propio del grupo */ param: string; titulo: string; opciones: Opc[];
  /* «o» = cualquiera de las marcadas; «y» = todas; «uno» = un solo valor (círculo) */ mult: "or" | "and" | "uno"; columna: boolean; visibles?: number; sinContador?: boolean;
};
export type Pestana = { id: string; titulo: string; grupo: string };
export type Atajo = { grupo: string; opcion: string; label: string };
export type Cfg = {
  cat: string; /* el botón de Patrocinados (y de la tarjeta alta) */ boton: Bi;
  grupos: (c: Ctx) => Grupo[]; pestanas: (c: Ctx) => Pestana[]; atajos: (c: Ctx) => Atajo[];
  precio?: boolean; emergencia?: boolean; /* el servicio de la fila de iconos usa su propio grupo; el grupo de subcategorías de la columna */ tipoTitulo: Bi; tipoExcluir?: string[]; tipoTop?: string[];
  /* los atajos (QUICK del Prototipo) de las 14; Belleza y Hogar traen los suyos */ quick?: string[];
  /* Auto: con una familia o una subcategoría elegida, las opciones de la columna sin negocios se esconden (no solo se atenúan). */
  ocultarEnCero?: boolean;
};
export type Ctx = { lang: "es" | "en"; L: (a: string, b: string) => string; fs: Filtro[]; nombre: Map<string, string>; subs: Map<string, string[]>; /* id de cada subcategoría viva por su nombre en español */ activo: (k: string) => boolean;
  /* Familia de experiencia (subcategory_profiles.family) → ids de sus subcategorías VIVAS, en el orden del catálogo. Vacío en las categorías sin la
     experiencia encendida (categories.catalog_on) o sin perfiles. */
  familias: Map<Familia, string[]>;
  /* CA-2b · Las familias ENCENDIDAS de la categoría (catalog_families) en su orden, con su nombre público; vacío si la experiencia está apagada. */
  famLista?: { key: string; name: Bi }[] };

/* ── Piezas de condición ── */
export const etiqueta = (k: string): Cond => (add) => condicionClave(k, add);
export const deSubs = (ids: string[]): Cond => (add) => (ids.length ? TIENE_SUB_A_LA_VISTA("b", add(ids)) : "false");
const o = (id: string, label: string, pred: Cond, extra: Partial<Opc> = {}): Opc => ({ id, label, pred, ...extra });
const tag = (k: string, label: string, extra: Partial<Opc> = {}): Opc => o(k, label, etiqueta(k), extra);
const sin = (c: Ctx, nombres: string[]) => [...new Set(nombres.flatMap((n) => c.subs.get(n) ?? []))];
/* Las que salen siempre aunque hoy no haya ninguna (no se ocultan por cero). */
const GESTIONADAS = new Set(["open", "verified", "r45", "y10"]);

const ZONA = `(${CON_FILTRO("b", "@>", "array['domicilio']")} or b.service_radius_mi is not null)`;
const CASA = `(b.works_from_home or b.operation = 'casa')`;

/* ── Belleza (C-019): Qué buscas (11) · Tipo de lugar (5) ── */
const BELL_SERV: [string, string, string, string[]][] = [
  ["corte", "Corte", "Haircut", ["Barbería", "Cortes para niños", "Barbero a domicilio"]],
  ["barba", "Barba", "Beard", ["Barba y arreglo masculino"]],
  ["peinado", "Peinado y color", "Hair and color", ["Salón de belleza", "Tinte y mechas", "Keratina y alisados", "Especialista en rizos", "Peinado de novia y quinceañera", "Tratamiento de caída de cabello"]],
  ["trenzas", "Trenzas", "Braids", ["Trenzas y extensiones", "Pelucas"]],
  ["unas", "Uñas", "Nails", ["Uñas, manicura y pedicura", "Acrílico y gel", "Diseño de uñas"]],
  ["cejas", "Cejas y pestañas", "Brows and lashes", ["Extensiones de pestañas", "Lifting de pestañas", "Cejas y microblading", "Hilo"]],
  ["maquillaje", "Maquillaje", "Makeup", ["Maquillista", "Maquillaje permanente", "Belleza a domicilio"]],
  ["piel", "Faciales y piel", "Facials and skin", ["Faciales y estética", "Tratamiento de acné y piel", "Depilación con cera", "Depilación láser", "Blanqueamiento dental cosmético"]],
  ["masajes", "Masajes y spa", "Massage and spa", ["Masajes", "Masaje relajante y en pareja", "Masaje deportivo y profundo", "Drenaje linfático y post-operatorio", "Moldeamiento corporal", "Spa y sauna"]],
  ["tatuajes", "Tatuajes", "Tattoos", ["Tatuajes", "Borrado de tatuajes", "Perforaciones"]],
  ["bien", "Bienestar", "Wellness", ["Nutrición y control de peso", "Vitaminas y suplementos", "Productos naturales y herbales", "Tienda de productos de belleza"]],
];
const SPA = ["Spa y sauna", "Masajes", "Masaje relajante y en pareja", "Masaje deportivo y profundo", "Faciales y estética", "Tratamiento de acné y piel", "Depilación láser", "Drenaje linfático y post-operatorio", "Moldeamiento corporal"];

/* El grupo «Calificación» (círculos): Cualquiera es no marcar nada. r40 siempre se acepta; r45 solo si el Super Admin lo dejó. */
const calif = (c: Ctx): Grupo => ({ id: "calif", param: "f", titulo: c.L("Calificación", "Rating"), mult: "uno", columna: true, sinContador: true,
  opciones: [tag("r40", c.L("4.0 o más", "4.0 & up"), { siempre: true }), ...(c.activo("r45") ? [tag("r45", c.L("4.5 o más", "4.5 & up"), { siempre: true })] : [])] });
const tipo = (c: Ctx, cfg: Cfg): Grupo => {
  const vivas = [...c.subs.entries()].filter(([n]) => !(cfg.tipoExcluir ?? []).includes(n));
  return { id: "tipo", param: "tipo", titulo: cfg.tipoTitulo[c.lang], mult: "or", columna: true, visibles: 8,
    opciones: vivas.map(([n, ids]) => o(ids[0]!, c.nombre.get(ids[0]!) ?? n, deSubs(ids), { es: n })) };
};
const ahora = (c: Ctx, extra: Opc[]): Grupo => ({ id: "ahora", param: "f", titulo: c.L("Ahora", "Right now"), mult: "and", columna: true,
  opciones: [...(c.activo("open") ? [tag("open", c.L("Abierto ahora", "Open now"), { siempre: true })] : []), tag("oferta", c.L("Con oferta", "With a deal")),
    ...(c.activo("verified") ? [tag("verified", c.L("Verificados", "Verified"), { siempre: true })] : []), ...extra] });
const lista = (id: string, titulo: string, mult: Grupo["mult"], xs: [string, string][], c: Ctx): Grupo =>
  ({ id, param: "f", titulo, mult, columna: true, opciones: xs.filter(([k]) => c.activo(k)).map(([k, l]) => tag(k, l)) });

const BELLEZA: Cfg = {
  cat: "NEG-BELL", boton: { es: "Reservar", en: "Book" }, precio: true, tipoTitulo: { es: "Servicio", en: "Service" }, tipoExcluir: ["Barbería", "Salón de belleza"],
  pestanas: (c) => [{ id: "serv", titulo: c.L("Qué buscas", "What are you looking for"), grupo: "serv" }, { id: "lugar", titulo: c.L("Tipo de lugar", "Type of place"), grupo: "lugar" }],
  grupos: (c) => {
    const lugares: [string, string, string, Cond][] = [
      ["barb", "Barbería", "Barbershop", (add) => `(${TIENE_SUB_A_LA_VISTA("b", add(sin(c, ["Barbería"])))} and not ${ZONA})`],
      ["salon", "Salón de belleza", "Beauty salon", (add) => `(${TIENE_SUB_A_LA_VISTA("b", add(sin(c, ["Salón de belleza", "Tinte y mechas", "Keratina y alisados", "Uñas, manicura y pedicura"])))} and not ${CASA})`],
      ["spa", "Spa y estética", "Spa and aesthetics", deSubs(sin(c, SPA))],
      ["dom", "A domicilio", "At your home", () => ZONA],
      ["casa", "En su casa", "At their home", () => CASA],
    ];
    const quien = QUIEN_BELLEZA; // C-019: la misma lista cerrada que marca el negocio en su panel (lib/quien-belleza.ts)
    return [
      { id: "lugar", param: "lugar", titulo: c.L("Tipo de lugar", "Type of place"), mult: "or", columna: true, opciones: lugares.map(([k, es, en, p]) => o(k, c.L(es, en), p, { icono: `bc-lugar-${k === "barb" ? "barb" : k}` })) },
      { id: "quien", param: "quien", titulo: c.L("Para quién", "For whom"), mult: "or", columna: true,
        opciones: quien.map(([k, es, en]) => o(k, c.L(es, en), (add) => `(jsonb_typeof(b.category_attrs->'who') = 'array' and b.category_attrs->'who' ? ${add(k)})`)) },
      lista("como", c.L("Cómo te atienden", "How you are served"), "and", [["walkin", c.L("Sin cita", "Walk-ins")], ["cita", c.L("Con cita en línea", "Online booking")], ["kids", c.L("Atiende niños", "Welcomes kids")], ["online", c.L("Pagas en la app", "Pay in the app")]], c),
      ahora(c, c.activo("tienda") ? [tag("tienda", c.L("Vende productos", "Sells products"))] : []),
      calif(c), tipo(c, BELLEZA),
      { id: "serv", param: "serv", titulo: c.L("Qué buscas", "What are you looking for"), mult: "or", columna: false,
        opciones: BELL_SERV.map(([k, es, en, nombres]) => o(k, c.L(es, en), deSubs(sin(c, nombres)), { icono: `bc-${k}` })) },
    ];
  },
  atajos: (c) => [{ grupo: "quien", opcion: "h", label: c.L("Hombres", "Men") }, { grupo: "quien", opcion: "m", label: c.L("Mujeres", "Women") }, { grupo: "como", opcion: "walkin", label: c.L("Sin cita", "Walk-ins") }, { grupo: "ahora", opcion: "open", label: c.L("Abierto ahora", "Open now") }],
};

/* ── Hogar (C-020): una fila de 12 iconos, el aviso de emergencia y «Cómo cobra» ── */
const HOG_NEED: [string, string, string, string[]][] = [
  ["plom", "Plomería", "Plumbing", ["Plomería", "Destape de drenajes", "Calentadores de agua"]],
  ["elec", "Electricista", "Electrician", ["Electricista", "Generadores"]],
  ["clima", "Calefacción", "Heating and AC", ["Aire acondicionado y calefacción", "Calderas y hornos", "Chimeneas"]],
  ["electro", "Electrodomésticos", "Appliances", ["Reparación de electrodomésticos", "Instalación de TV y casa inteligente", "Cámaras y alarmas", "Instalación de internet y satélite"]],
  ["handy", "Reparaciones", "Repairs", ["Multiservicios", "Carpintería", "Tablaroca y yeso", "Reparaciones para inspección", "Armado de muebles", "Cerrajero", "Puertas de garaje"]],
  ["pint", "Pintura", "Painting", ["Pintura interior", "Pintura exterior"]],
  ["remo", "Remodelación", "Remodeling", ["Remodelación completa", "Remodelación de cocina", "Remodelación de baño", "Gabinetes y cubiertas", "Pisos de cerámica", "Pisos de madera y vinil", "Terminado de sótano", "Estructura y armazón", "Albañilería y concreto", "Soldadura y herrería", "Alfombra: instalación y limpieza"]],
  ["techo", "Techo y exterior", "Roof and exterior", ["Techos", "Canaletas", "Recubrimiento exterior", "Ventanas y puertas", "Aislamiento", "Cimientos e impermeabilización", "Cercas", "Terrazas y patios", "Entradas de concreto", "Paneles solares"]],
  ["limp", "Limpieza", "Cleaning", ["Limpieza de casas", "Limpieza profunda y de salida", "Limpieza comercial", "Limpieza de ventanas", "Lavado a presión", "Tapicería y reparación de muebles"]],
  ["mud", "Mudanzas", "Moving", ["Mudanzas", "Servicio de empaque", "Retiro de escombros y basura"]],
  ["jard", "Jardín", "Garden", ["Jardinería y paisajismo", "Corte de césped", "Poda y remoción de árboles", "Remoción de nieve", "Riego", "Piscinas y jacuzzis"]],
  ["plaga", "Plagas", "Pests", ["Control de plagas"]],
];
const HOGAR: Cfg = {
  cat: "NEG-HOGAR", boton: { es: "Cotizar", en: "Get a quote" }, emergencia: true, tipoTitulo: { es: "Servicio", en: "Service" },
  pestanas: (c) => [{ id: "need", titulo: c.L("Qué necesitas", "What do you need"), grupo: "need" }],
  // H-1b (P3) · Sin «Fines de semana» ni «Financiamiento»: en Hogar ningún dato del negocio los pone. H-3 · Los tres de Confianza los pone la base (0832): «verificado» lo revisó
  // To'Latino; el seguro lo declara el negocio, y el filtro lo dice.
  grupos: (c) => [
    lista("cuando", c.L("Cuándo llega", "When they arrive"), "or", [["sameday", c.L("Llega hoy", "Arrives today")], ["h24", c.L("Emergencia 24/7", "24/7 emergency")]], c),
    lista("cobra", c.L("Cómo cobra", "How they charge"), "or", [["presfree", c.L("Presupuesto gratis", "Free estimate")], ["hora", c.L("Por hora", "By the hour")], ["trabajo", c.L("Por trabajo", "By the job")], ["online", c.L("Tarjeta en la app", "Card in the app")]], c),
    lista("confianza", c.L("Confianza", "Trust"), "and", [["garantia", c.L("Garantía del trabajo", "Work warranty")], ["seguro", c.L("Seguro declarado", "Declared insurance")], ["lic", c.L("Licencia o registro verificado", "Verified license or registration")], ["y10", c.L("10 años o más", "10+ years")]], c),
    lista("tamano", c.L("Tamaño del trabajo", "Job size"), "or", [["tp", c.L("Pequeño", "Small")], ["tm", c.L("Mediano", "Medium")], ["tg", c.L("Grande", "Large")]], c),
    ahora(c, []), calif(c), tipo(c, HOGAR),
    { id: "need", param: "need", titulo: c.L("Qué necesitas", "What do you need"), mult: "or", columna: false, opciones: HOG_NEED.map(([k, es, en, nombres]) => o(k, c.L(es, en), deSubs(sin(c, nombres)), { icono: `hc-${k}` })) },
  ],
  atajos: (c) => [{ grupo: "cuando", opcion: "sameday", label: c.L("Llega hoy", "Arrives today") }, { grupo: "cobra", opcion: "presfree", label: c.L("Presupuesto gratis", "Free estimate") }, { grupo: "confianza", opcion: "garantia", label: c.L("Garantía del trabajo", "Work warranty") }, { grupo: "ahora", opcion: "open", label: c.L("Abierto ahora", "Open now") }],
};

/* ── Las 14 (C-021): los grupos son los filter_options activos de cada una; la fila de iconos, sus 8 subcategorías principales (TOP) ── */
const CATORCE: Record<string, { boton: Bi; top: string[]; quick: string[] }> = {
  "NEG-SALUD": { boton: { es: "Pedir cita", en: "Book a visit" }, top: ["Medicina general", "Clínica sin cita y urgencias", "Pediatría", "Dentista", "Ginecología y obstetricia", "Optometría", "Psicología y consejería", "Farmacia"], quick: ["medicaid", "medesp", "hoy"] },
  "NEG-MERC": { boton: { es: "Ver", en: "View" }, top: ["Supermercado latino", "Carnicería", "Bodega de la esquina", "Pescadería", "Frutas y verduras", "Productos dominicanos", "Delicatessen y comida lista", "Mayorista"], quick: ["pesa", "ebt", "envio"] },
  "NEG-NOCHE": { boton: { es: "Reservar", en: "Reserve" }, top: ["Discoteca", "Club de salsa y bachata", "Bar", "Lounge", "Bar deportivo", "Karaoke", "Cantina", "Terraza"], quick: ["sincover", "fila", "lista"] },
  "NEG-PRO": { boton: { es: "Consultar", en: "Consult" }, top: ["Abogado de inmigración", "Ayuda con documentos de inmigración", "Preparación de impuestos", "Solicitud de ITIN", "Notario público", "Traducción certificada", "Accidentes y lesiones", "Seguros de auto"], quick: ["lic", "gratis", "esp"] },
  "NEG-TIENDA": { boton: { es: "Ver", en: "View" }, top: ["Ropa de mujer", "Zapatería", "Tenis y ropa urbana", "Tienda de celulares y planes", "Mueblería", "Ferretería", "Productos de belleza", "Joyería"], quick: ["apartado", "layaway", "envio"] },
  "NEG-TRANS": { boton: { es: "Cotizar", en: "Get a quote" }, top: ["Camioneta de larga distancia", "Traslado al aeropuerto", "Envíos a Latinoamérica", "Camión de mudanza con chofer", "Viajes locales", "Traslados médicos y de adultos mayores", "Transporte de empleados", "Grúas"], quick: ["cerrado", "hoy", "24h"] },
  "NEG-EDU": { boton: { es: "Inscribirme", en: "Enroll" }, top: ["Clases de inglés", "Preparación para ciudadanía", "Escuela de CDL", "Ayuda con tareas", "Certificación de cuidador", "Escuela de barbería", "Computación básica", "Clases de salsa y bachata"], quick: ["noche", "cert", "gratis1"] },
  "NEG-NINOS": { boton: { es: "Ver", en: "View" }, top: ["Guardería", "Cuidado infantil en casa", "Cuidado después de la escuela", "Artes marciales para niños", "Clases de natación", "Fútbol infantil", "Terapias infantiles", "Área de juegos techada"], quick: ["lic", "subsidio", "cupos"] },
  "NEG-DEPORTE": { boton: { es: "Ver", en: "View" }, top: ["Gimnasio", "Zumba y baile fitness", "Gimnasio de boxeo", "Liga de fútbol", "Liga de béisbol y softbol", "Yoga", "Boliche", "Club de corredores"], quick: ["sincontrato", "guarderia", "gratis1"] },
  "NEG-FE": { boton: { es: "Ver", en: "View" }, top: ["Misa en español", "Iglesia evangélica", "Iglesia pentecostal", "Catecismo y preparación de sacramentos", "Despensa de alimentos", "Funeraria", "Repatriación de restos", "Ministerio juvenil"], quick: ["misaesp", "despensa", "transporte"] },
  "NEG-INMUEBLE": { boton: { es: "Ver", en: "View" }, top: ["Apartamentos en renta", "Casas en renta", "Cuartos en renta", "Casas en venta", "Agente bilingüe", "Hipoteca con ITIN o sin crédito", "Ayuda y derechos del inquilino", "Local comercial"], quick: ["sinssn", "itin", "utilidades"] },
  "NEG-DEALER": { boton: { es: "Ver autos", en: "See cars" }, top: ["Lote de autos usados", "Financiamiento con ITIN", "Compre aquí pague aquí", "Camionetas y pickups", "SUVs", "Vans y minivans", "Placas, título y registro", "Compra de autos en efectivo"], quick: ["itin", "sincredito", "limpio"] },
  "NEG-FIESTA": { boton: { es: "Cotizar", en: "Get a quote" }, top: ["Salón de fiestas", "Renta de mesas y sillas", "DJ", "Decoración con globos", "Organizador de quinceañeras", "Fotógrafo", "Brincolines e inflables", "Pastel y postres de evento"], quick: ["d:sab", "paquete", "traslado"] },
};
function catorce(cat: string, d: { boton: Bi; top: string[]; quick: string[] } = CATORCE[cat]!): Cfg {
  const cfg: Cfg = {
    cat, boton: d.boton, tipoTitulo: { es: "Tipo de negocio", en: "Type of business" }, tipoTop: d.top, quick: d.quick,
    pestanas: (c) => [{ id: "tipo", titulo: c.L("Tipo de negocio", "Type of business"), grupo: "tipo" }],
    grupos: (c) => {
      const porGrupo = new Map<string, Filtro[]>();
      for (const f of c.fs) (porGrupo.get(f.group) ?? porGrupo.set(f.group, []).get(f.group)!).push(f);
      const gs: Grupo[] = [...porGrupo.entries()].map(([k, fs]) => ({ id: k, param: "f", titulo: fs[0]!.groupLabel, mult: k === "negocio" ? "and" as const : "or" as const, columna: true,
        opciones: fs.map((f) => tag(f.key, f.label, GESTIONADAS.has(f.key) ? { siempre: true } : {})) }));
      const t = tipo(c, cfg), top = new Set(d.top);
      return [...gs, { ...t, opciones: t.opciones.map((x) => ({ ...x, icono: x.es && top.has(x.es) ? x.es : undefined })) }];
    },
    atajos: (c) => {
      const out: Atajo[] = [], hallar = (k: string) => c.fs.find((f) => f.key === k);
      for (const k of d.quick) { const f = hallar(k); if (f) out.push({ grupo: f.group, opcion: k, label: f.label }); }
      const ab = hallar("open");
      if (ab && !d.quick.includes("open")) out.push({ grupo: ab.group, opcion: "open", label: c.L("Abierto ahora", "Open now") });
      return out;
    },
  };
  return cfg;
}

/* ── «Qué necesitas» (B1 en Auto; CA-2b en toda categoría con la experiencia encendida): una opción por FAMILIA de experiencia con negocios, en el
   orden y con el nombre de catalog_families (Ctx.famLista y Ctx.familias, leídos de la base; nunca una lista a mano). Yelp y Thumbtack eligen primero
   la necesidad. Los íconos «ac-<familia>» son de Auto y provisionales (alias en el paquete de íconos); las demás van sin ícono hasta tener los suyos. ── */
const necesidad = (c: Ctx, icono: (f: string) => string | undefined): Grupo => ({ id: "need", param: "need", titulo: c.L("Qué necesitas", "What do you need"), mult: "or", columna: false,
  opciones: (c.famLista ?? []).filter((f) => (c.familias.get(f.key) ?? []).length > 0)
    .map((f) => o(f.key, c.lang === "en" ? f.name.en || f.name.es : f.name.es, deSubs(c.familias.get(f.key)!), icono(f.key) ? { icono: icono(f.key) } : {})) });
const pestanaNecesidad = (c: Ctx) => ({ id: "need", titulo: c.L("Qué necesitas", "What do you need"), grupo: "need" });
/* Una categoría que no es Auto gana la fila solo con la experiencia encendida y alguna familia con negocios; apagada, queda exactamente como antes. */
/* CA-7a, porción H (H4) · La que ya traía su propia fila «Qué necesitas» (Hogar, C-020: mismo id y mismo parámetro) la cambia por la de familias: nunca las dos. */
/* S-1b · «sustituye»: las filas que la de familias reemplaza en la pantalla (en Belleza, «Qué buscas» y «Tipo de lugar», que ya es filtro de la columna; en
   las 14, «Tipo de negocio», que sigue en la columna y en la hoja). Sus grupos siguen: un enlace guardado con ?serv=, ?lugar= o ?tipo= filtra igual y se ve como chip. */
function conNecesidad(cfg: Cfg, icono: (f: string) => string | undefined = () => undefined, sustituye: string[] = []): Cfg {
  const hay = (c: Ctx) => necesidad(c, icono).opciones.length > 0, sinVieja = <X extends { id: string }>(L: X[]) => L.filter((x) => x.id !== "need");
  return { ...cfg, pestanas: (c) => (hay(c) ? [pestanaNecesidad(c), ...sinVieja(cfg.pestanas(c)).filter((x) => !sustituye.includes(x.id))] : cfg.pestanas(c)),
    grupos: (c) => (hay(c) ? [...sinVieja(cfg.grupos(c)), necesidad(c, icono)] : cfg.grupos(c)) };
}
/* Las familias de Hogar con los íconos que ya tenía su fila (C-020). Una familia sin el suyo sale con el de siempre. */
const HOG_ICONO: Record<string, string> = { oficios: "hc-plom", arreglos: "hc-handy", obra: "hc-remo", acabados: "hc-pint", exterior: "hc-techo", jardin: "hc-jard", plagas: "hc-plaga", limpieza: "hc-limp", mudanza: "hc-mud", tecnologia: "hc-electro" };
/* 22 dic · Fiestas, Iglesias, Noche, Comida, Mercados y Tiendas: los dibujos que ya tiene el paquete, uno distinto por familia; provisionales, como los de Auto. */
const FAM_ICONO: Record<string, Record<string, string>> = {
  "NEG-FIESTA": { planea: "bunting", lugar: "casapatio", renta: "armchair", deco: "vase", juegos: "carousel", comida: "cake", musica: "notes", anima: "mic", foto: "phone", corte: "dress" },
  "NEG-FE": { misa: "candle", culto: "atril", grupo: "chat", sacr: "dress", consejo: "consejo", fun: "vase", oracion: "librabierto", ayuda: "crate", tienda: "store" },
  "NEG-NOCHE": { bar: "cocktail", baile: "disco", lounge: "armchair", escena: "notes", juego: "mic", fecha: "bunting" },
  "NEG-FOOD": { mesa: "fc-lugar-rest", mostrador: "fc-taco", encargo: "cake", casera: "bowl", evento: "cocktail", calle: "truck" },
  "NEG-MERC": { despensa: "cart", fresco: "banana", mayoreo: "forklift", edad: "champagne", especial: "candle" },
  "NEG-TRANS": { rutas: "van", privado: "car", escolar: "wheelchair", mensajeria: "parcel", envios: "airplane", mudanza: "hc-mud", carga: "truck", grua: "ac-urgencia", renta: "steering" },
  // Provisionales: el paquete no trae un diente ni una mascota; «dental» y «vet» llevan lo más cercano hasta tener los suyos.
  "NEG-SALUD": { primaria: "firstaid", mujer: "vase", dental: "cross", vista: "sunglasses", especialistas: "heart", terapia: "dumbbell", mente: "consejo", pruebas: "pharmacy", casa: "wheelchair", vet: "fc-fish" },
  "NEG-TIENDA": { ropa: "sneakers", medida: "dress", mostrador: "parcel", unico: "chain", hogar: "armchair", tecnologia: "phone", obra: "hammer", general: "toyblock" },
};
/* S-1b · Las de Belleza, con los íconos que ya tenían «Qué buscas» y «Tipo de lugar» (C-019, el mismo estilo). */
const BELL_ICONO: Record<string, string> = { barberia: "bc-corte", cabello: "bc-peinado", rostro: "bc-cejas", unas: "bc-unas", piel: "bc-piel", masaje: "bc-masajes", regulado: "bc-tatuajes", bienestar: "bc-bien", domicilio: "bc-lugar-dom" };
/* S-2 · Las de Profesionales, con los íconos que ya usaban sus subcategorías principales. */
const PRO_ICONO: Record<string, string> = { inmig: "passport", legal: "document", docs: "diploma", impuestos: "calculator", finanzas: "shield", creativo: "pencil", tecno: "laptop", empresa: "parcel", obra: "hammer", ceremonia: "candle" };
/* El ícono de cada familia por categoría. Una categoría con catálogo cargado las trae todas (prueba cat-familias-icono): ninguna sale con el de reserva. */
export const ICONO_FAMILIA: Record<string, (f: string) => string | undefined> = { "NEG-AUTO": (f) => `ac-${f}`, "NEG-HOGAR": (f) => HOG_ICONO[f], "NEG-BELL": (f) => BELL_ICONO[f],
  ...Object.fromEntries(Object.keys(FAM_ICONO).map((c) => [c, (f: string) => FAM_ICONO[c]?.[f]])), "NEG-PRO": (f) => PRO_ICONO[f] };
const AUTO_TOP = ["Mecánico general", "Diagnóstico y escáner", "Frenos", "Cambio de aceite", "Llantas y rines", "Inspección estatal y emisiones", "Mecánico a domicilio", "Transmisión"];
function auto(): Cfg {
  const base = catorce("NEG-AUTO", { boton: { es: "Cotizar", en: "Get a quote" }, top: AUTO_TOP, quick: ["walkin", "sameday", "open"] });
  return {
    ...base, boton: { es: "Cotizar", en: "Get a quote" }, tipoTop: AUTO_TOP, quick: ["walkin", "sameday", "open"], ocultarEnCero: true,
    pestanas: (c) => [pestanaNecesidad(c), ...base.pestanas(c)],
    grupos: (c) => [...base.grupos(c), necesidad(c, ICONO_FAMILIA["NEG-AUTO"]!)],
  };
}

export const CFGS: Record<string, Cfg> = { "NEG-BELL": conNecesidad(BELLEZA, ICONO_FAMILIA["NEG-BELL"], ["serv", "lugar"]), "NEG-HOGAR": conNecesidad(HOGAR, ICONO_FAMILIA["NEG-HOGAR"]), "NEG-AUTO": auto(),
  ...Object.fromEntries(Object.keys(CATORCE).map((k) => [k, conNecesidad(catorce(k), ICONO_FAMILIA[k], ["tipo"])])) };
export const tieneVista = (cat: string) => cat === "NEG-FOOD" || cat in CFGS;

/* ── Contexto: filter_options activos (en el idioma pedido) y las subcategorías vivas por nombre ── */
export async function contextoVista(cat: string, lang: "es" | "en", fs: Filtro[]): Promise<Ctx> {
  /* La familia de cada subcategoría viene en la MISMA consulta (left join a subcategory_profiles por su llave): sin perfiles, no cuesta nada más. */
  const [r, fl] = await Promise.all([db().query<{ id: string; es: string; n: string; fam: Familia | null }>(
    `select v.id, v.name->>'es' as es, v.name->>$2 as n, p.family as fam from subcategorias_vivas v left join subcategory_profiles p on p.subcategory_id = v.id where v.category_id = $1 order by v.id`, [cat, lang]),
    /* CA-2b · Las familias encendidas de la categoría, solo si su experiencia está encendida (catalog_on): una consulta por la llave de catalog_families. */
    db().query<{ key: string; name: Bi }>(`select f.key, f.name from categories k join catalog_families f on f.category_id = k.id and f.status = 'on' where k.id = $1 and k.catalog_on order by f.sort, f.key`, [cat])]);
  const famLista = fl.rows.map((f) => ({ key: f.key, name: { es: f.name.es, en: f.name.en || f.name.es } })), enLista = new Set(famLista.map((f) => f.key));
  const subs = new Map<string, string[]>(), nombre = new Map<string, string>(), familias = new Map<Familia, string[]>();
  for (const x of r.rows) {
    (subs.get(x.es) ?? subs.set(x.es, []).get(x.es)!).push(x.id); nombre.set(x.id, x.n);
    if (x.fam && enLista.has(x.fam)) (familias.get(x.fam) ?? familias.set(x.fam, []).get(x.fam)!).push(x.id);
  }
  /* Lo que el Super Admin apagó en filter_options (active = false) no se ofrece ni se acepta; lo que no está en esa tabla (oferta, r40) siempre se acepta. */
  const apagados = new Set((await db().query<{ key: string }>(`select key from filter_options where category_id = $1 and not active`, [cat])).rows.map((x) => x.key));
  return { lang, L: (a, b) => (lang === "es" ? a : b), fs, nombre, subs, activo: (k) => !apagados.has(k), familias, famLista };
}
/* ── Estado de la URL, validado ── */
export type Sel = Record<string, string[]>;
export type EstadoVista = { sel: Sel; dist: number | null; precio: number[] };
const lista40 = (x: unknown) => (typeof x === "string" ? x.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 40) : []);
export function leerEstado(grupos: Grupo[], sp: Record<string, string | undefined>, conPrecio: boolean): EstadoVista {
  const sel: Sel = {};
  for (const g of grupos) {
    const pedidos = [...new Set(lista40(sp[g.param]))], validas = new Set(g.opciones.map((x) => x.id));
    let v = pedidos.filter((k) => validas.has(k));
    if (g.mult === "uno" && v.length > 1) v = [v[v.length - 1]!];
    sel[g.id] = v;
  }
  const f = lista40(sp.f);
  const dists = f.filter((k) => /^mi[135]$/.test(k)).map((k) => Number(k.slice(2)));
  return { sel, dist: dists.length ? dists[dists.length - 1]! : null, precio: conPrecio ? [...new Set(f.filter((k) => /^precio[123]$/.test(k)).map((k) => Number(k.slice(6))))] : [] };
}
/* Las condiciones del estado; `salvo` = el grupo que se está contando (sus filas se cuentan con lo marcado en los otros). */
export function condsEstado(grupos: Grupo[], e: EstadoVista, salvo?: string): Cond[] {
  const cs: Cond[] = [];
  for (const g of grupos) {
    if (g.id === salvo) continue;
    const ps = g.opciones.filter((x) => e.sel[g.id]?.includes(x.id)).map((x) => x.pred);
    if (!ps.length) continue;
    cs.push(g.mult === "or" ? (add) => `(${ps.map((p) => p(add)).join(" or ")})` : (add) => ps.map((p) => `(${p(add)})`).join(" and "));
  }
  if (e.dist != null && salvo !== "dist") cs.push((add) => `b.geo_publico is not null and st_dwithin(b.geo_publico, c.center, ${add(e.dist! * 1609.34)}::float8)`);
  if (e.precio.length && salvo !== "precio") cs.push((add) => `b.price_level = any(${add(e.precio)}::smallint[])`);
  return cs;
}

/* ── Contadores ── */
export async function contar(punto: Punto, cat: string, sub: Regla | null, conds: Cond[], cols: Cond[]): Promise<{ total: number; n: number[] }> {
  const params: unknown[] = [punto.ciudad, cat];
  const add = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const extra = condiciones({ sub, filtros: [], sqls: conds }, params);
  const sel = cols.map((c, i) => `count(*) filter (where ${c(add)})::int as c${i}`);
  // nosemgrep: tolatino-sql-con-texto-interpolado — condiciones() y las columnas solo ponen $n; CTE validado; ninguna lleva texto de la persona
  const r = await db().query<Record<string, number>>(`${CTE(punto)} select count(*)::int as total${sel.length ? ", " + unaVez(sel.join(", ")) : ""} ${DESDE_CONTAR} and b.category_id = $2${unaVez(extra)}`, params);
  const f = r.rows[0] ?? {};
  return { total: Number(f.total ?? 0), n: cols.map((_, i) => Number(f[`c${i}`] ?? 0)) };
}
/* Cuántos negocios tiene cada subcategoría con esas condiciones (una consulta: unnest de las subcategorías de cada negocio). */
export async function contarSubs(punto: Punto, cat: string, sub: Regla | null, conds: Cond[]): Promise<Map<string, number>> {
  const params: unknown[] = [punto.ciudad, cat];
  const extra = condiciones({ sub, filtros: [], sqls: conds }, params);
  // nosemgrep: tolatino-sql-con-texto-interpolado — condiciones() solo pone $n; CTE validado
  const r = await db().query<{ sid: string; n: number }>(`${CTE(punto)} select s as sid, count(*)::int as n from (select ${SUBS_A_LA_VISTA("b")} as ids ${DESDE} and b.category_id = $2${extra}) x, unnest(x.ids) s group by s`, params);
  return new Map(r.rows.map((x) => [x.sid, Number(x.n)]));
}
