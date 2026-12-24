// 23 dic (alta, IV) · Guardián altaConDestino. La clase: lo que el dueño contestaba al dar de alta su negocio no llegaba a su página ni a su panel (16 de 17 categorías), y
// lo que no contestó salía puesto de fábrica (cover, edades, licencia, carros y casas de muestra). Al revés: pruebas/alreves/alrevesAltaConDestino.cjs.
// Afirma, sobre la config de verdad (se evalúa, no se busca texto):
// (1) Toda pregunta del paso 2 (FLOW[categoría].own.qs) tiene su fila en apps/web/lib/onb/destinos.ts, y ninguna fila sobra.
// (2) Cada destino existe: su tabla y su columna en las migraciones, y la función que la escribe, en su archivo, usa ESA respuesta.
// (3) Ninguna pregunta trae respuesta de fábrica (las excepciones, con su motivo, están aquí abajo: agregar una es decisión del fundador).
// (4) «Lo que vendes» no trae nada marcado ni con precio si el dueño no contestó nada; Bienes Raíces y Venta de Autos no traen lista.
// (5) publicar() revisa las respuestas en el servidor (limpiasC1) ANTES de validar los pasos y las aplica dentro de su transacción; nada vuelve al JSON category_attrs.items.
// (6) Una licencia del alta nace «por verificar» con su caso en la cola: alta-respuestas.ts nunca escribe un estado verificado.
export const NOMBRE = "altaConDestino";
const DE_FABRICA = {
  "NEG-HOGAR.zone": 10, // la zona se ve elegida en su mapa y la persona la cambia ahí mismo; sin una no hay a quién enseñarle el negocio
  "NEG-FIESTA.dep": 0, // 0 = «Sin depósito», lo que la página dice si no hay
  "NEG-SALUD.cash": 0, // 0 = «Sin precio»: la página dice «Pregunta el precio»
};
const vacio = (v) => v == null || v === false || (Array.isArray(v) && v.length === 0);
const D = "docs/diseno/pantallas/datos/", DEST = "apps/web/lib/onb/destinos.ts", RESP = "apps/web/lib/onb/alta-respuestas.ts", LISTA = "apps/web/lib/onb/alta-lista.ts", PUB = "apps/web/app/(app)/publica/acciones.ts";

