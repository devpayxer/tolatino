// Alta · Lo que el alta sugiere cruzado con los catálogos aprobados. Cada sugerencia de lib/onb/datos.ts se liga a sus artículos de docs/diseno/plan/carga/*.json
// (y a lo que carga/tres-grupos.md dejó en ABOGADO, que varias listas ya no traen) y se escribe apps/web/lib/onb/sugerencias-control.json, que lee
// lib/onb/sugerencias.ts. Una sugerencia sin liga y sin decir que es LIBRE detiene el script: nadie agrega una sin decidirlo.
//   node scripts/catalogo/sugerencias-alta.mjs            escribe el archivo
//   node scripts/catalogo/sugerencias-alta.mjs --revisa   sale con 1 si el archivo no es el que toca (guardián sugerenciasDelAlta)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../.."), req = createRequire(import.meta.url);
const SALE = "apps/web/lib/onb/sugerencias-control.json", CARGA = "docs/diseno/plan/carga";

const nn = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const VACIAS = new Set("de del la el los las y o a con por para en un una tu".split(" "));
const palabras = (s) => [...new Set(nn(s).split(" ").filter((x) => !VACIAS.has(x)))].sort().join(" ");

/* Las ligas a mano: «NN» la subcategoría entera, «NN:expresión» sus artículos con ese nombre, «*:expresión» los de toda la categoría. */
const VIDEO = "*:(consulta|sesion).*por video";
const MANO = {
  "NEG-BELL": { "Cejas": ["19:^cejas con", "20:^cejas con hilo$"], "Facial profundo": ["23:^limpieza facial profunda$"], "Masaje relajante": ["*:^masaje relajante$"], "Microblading": ["*:^microblading$"] },
  "NEG-FOOD": { "Pastelitos (3)": ["*:^pastelitos de"], "Pastelitos de pollo · docena": ["*:^pastelitos de pollo"] },
  "NEG-HOGAR": { "Mano de obra": ["*:por hora$"], "Visita y diagnóstico": ["*:^visita y diagnostico"], "Destape de fregadero o inodoro": ["03:^destape de (fregadero|inodoro)$"], "Arreglo de fuga": ["*:^reparacion de fuga$"],
    "Cambio de tomacorriente": ["*:^tomacorriente"], "Cambio de calentador de agua": ["04:^cambio de calentador"] },
  "NEG-NOCHE": { "Sección VIP · hasta 8": ["*:^seccion vip$"] },
  "NEG-FIESTA": { "Brincolín": ["18", "05:brincolin"] },
  "NEG-SALUD": { "Consulta de pediatría": ["*:^consulta pediatrica$"], "Análisis de laboratorio básico": ["*:^analisis de sangre basicos$"], "Telemedicina": ["57", VIDEO], "Examen y limpieza": ["10:^limpieza dental$"], "Radiografías completas": ["10:radiografia", "12:radiografia"],
    "Empaste de resina": ["10:^empaste$"], "Extracción simple": ["10:^extraccion", "12:^extraccion"], "Blanqueamiento": ["10:^blanqueamiento$"], "Consulta de ortodoncia": ["11:^consulta de ortodoncia"],
    "Sesión": ["34:^sesion de terapia$", "37:^sesion individual$", "39:^sesion (de pareja|familiar)$"], "Paquete de 5 sesiones": ["34:^sesion de terapia$", "37:^sesion individual$", "39:^sesion (de pareja|familiar)$"], "Sesión por video": ["57", VIDEO] },
  "NEG-PRO": { "Impuestos personales": ["19:^declaracion personal", "20:^declaracion (sencilla|con dependientes|por cuenta propia|con itin)"], "Impuestos de negocio": ["19:^declaracion de (negocio|corporacion)", "20:^declaracion de negocio"],
    "Consulta": ["*:^consulta"], "Formación de LLC": ["24:^formacion de llc"], "Renovación de residencia (I-90)": ["*:i 90"], "Ciudadanía (N-400)": ["*:n 400"], "Permiso de trabajo (I-765)": ["*:i 765"],
    "Petición familiar (I-130)": ["*:i 130"], "Defensa en corte": ["01:^defensa en corte"], "Cotización de seguro": ["27:^cotizacion", "28:^seguro", "29:^seguro", "30:^seguro"], "Seguro de auto": ["27:^cotizacion"],
    "Seguro de casa o de renta": ["28:^seguro de (casa|renta)"], "Seguro de vida": ["29:^seguro de vida"], "Seguro comercial": ["30:^seguro"] },
  "NEG-TIENDA": { "Plan prepagado": ["26:^plan"], "Renta de herramienta": ["44"] },
  "NEG-TRANS": { "Hazleton → Nueva York": ["03", "04", "05"], "Hazleton → Filadelfia": ["03", "04", "05"], "Hazleton → Allentown": ["03", "04", "05"], "Aeropuerto de Allentown (ABE)": ["*:aeropuerto"], "Aeropuerto JFK o Newark": ["*:aeropuerto"],
    "Viaje dentro de Hazleton": ["01:^viaje dentro"], "Caja a República Dominicana · 18×18×24": ["17:^caja a republica"], "Mudanza local · camión y 2 ayudantes": ["24"], "Mudanza fuera de Hazleton": ["24:^mudanza a otr"] },
  "NEG-EDU": { "Clase privada": ["*:^clase privada"], "Clases de manejo · 5 horas": ["22:^practica de manejo por hora$"], "Curso de barbería": ["23:^barberia curso"], "Curso de CDL clase A": ["21:^cdl clase a"], "Salsa y bachata · grupo": ["41:^salsa y bachata$"] },
  "NEG-NINOS": { "Tiempo completo · 2 a 5 años": ["*:tiempo completo", "03", "04"], "Medio tiempo · 2 a 5 años": ["*:medio tiempo", "03", "04"], "Después de la escuela · 5 a 12": ["*:despues de la escuela"],
    "Campamento de verano": ["10:^campamento de verano"], "Por día": ["01", "02"] },
  "NEG-DEPORTE": { "Membresía": ["*:^membresia mensual$"], "Membresía familiar": ["*:^membresia familiar$"], "Paquete de 10 clases": ["*:^paquete de 10 clases$"], "Equipo en la liga · temporada": ["*:^inscripcion de equipo en la liga$"],
    "Jugador suelto": ["*:^inscripcion de jugador$"], "Renta de cancha": ["19:^renta de cancha"] },
  "NEG-FE": { "Consejería": ["*:^consejeria"], "Velatorio · 1 día": ["*:^velatorio"], "Novenario": ["33:^novenario"] },
};
/* Donde manda solo la subcategoría elegida, sin mirar las demás: en Comida lo que pide permiso es cocinar en casa, no el plato (un restaurante sí vende sancocho); y la hora de
   trabajo pide licencia en plomería, electricidad y generadores, no en jardinería. */
