// 23 dic (Seguridad · S-36) · Guardián loQueCuelgaClasificado (datos personales): toda tabla que cuelga de una operación, una publicación (com_posts) o un envío
// (shipments), por llave foránea o por una columna operation_id / post_id / shipment_id sin ella, está clasificada en packages/db/mapa-de-datos.json: en
// «tablas» (qué se exporta, qué se vacía y por qué se guarda) o en «sinPersona», con su porqué en los dos idiomas. mapaDeDatos ya lo pide a las que apuntan a
// una persona; estas la tienen por su padre. Las tablas salen de las migraciones, en su orden (create, alter, rename y drop).
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesLoQueCuelga.cjs (que además compara con las llaves de la base).
export const NOMBRE = "loQueCuelgaClasificado";
const J = "packages/db/mapa-de-datos.json", MD = "packages/db/migrations";
const PADRES = "operations|com_posts|shipments", N = '(?:public\\.)?"?([a-z_][a-z0-9_]*)"?';
const REF = new RegExp(`\\breferences (?:public\\.)?"?(${PADRES})"?(?![a-z0-9_])`), SUELTA = /^"?(?:\w+_)?(operation|post|shipment)_id"? (?:bigint|integer|text|uuid)\b/;

export function loQueCuelgaClasificado({ existsSync, readFileSync, archivos, falla }) {
  const G = NOMBRE;
  if (!existsSync(J)) return falla(G, J, 0, "falta el mapa de datos");
  const mapa = JSON.parse(readFileSync(J, "utf8")), cuelga = new Map(); // tabla → columna → { f, de }
  const partir = (s) => { const r = []; let d = 0, a = ""; for (const ch of s) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && !d) { r.push(a.trim()); a = ""; } else a += ch; } if (a.trim()) r.push(a.trim()); return r; };
  const pon = (t, c, f, de) => { if (!cuelga.has(t)) cuelga.set(t, new Map()); cuelga.get(t).set(c, { f, de }); };
  const mira = (t, d, f) => { // una definición de columna o de llave
    const r = REF.exec(d), fk = /^(?:constraint "?\w+"? )?foreign key ?\(([^)]*)\)/.exec(d), s = SUELTA.exec(d), col = /^"?(\w+)"?/.exec(d)?.[1] ?? "?";
    if (r) pon(t, fk ? fk[1].replace(/["\s]/g, "") : col, f, r[1]);
    else if (s && !/\breferences\b/.test(d)) pon(t, col, f, { operation: "operations", post: "com_posts", shipment: "shipments" }[s[1]]);
  };
  for (const f of archivos.filter((x) => x.startsWith(`${MD}/`) && x.endsWith(".sql") && existsSync(x)).sort()) {
    const t = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ").replace(/'(?:[^']|'')*'/g, "''").toLowerCase().replace(/\s+/g, " ");
    for (const st of t.split(";")) {
      const c = new RegExp(`\\bcreate (?:unlogged )?table (?:if not exists )?${N} ?\\(`).exec(st);
      if (c) { let d = 0, k = c.index + c[0].length - 1; const a = k; for (; k < st.length; k++) { if (st[k] === "(") d++; else if (st[k] === ")" && !--d) break; } for (const x of partir(st.slice(a + 1, k))) mira(c[1], x, f); }
      const b = new RegExp(`\\bdrop table (?:if exists )?${N}`).exec(st); if (b) cuelga.delete(b[1]);
      const m = new RegExp(`\\balter table (?:if exists )?(?:only )?${N} (.*)$`).exec(st);
      if (m) for (const x of partir(m[2])) {
        let k;
        if ((k = /^rename to "?(\w+)"?/.exec(x))) { if (cuelga.has(m[1])) { cuelga.set(k[1], cuelga.get(m[1])); cuelga.delete(m[1]); } }
        else if ((k = /^rename (?:column )?"?(\w+)"? to "?(\w+)"?/.exec(x))) { const v = cuelga.get(m[1])?.get(k[1]); if (v) { cuelga.get(m[1]).delete(k[1]); cuelga.get(m[1]).set(k[2], v); } }
        else if ((k = /^drop (?:column )?(?:if exists )?"?(\w+)"?/.exec(x)) && k[1] !== "constraint") { cuelga.get(m[1])?.delete(k[1]); }
        else if ((k = /^add (?:column )?(?:if not exists )?(.*)$/.exec(x))) mira(m[1], k[1], f);
      }
    }
  }
  if (cuelga.size < 60) return falla(G, MD, 0, `solo ${cuelga.size} tablas que cuelgan de una operación, una publicación o un envío: el guardián no las está viendo`);
  for (const [t, cols] of [...cuelga].sort()) {
    if (!cols.size || t in (mapa.tablas ?? {})) continue;
    const s = mapa.sinPersona?.[t];
    if (s?.es?.length > 20 && s?.en?.length > 20) continue;
    const [c, { f, de }] = [...cols][0];
    falla(G, f, 0, `${t}.${c} cuelga de ${de} y ${t} no está clasificada en ${J}: en «tablas» (qué se exporta, qué se vacía o por qué se guarda) o en «sinPersona» con su porqué (es y en)`);
  }
}