export function altaConDestino({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  const G = NOMBRE, flujo = D + "onb-neg-flow.js", no = (f, t) => falla(G, f, 0, t);
  for (const f of [flujo, DEST, RESP, LISTA, PUB]) if (!existsSync(f)) return no(f, "falta el archivo");
  const w = {};
  new Function("window", readFileSync(D + "onb-neg-data.js", "utf8") + "\n" + readFileSync(flujo, "utf8"))(w);
  const FLOW = w.TLOnbFlow.FLOW, src = readFileSync(DEST, "utf8");
  const DESTINOS = new Function(src.slice(src.indexOf("const R =")).replace("export const DESTINOS: Record<string, Record<string, Destino>> =", "return")
    .replace(/\((guarda: string[^)]*)\): Destino =>/, (_, a) => `(${a.replace(/: string/g, "")}) =>`))();
  const migs = readdirSync("packages/db/migrations").filter((f) => f.endsWith(".sql")).map((f) => readFileSync("packages/db/migrations/" + f, "utf8").replace(/--[^\n]*/g, ""));
  const columna = (t, c) => migs.some((m) => new RegExp(`create table (if not exists )?${t}\\s*\\([\\s\\S]*?\\n?\\s*\\b${c}\\b\\s+[a-z]`, "i").test(m) || new RegExp(`alter table (if exists )?(only )?${t}\\b[^;]*\\badd column (if not exists )?${c}\\b`, "i").test(m));
  const fnDe = (txt, n) => { const i = txt.search(new RegExp(`(function ${n}\\b|const ${n} =)`)); if (i < 0) return ""; const j = txt.slice(i + 1).search(/\n(export |async function |function |const [A-Z_]+[:= ])/); return txt.slice(i, j < 0 ? undefined : i + 1 + j); };
  if (Object.keys(FLOW).length < 17) no(flujo, `se leyeron ${Object.keys(FLOW).length} categorías de 17: la config no se está evaluando entera`);

  for (const [cat, F] of Object.entries(FLOW)) {
    const Q = F.own.qs, dest = DESTINOS[cat] ?? {};
    for (const q of Q) {
      const id = `${cat}.${q.k}`, x = dest[q.k];
      if (!x) { no(DEST, `(1) la pregunta ${id} no tiene destino: di dónde se guarda y dónde se ve, o no la preguntes`); continue; }
      if (!(q.def === DE_FABRICA[id] && id in DE_FABRICA) && !vacio(q.def)) no(flujo, `(3) ${id} trae ${JSON.stringify(q.def)} de fábrica: lo que el dueño no contestó no se publica`);
      const [t, c] = x.guarda.split("."), [arch, fn] = x.aplica.split("#");
      if (!t || !c || !columna(t, c)) no(DEST, `(2) ${id}: ${x.guarda} no existe en las migraciones`);
      for (const v of ["pagina", "panel", "buscador", "admin"]) if (!x[v]) no(DEST, `(1) ${id}: falta decir dónde se ve (${v}); «—» si a propósito no se ve ahí`);
      const usa = (txt) => new RegExp(`\\b(o|r|resp|own0|dv\\.cx)\\??\\.${q.k}\\b`).test(txt);
      if (fn === "map" || fn === "list") {
        const cuerpo = fn === "map" ? String(F.map) : readFileSync(flujo, "utf8").match(/function list\([\s\S]*?\n  function hours/)?.[0] ?? "";
        if (!usa(cuerpo)) no(flujo, `(2) ${id}: ${fn}() no usa esta respuesta y su destino dice que sí`);
      } else {
        const f = arch.startsWith("app/") || arch.startsWith("lib/") ? "apps/web/" + arch : arch, txt = existsSync(f) ? sinComent(f) : "", cuerpo = fnDe(txt, fn);
        if (!cuerpo) no(DEST, `(2) ${id}: ${x.aplica} no existe`);
        else if (f === RESP && !usa(cuerpo)) no(RESP, `(2) ${id}: ${fn}() no lee r.${q.k} y su destino dice que la guarda`);
      }
    }
    for (const k of Object.keys(dest)) if (!Q.some((q) => q.k === k)) no(DEST, `(1) ${cat}.${k} tiene destino y ya no se pregunta: quítala`);
    for (const k of Object.keys(F.lists).filter((k) => Array.isArray(F.lists[k]))) {
      const L = w.TLOnbFlow.list(cat, [], {});
      for (const it of L) if (it.on || (it.p > 0)) no(flujo, `(4) «${it.n[0]}» (${cat}) sale marcado o con precio sin que el dueño lo diga`);
    }
  }
  for (const cat of ["NEG-INMUEBLE", "NEG-DEALER"]) if (Object.values(FLOW[cat].lists).some((L) => Array.isArray(L) && L.length)) no(flujo, `(4) ${cat} trae propiedades o carros de muestra: cada uno se agrega en el panel`);
  const list = readFileSync(flujo, "utf8").match(/function list\([\s\S]*?\n  function hours/)?.[0] ?? "";
  if (!/let on = 0, p = 0,/.test(list)) no(flujo, "(4) list() tiene que empezar con nada marcado y sin precio (let on = 0, p = 0)");

  const pub = sinComent(PUB), i = pub.indexOf("limpiasC1(d)"), v = pub.indexOf("for (const p of SEQ) if (!okPaso(p, d))"), tx = pub.indexOf("id = await tx(async (c) =>"), ap = pub.indexOf("await aplicarRespuestas(c,");
  if (i < 0 || v < 0 || i > v) no(PUB, "(5) publicar() limpia las respuestas (d.own = limpiasC1(d)) antes de validar los pasos");
  if (tx < 0 || ap < tx || !/await aplicarRespuestas\(c, \{[^}]*resp: d\.own \}\)/.test(pub)) no(PUB, "(5) publicar() aplica las respuestas (aplicarRespuestas) dentro de su transacción");
  if (/\{ items: productos \}|'\{items\}'|jsonb_build_object\('items'/.test(pub + sinComent(LISTA) + sinComent(RESP))) no(PUB, "(5) lo que vende va en filas de items, nunca en category_attrs.items");
  const resp = sinComent(RESP);
  if (!/insert into licenses \([\s\S]*?'review', 'publica'/.test(resp) || !/insert into queue_items[\s\S]*?'lic', 'license'/.test(resp)) no(RESP, "(6) la licencia del alta nace 'review', de fuente 'publica' y con su caso en la cola Licencias");
  if (/'(valid|verified)'/.test(resp)) no(RESP, "(6) el alta nunca escribe una licencia verificada");
}
