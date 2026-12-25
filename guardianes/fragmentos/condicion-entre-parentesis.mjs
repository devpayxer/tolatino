// Guardián condicionEntreParentesis (Seguridad · S-140): un trozo de SQL con un «or» suelto (fuera de paréntesis y de case … end) no se pega a un «and» ni a un «not»:
// se envuelve entero en paréntesis, él o el sitio donde se usa. Mira constantes, funciones cortas y con cuerpo, objetos, condicionales, lo escrito en el sitio y
// join(" or "), en su archivo y donde se importan. Lo que entra como parámetro de una función no lo sigue.
// Tampoco ve tres formas (se miran al leer el cambio): «… and a or b» escrito entero en un solo texto, los trozos unidos con +, y join(" and ") con un «or» suelto dentro.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesCondicionEntreParentesis.cjs. En vivo: pruebas/e2e/a1-callejon.cjs, sección 9.
const G = "condicionEntreParentesis";
export const NOMBRE = G;

/* Salta un texto entre comillas y dice dónde sigue el código. */
const trasTexto = (t, k) => { const z = t[k]; k++; while (k < t.length && t[k] !== z && t[k] !== "\n") k += t[k] === "\\" ? 2 : 1; return k + 1; };
/* Lee una plantilla desde su comilla: su texto con cada ${…} cambiado por una marca, lo de dentro de cada uno con su sitio, y dónde termina. */
function plantilla(t, i) {
  let r = "", j = i + 1; const ex = [];
  while (j < t.length) {
    const c = t[j];
    if (c === "\\") { r += t[j + 1]; j += 2; continue; }
    if (c === "`") return { r, ex, fin: j };
    if (c === "$" && t[j + 1] === "{") {
      let d = 1, k = j + 2;
      while (d && k < t.length) {
        const q = t[k];
        if (q === "`") { k = plantilla(t, k).fin + 1; continue; }
        if (q === '"' || q === "'") { k = trasTexto(t, k); continue; }
        if (q === "/" && t[k + 1] === "/") { while (k < t.length && t[k] !== "\n") k++; continue; }
        if (q === "{") d++; else if (q === "}") d--;
        k++;
      }
      const x = t.slice(j + 2, k - 1); ex.push([x, r.length]); r += /^\s*[A-Z][A-Z0-9_]{2,}\b/.test(x) ? "\u0002" : "\u0001"; // \u0002: una condición con nombre (ABIERTA, SIN_PAGAR(…))
      j = k; continue;
    }
    r += c; j++;
  }
  return { r, ex, fin: j };
}
/* ¿Es una condición con un «or» a la vista? Una consulta entera (select, update…) no lo es. */
function orSuelto(r) {
  if (!/\b(?:is null|is not null|exists|like)\b|[=<>\u0002]|\bin \(/i.test(r)) return false;
  let d = 0, cs = 0;
  for (const m of r.replace(/--[^\n]*/g, "").replace(/'(?:[^']|'')*'/g, "''").matchAll(/[()]|\b(?:case|end|or|select|update|delete|insert|from|with)\b/gi)) {
    const w = m[0].toLowerCase();
    if (w === "(") d++; else if (w === ")") d--; else if (w === "case") cs++; else if (w === "end") cs--;
    else if (d === 0 && cs === 0) return w === "or";
  }
  return false;
}
/* Los textos y plantillas de una expresión (sin entrar en los ${…}). */
function trozos(s) {
  const o = [];
  for (let k = 0; k < s.length;) {
    if (s[k] === "`") { const p = plantilla(s, k); o.push(p.r); k = p.fin + 1; }
    else if (s[k] === '"' || s[k] === "'") { const f = trasTexto(s, k); o.push(s.slice(k + 1, f - 1)); k = f; }
    else if (s[k] === "/" && s[k + 1] === "/") { while (k < s.length && s[k] !== "\n") k++; }
    else k++;
  }
  return o;
}
/* Hasta dónde llega lo que se define (cuerpo: hasta la llave que cierra la función). */
function hasta(t, k, cuerpo = false) {
  let d = 0;
  while (k < t.length) {
    const q = t[k];
    if (q === "`") { k = plantilla(t, k).fin + 1; continue; }
    if (q === '"' || q === "'") { k = trasTexto(t, k); continue; }
    if (q === "/" && t[k + 1] === "/") { while (k < t.length && t[k] !== "\n") k++; continue; }
    if (!cuerpo && d === 0 && (q === ";" || (q === "," && /^,\s*\w+\s*[:=]/.test(t.slice(k, k + 40))))) return k;
    if ("([{".includes(q)) d++; else if (")]}".includes(q) && --d < 0) return k;
    k++;
  }
  return k;
}
const DEFINE = /(?:\b(?:const|let|function)\s+|[,{]\s*)(\w+)\s*(?:\([^)]*\)[^{;=]*\{|(?::[^=;\n{]+)?=(?!=)|:)/g;

export function condicionEntreParentesis({ falla, archivos, readFileSync }) {
  const T = new Map(archivos.filter((f) => /^(apps|packages|services)\/.*\.(tsx?|mjs|cjs)$/.test(f) && !f.startsWith("packages/ui/src/ds/")).map((f) => [f, readFileSync(f, "utf8")]));
  const sueltas = new Map(), copias = []; let vistas = 0;
  const suma = (n, f) => { if (!sueltas.has(n)) sueltas.set(n, new Set()); sueltas.get(n).add(f); };
  for (const [f, t] of T) for (const m of t.matchAll(DEFINE)) {
    const i = m.index + m[0].length, e = t.slice(i, Math.min(hasta(t, i, m[0].endsWith("{")), i + 20000)); vistas++;
    const partes = /\breturn\b/.test(e) ? [...e.matchAll(/\breturn\s+/g)].map((x) => e.slice(x.index + x[0].length, hasta(e, x.index + x[0].length))) : [e];
    for (const p of partes) {
      if (/^\s*\(*await\b/.test(p)) continue;
      if (trozos(p).some(orSuelto)) suma(m[1], f);
      const c = /^\s*(?:\([^)]*\)\s*=>\s*)?`\$\{(\w+)\}`\s*$/.exec(p); if (c) copias.push([m[1], f, c[1]]); // const A = `${B}`
    }
  }
  if (vistas < 20000 || !sueltas.size) return falla(G, "apps/web/lib", 0, "no encuentro las condiciones de SQL (¿cambió la forma de escribirlas?)");
  for (const [n, f, de] of copias) if (sueltas.has(de)) suma(n, f);
  const suya = (n, f, t) => sueltas.get(n).has(f) || new RegExp(`import[^;]*\\b${n}\\b[^;]*from`).test(t);
  for (const [f, t] of T) {
    const mira = (s, linea) => {
      const p = plantilla(s, 0);
      for (const [x, en] of p.ex) {
        if (/\b(?:and|not)\s*$/i.test(p.r.slice(0, en)) || /^\s*and\b/i.test(p.r.slice(en + 1))) {
          const fuera = (z) => { let d = 0; for (const q of x.slice(0, z.index)) d += q === "(" ? 1 : q === ")" ? -1 : 0; return d === 0; }; // lo que va de argumento, no
          const n = [...x.matchAll(/[A-Za-z_]\w*/g)].filter((z) => sueltas.has(z[0]) && fuera(z)).map((z) => z[0]).find((z) => suya(z, f, t));
          if (n || trozos(x).some(orSuelto) || /\.join\(\s*["'`]\s*or\s*["'`]/i.test(x)) falla(G, f, linea, `${n ?? "una condición escrita en el sitio"} tiene un «or» suelto y va junto a un «and»: envuélvela entera en paréntesis`);
        }
        for (let q = x.indexOf("`"); q >= 0;) { mira(x.slice(q), linea); q = x.indexOf("`", plantilla(x, q).fin + 1); }
      }
      return p.fin;
    };
    for (let k = t.indexOf("`"); k >= 0;) k = t.indexOf("`", k + mira(t.slice(k, k + 20000), t.slice(0, k).split("\n").length) + 1);
  }
}