const PROPIAS = { "NEG-FOOD": "*", "NEG-HOGAR": ["Mano de obra"] };
/* Sin artículo igual en su lista y sin nada regulado: se dicen una por una. */
const LIBRE = {
  "NEG-BELL": ["Afeitado con toalla caliente", "Diseño", "Tinte completo", "Mechas o balayage", "Keratina", "Peinado para evento", "Trenzas", "Hidratación profunda", "Manicura clásica", "Pedicura", "Relleno de acrílico", "Gel en manos", "Diseño por uña",
    "Quitar acrílico", "Extensiones de pestañas", "Relleno de pestañas", "Depilación con cera · piernas", "Lavado y blower", "Uñas acrílicas"],
  "NEG-HOGAR": ["Pintar un cuarto", "Limpieza regular · 2 cuartos", "Limpieza de mudanza", "Dentro del refrigerador y el horno", "Lavado de alfombra · por cuarto", "Corte de césped", "Corte y orilla cada semana", "Remoción de nieve · entrada"],
  "NEG-NOCHE": ["Mesa para 4"],
  "NEG-MERC": ["Plátanos verdes (3)", "Queso de freír Tropical", "Salami Induveca", "Pernil", "Arroz · 5 lb", "Habichuelas rojas · lata", "Malta Morena (6)"],
  "NEG-FIESTA": ["Paquete de quinceañera"],
  "NEG-SALUD": ["Físico escolar o deportivo"],
  "NEG-PRO": ["Traducción certificada · por página", "Cambio de pantalla", "Cambio de batería", "Puerto de carga", "Desbloqueo", "Diagnóstico", "Limpieza de computadora"],
  "NEG-TIENDA": ["Jeans de dama", "Camisa de hombre", "Tenis", "Conjunto de niño", "Vestido de quinceañera", "Bolso", "Protector de pantalla", "Forro", "Audífonos inalámbricos", "Juego de sala", "Juego de comedor", "Pintura · galón", "Aretes de plata", "Batería de reloj"],
  "NEG-EDU": ["Clase de prueba"],
  "NEG-NINOS": ["Clases · una vez por semana", "Clases · dos veces por semana", "Clase de prueba", "Fiesta de cumpleaños"],
  "NEG-DEPORTE": ["Entrenador personal · sesión", "Torneo de un día"],
};

