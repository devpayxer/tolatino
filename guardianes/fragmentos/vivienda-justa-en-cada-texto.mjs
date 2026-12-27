// 23 dic (Br-2; bienes-raices-completa.md §5, regla 2 de vivienda justa) · Guardián viviendaJustaEnCadaTexto: ningún texto público de un negocio de Bienes Raíces se queda sin revisar.
//   · Cada puerta donde el negocio escribe llama a frenoVivienda ANTES de abrir su transacción de guardado; Comunidad llama a frenoViviendaCom al publicar y al editar.
//   · El alta (publicar) y el equipo que edita el nombre o «Quiénes somos» (editarCampo) pasan por frenoViviendaDe antes de escribir.
//   · Cada fuente del repaso tiene su disparador en la base (vivienda_marcar) y su lectura en LEE; una frase nueva deja todo por revisar; el repaso corre en el barrido.
//   · Nada se quita solo: el repaso no escribe en ninguna tabla de contenido.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesViviendaJustaEnCadaTexto.cjs.
import { readFileSync, readdirSync } from "node:fs";
const G = "viviendaJustaEnCadaTexto";
export const NOMBRE = G;

const PUERTAS = [["apps/web/lib/novedades.ts", "guardarNovedad"], ["apps/web/lib/novedades.ts", "responderComentario"], ["apps/web/app/panel/acciones-equipo.ts", "equipoInvitar"], ["apps/web/app/panel/acciones-equipo.ts", "equipoGuardar"], ["apps/web/app/panel/acciones.ts", "especialAgregar"], ["apps/web/lib/cupones.ts", "guardarCupon"], ["apps/web/lib/resenas.ts", "editarRespuesta"], ["apps/web/lib/resenas.ts", "responderResena"],
  ["apps/web/app/panel/acciones.ts", "aboutGuardar"], ["apps/web/app/panel/acciones-servicios.ts", "servicioGuardar"], ["apps/web/lib/compa/respuesta-auto.ts", "guardarAuto"]];
// Las columnas con texto a la vista que tiene que vigilar el disparador.
const COLUMNAS = { item: ["name", "descr", "svc_opts"], about: ["about", "name"], post: ["title", "body", "poll", "aviso"], coupon: ["title", "terms"], reply: ["reply"], bio: ["bio", "role", "specialties", "display_name"], section: ["name"], note: ["owner_note"], com: ["body"], comment: ["reply"], special: ["label"] };
const COM = ["publicar", "editar"], TABLA = { item: "items", about: "businesses", post: "business_posts", coupon: "coupons", reply: "reviews", bio: "business_members", section: "item_sections", note: "compa_business_settings", com: "com_posts", comment: "post_comments", special: "special_hours" };

