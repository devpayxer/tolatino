// 23 dic (VI) · Guardián sugerenciasDelAlta. La clase: el alta sugería, de su lista vieja, lo que el catálogo aprobado de esa categoría retiene hasta el abogado o hasta comprobar
// una licencia o un permiso (trámites de inmigración a quien no es abogado, seguros, consulta por video, masaje, microblading, servicios funerarios…).
// Al revés: pruebas/alreves/alrevesSugerenciasDelAlta.cjs. Afirma:
// (1) Cada sugerencia de lib/onb/datos.ts está ligada a sus artículos aprobados (o dicha LIBRE) y lib/onb/sugerencias-control.json es el que sale de los catálogos.
// (2) Evaluando la regla de verdad con cada subcategoría de cada categoría: nada retenido se sugiere, y los formularios de inmigración no salen para nadie en el alta.
// (3) La pantalla y publicar() pasan la lista por esa regla; en publicar() el control lo pone el servidor antes de revisar los pasos.
// (4) El control se lee en vivo de la base (control, espera, estado y marca de licencia), también con el catálogo apagado.
// (5) Un precio ya contestado cuyo artículo está retenido se guarda oculto.
import path from "node:path";
import { createRequire } from "node:module";
import { genera, articulos } from "../../scripts/catalogo/sugerencias-alta.mjs";
export const NOMBRE = "sugerenciasDelAlta";
const W = "apps/web/", DAT = W + "lib/onb/datos.ts", JS = W + "lib/onb/sugerencias-control.json", COM = W + "lib/onb/sugerencias-comun.ts", SRV = W + "lib/onb/sugerencias.ts", PUB = W + "app/(app)/publica/", LIS = W + "lib/onb/alta-lista.ts";
const MIGRA = ["Renovación de residencia (I-90)", "Ciudadanía (N-400)", "Permiso de trabajo (I-765)", "Petición familiar (I-130)", "Consulta de inmigración", "Defensa en corte"];

export function sugerenciasDelAlta({ readFileSync, existsSync, falla, sinComent }) {
  const no = (f, t) => falla(NOMBRE, f, 0, t);
  for (const f of [DAT, JS, COM, SRV, LIS]) if (!existsSync(f)) return no(f, "falta el archivo");
  // (1)
  const { mal, json } = genera();
  for (const m of mal) no(DAT, m);
  if (readFileSync(JS, "utf8") !== json) no(JS, "no es el que sale de los catálogos aprobados: corre node scripts/catalogo/sugerencias-alta.mjs");
  // (2)
  const { cargar } = createRequire(import.meta.url)(path.resolve("pruebas/lib/ts-servidor.cjs")), { retenida, arma } = cargar(COM);
  const { arts, enteras } = articulos(), D = JSON.parse(json), cats = Object.keys(D.sug), todas = [...new Set([...arts.map((a) => a.sub), ...Object.keys(enteras)])], catDe = (s) => s.replace(/-\d+$/, "");
  const subs = todas.map((id) => ({ id, cat: catDe(id), es: id })), solo = new Map(arts.map((a) => [`${a.sub}|${a.key}`, a.propio]));
  // Dos bases: con el catálogo apagado y sin cargar (manda el archivo) y encendido con todo cargado, donde el artículo de una subcategoría retenida entera está en «normal» si él solo no pide nada.
  const bases = { "apagada": arma(cats, D, { subs, controles: [], articulos: [], encendidas: [] }),
    encendida: arma(cats, D, { subs, controles: Object.keys(enteras).map((id) => ({ id })), articulos: arts.map((a) => ({ sub: a.sub, key: a.key, ret: solo.get(`${a.sub}|${a.key}`) })), encendidas: todas.map((id) => ({ id })) }) };
  let vistas = 0, retenidas = 0;
  for (const [base, C] of Object.entries(bases)) for (const [cat, sug] of Object.entries(D.sug)) for (const s of todas.filter((x) => catDe(x) === cat)) for (const [n, R] of Object.entries(sug)) {
    vistas++;
    const suyas = R.filter((x) => x[0] === s), propia = D.propias[cat]?.includes(n);
    const toca = !!enteras[s] || (suyas.length || propia ? suyas.some((x) => x[2]) : R.some((x) => x[2]));
    if (toca) retenidas++;
    if (toca && !retenida(C[cat], [s], n)) return no(COM, `«${n}» se sugiere en ${s} y su catálogo lo tiene retenido (base ${base})`);
    if (!toca && retenida(C[cat], [s], n)) return no(COM, `«${n}» no se sugiere en ${s} y nada lo retiene (base ${base})`);
    if (cat === "NEG-PRO" && MIGRA.includes(n) && !retenida(C[cat], [s], n)) return no(COM, `«${n}» se sugiere en el alta (${s}): ahí nadie tiene su licencia comprobada`);
  }
  if (vistas < 10000 || retenidas < 2000) no(COM, `solo se cruzaron ${vistas} sugerencias (${retenidas} retenidas): el guardián no está mirando bien`);
  if (!retenida(null, [], "x")) no(COM, "sin saber el control, no se sugiere");
  // (3)
  const log = sinComent(PUB + "logica.ts"), acc = sinComent(PUB + "acciones.ts"), pag = sinComent(PUB + "page.tsx");
  if (!/Fl\.list\(d\.cat, d\.subs, d\.own\)\.filter\(\(it: Fila\) => !retenida\(C, d\.subs \|\| \[\], it\.n\[0\]\)\)\.map\(/.test(log)) no(PUB + "logica.ts", "la lista del paso 3 no pasa por la regla (retenida)");
  if ((log.match(/Fl\.list\(/g) ?? []).length !== 3) no(PUB + "logica.ts", "alguien más lee la lista del alta: pásala por retenida y súmala aquí");
  const pone = acc.indexOf("d.control = d.cat ? (await controlAlta([d.cat]))[d.cat]"), pasos = acc.indexOf("for (const p of SEQ) if (!okPaso(p, d))");
  if (pone < 0 || pasos < pone) no(PUB + "acciones.ts", "publicar() tiene que poner él el control de las sugerencias, antes de revisar los pasos");
  if (!/controlAlta\(\)/.test(pag)) no(PUB + "page.tsx", "la pantalla no recibe el control de las sugerencias");
  // (4)
  const srv = sinComent(SRV);
  for (const [re, q] of [[/t\.control <> 'normal'/, "el control"], [/t\.hold_reason is not null/, "la espera"], [/t\.status <> 'on'/, "el estado"], [/'licencia' = any\(t\.marks\)/, "la marca de licencia"], [/from subcategorias_controladas /, "la subcategoría entera"]]) if (!re.test(srv)) no(SRV, `ya no se lee ${q} de la base`);
  const lee = srv.slice(srv.indexOf("select t.subcategory_id"), srv.indexOf("k.key = t.key"));
  if (!lee || /catalog_on|categories/.test(lee)) no(SRV, "la regla vale también con el catálogo apagado: no la ates a catalog_on");
  if (!/return arma\(cats, D, \{ subs: S\.rows, controles: E\.rows, articulos: T\.rows, encendidas: C\.rows \}\)/.test(srv)) no(SRV, "el control se arma en otro lado: el guardián ya no lo ve (arma, en sugerencias-comun.ts)");
  // (5)
  if (!/it\.ret \? \{ sell: false \}/.test(sinComent(LIS)) || !/guardadas\(d\)\.map\(\((\w+)\) => \(\{ \.\.\.\1, ret: true \}\)\)/.test(acc) || !/ret: "ret" in /.test(acc)) no(LIS, "un precio contestado con su artículo retenido se guarda, y oculto");
}