/* Los artículos de las 17 listas: su control y si piden licencia. */
export function articulos(raiz = RAIZ) {
  const T = new Map(), enteras = {}; // «sub|clave» → {sub, key, es, ret}
  const pon = (sub, key, es, ret) => { const k = `${sub}|${key}`, v = T.get(k), r = ret || !!v?.ret; T.set(k, { sub, key, es, ret: r, propio: r }); }; // propio: retenido él solo, sin contar a su subcategoría
  for (const f of fs.readdirSync(path.join(raiz, CARGA)).filter((x) => x.endsWith(".json"))) {
    const j = JSON.parse(fs.readFileSync(path.join(raiz, CARGA, f), "utf8"));
    const una = (s, ab) => {
      const g0 = ab ? "abogado" : s.control?.grupo ?? "normal";
      if (g0 !== "normal") enteras[s.id] = g0;
      for (const v of [...(s.servicios ?? []), ...(s.fuera?.servicios_sin_forma ?? [])]) pon(s.id, v.key, v.es, (v.control?.grupo ?? "normal") !== "normal" || [...(v.fuera?.marcas ?? []), ...(v.marcas ?? [])].includes("licencia"));
      for (const v of s.fuera?.apagado_abogado ?? []) pon(s.id, v.key, v.es, true); // lo que su propia ficha dejó para el abogado
    };
    j.subcategorias.forEach((s) => una(s, false));
    (j.apagado_abogado?.subcategorias ?? []).forEach((s) => una(s, true));
  }
  for (const l of fs.readFileSync(path.join(raiz, CARGA, "tres-grupos.md"), "utf8").split("\n")) {
    const c = l.split("|").map((x) => x.trim());
    if (!/^NEG-[A-Z]+-\d\d$/.test(c[2] ?? "") || !["ABOGADO", "PERMISO"].includes(c[4])) continue;
    if (/^\*\*Toda la subcategor/.test(c[3])) { if (enteras[c[2]] !== "abogado") enteras[c[2]] = c[4].toLowerCase(); continue; }
    const ya = [...T.values()].find((v) => v.sub === c[2] && nn(v.es) === nn(c[3]));
    pon(c[2], ya?.key ?? nn(c[3]).replace(/ /g, "_"), ya?.es ?? c[3], true);
  }
  for (const v of T.values()) if (enteras[v.sub]) v.ret = true;
  return { arts: [...T.values()], enteras };
}

export function genera(raiz = RAIZ, flujo = null) {
  const { arts, enteras } = articulos(raiz), sug = {}, propias = {}, mal = [];
  const Fl = flujo ?? req(path.join(RAIZ, "pruebas/lib/ts-servidor.cjs")).cargar("apps/web/lib/onb/datos.ts").TLOnbFlow;
  for (const [cat, F] of Object.entries(Fl.FLOW)) {
    if (cat === "NEG-AUTO") continue; // Auto no usa esta lista: sus sugeridos salen de service_templates (lib/onb/alta-auto.ts)
    const A = arts.filter((a) => a.sub.startsWith(cat + "-"));
    sug[cat] = {};
    for (const x of Object.values(F.lists).filter(Array.isArray).flat()) {
      const n = x.n[0], m = MANO[cat]?.[n], R = new Map();
      for (const a of A) if (palabras(a.es) === palabras(n)) R.set(`${a.sub}|${a.key}`, a);
      for (const r of m ?? []) {
        const [s, re] = r.split(/:(.*)/s), L = A.filter((a) => (s === "*" || a.sub === `${cat}-${s}`) && (!re || new RegExp(re).test(nn(a.es))));
        if (!L.length && !(s !== "*" && enteras[`${cat}-${s}`])) mal.push(`${cat} «${n}»: la liga «${r}» no encuentra ningún artículo`);
        for (const a of L) R.set(`${a.sub}|${a.key}`, a);
      }
      const libre = LIBRE[cat]?.includes(n);
      if (!R.size && !libre) mal.push(`${cat} «${n}»: sin artículo en su lista aprobada; lígala en MANO o, si no pide nada, dila en LIBRE`);
      sug[cat][n] = [...R.values()].map((a) => [a.sub, a.key, a.ret ? 1 : 0]).sort((p, q) => (p[0] + p[1] < q[0] + q[1] ? -1 : 1));
    }
    if (PROPIAS[cat]) propias[cat] = PROPIAS[cat] === "*" ? Object.keys(sug[cat]) : PROPIAS[cat];
    for (const n of [...Object.keys(MANO[cat] ?? {}), ...(LIBRE[cat] ?? [])]) if (!(n in sug[cat])) mal.push(`${cat} «${n}»: tiene liga y el alta ya no la sugiere`);
  }
  return { mal, json: JSON.stringify({ enteras: Object.fromEntries(Object.entries(enteras).sort()), propias, sug }, null, 1).replace(/\[\s+"([^"]+)",\s+"([^"]+)",\s+(\d)\s+\]/g, '["$1", "$2", $3]') + "\n" };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const { mal, json } = genera();
  if (mal.length) { console.error(mal.join("\n")); process.exit(1); }
  if (process.argv.includes("--revisa")) { if (fs.readFileSync(path.join(RAIZ, SALE), "utf8") !== json) { console.error(`${SALE} no es el que sale de los catálogos: corre node scripts/catalogo/sugerencias-alta.mjs`); process.exit(1); } }
  else fs.writeFileSync(path.join(RAIZ, SALE), json);
  console.log("sugerencias del alta: al día");
}