export function viviendaJustaEnCadaTexto({ falla, sinComent }) {
  const T = "apps/web/lib/vivienda-textos.ts", dir = "packages/db/migrations";
  const fn = (f, n) => { const s = sinComent(f), i = s.search(new RegExp(`export async function ${n}\\(`)); if (i < 0) return ""; const j = s.slice(i).search(/\n\}(?!\))/); return s.slice(i, j < 0 ? undefined : i + j); }; // «\n})» cierra los parámetros, no la función
  for (const [f, n] of PUERTAS) {
    const b = fn(f, n), i = b.indexOf(".frenoVivienda("), tx = b.search(/\b(txAuditada|tx)\(/);
    if (!b) { falla(G, f, 0, `no encuentro ${n}(): el guardián se quedó sin qué comprobar`); continue; }
    if (i < 0) falla(G, f, 0, `${n}() guarda un texto público sin pasar por frenoVivienda`);
    else if (tx >= 0 && i > tx) falla(G, f, 0, `${n}(): frenoVivienda va antes de abrir la transacción (deja su registro aunque no se guarde nada)`);
    else if (n === "servicioGuardar" ? !/\}, true, async \(a\) => \(await import\("@\/lib\/vivienda-textos"\)\)\.frenoVivienda\(a\.negocio\.id/.test(b) : !/if \(vj\) return /.test(b)) falla(G, f, 0, `${n}(): si frenoVivienda responde, no se guarda`);
  }
  if (!/const alto = await antes\?\.\(a\);\s*if \(alto\) return no\(/.test(sinComent("apps/web/app/panel/acciones-servicios.ts"))) falla(G, "apps/web/app/panel/acciones-servicios.ts", 0, "hacer(): lo que frena `antes` no se guarda");
  for (const n of COM) if (!/\.frenoViviendaCom\(p\.body\);\s*if \(vj\) return /.test(fn("apps/web/lib/comunidad.ts", n))) falla(G, "apps/web/lib/comunidad.ts", 0, `${n}(): una publicación que ofrece vivienda pasa por frenoViviendaCom`);
  for (const [f, n, escribe] of [["apps/web/app/(app)/publica/acciones.ts", "publicar", /\btx\(/], ["apps/web/app/admin/acciones-negocios.ts", "editarCampo", /update businesses set/]]) {
    const b = fn(f, n), i = b.search(/frenoViviendaDe\([^;]*;\s*if \(vj\) return /), j = b.search(escribe);
    if (i < 0 || j < 0 || i > j) falla(G, f, 0, `${n}(): el nombre y lo escrito a mano pasan por frenoViviendaDe antes de escribir nada`);
  }
  const t = sinComent(T), lee = /const LEE\b[^=]*= \{([\s\S]*?)\n\};/.exec(t)?.[1] ?? "";
  const sql = readdirSync(dir).filter((x) => x.endsWith(".sql")).sort().map((x) => readFileSync(`${dir}/${x}`, "utf8").replace(/--[^\n]*/g, "")).join("\n");
  for (const [k, tb] of Object.entries(TABLA)) {
    if (!new RegExp(`(^|\\n)\\s*${k}: \``).test(lee)) falla(G, T, 0, `falta cómo se lee «${k}» en el repaso (LEE)`);
    const nom = `${tb}_vivienda`, u = Math.max(sql.lastIndexOf(`create trigger ${nom} `), -1);
    if (u < 0 || !new RegExp(`^create trigger ${nom} [^;]*on ${tb} [^;]*vivienda_marcar(?:_comentario)?\\('${k}'`).test(sql.slice(u, u + 900)) || new RegExp(`drop trigger (if exists )?${nom}\\b`).test(sql.slice(u))) falla(G, dir, 0, `falta el disparador ${nom}: un texto de ${tb} que cambia no se volvería a revisar`);
    const cols = u < 0 ? "" : (/update of ([\w, ]+?) on /.exec(sql.slice(u, u + 900))?.[1] ?? "");
    const sin = COLUMNAS[k].filter((x) => !cols.split(/,\s*/).includes(x));
    if (sin.length) falla(G, dir, 0, `${nom} no se entera si cambia ${sin.join(", ")}`);
  }
  const fr = sql.lastIndexOf("create trigger fair_housing_phrases_repasar ");
  if (fr < 0 || /drop trigger (if exists )?fair_housing_phrases_repasar/.test(sql.slice(fr))) falla(G, dir, 0, "una frase nueva tiene que dejar todo por revisar (fair_housing_phrases_repasar)");
  if (!/\["viviendaTextos", async \(\) => \(await import\("\.\/vivienda-textos"\)\)\.barrerTextosVivienda\(\)\]/.test(sinComent("apps/web/lib/barrido.ts"))) falla(G, "apps/web/lib/barrido.ts", 0, "el repaso (barrerTextosVivienda) corre en el barrido");
  const k46 = sql.lastIndexOf("function vivienda_repasar_todo()"), rt = sql.slice(k46, sql.indexOf("$$;", k46));
  if (!/update fair_housing_texts set checked_at = null, marked_at = now\(\);/.test(rt)) falla(G, dir, 0, "una frase nueva marca todos los textos, también los que el repaso tiene en la mano (vivienda_repasar_todo sin filtro)");
  if (!/create trigger property_listings_vivienda after insert or update of fees, papers, lease on property_listings for each row execute function vivienda_marcar\('item', 'business_id', 'item_id'\)/.test(sql)) falla(G, dir, 0, "los pagos, papeles y contrato de una propiedad marcan su texto (property_listings_vivienda)");
  if (!/\$\{CARGOS\} as t/.test(sinComent(T))) falla(G, T, 0, "el repaso lee el nombre de cada otro pago de la propiedad (CARGOS)");
  const rep = fn(T, "barrerTextosVivienda");
  if (!rep || new RegExp(`(update|delete from) (${Object.values(TABLA).join("|")})\\b`).test(rep)) falla(G, T, 0, "el repaso marca y abre el caso; nunca quita un texto solo: decide una persona");
  if (!/huella\(t\) !== vista/.test(fn(T, "decidirTexto"))) falla(G, T, 0, "decidirTexto decide sobre el texto que la persona leyó (la huella), no sobre uno que cambió después");
}
