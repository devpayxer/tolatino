// 24 dic · Guardián busquedaSinDecirla (S-75; datos personales): lo que se escribe en un buscador del Super Admin o del panel no va en la dirección.
//   (1) la llave: AES-256-GCM con la llave derivada de ESA persona, con vencimiento, y solo una con sesión la recibe;
//   (2) la única pieza que arma la dirección (app/_buscar/ir.ts) quita lo escrito y pone la llave; un ?q= que no es un número de operación o de caso no se usa tal cual;
//   (3) ninguna pantalla del Super Admin ni del panel arma por su cuenta una dirección con lo buscado: cada `ir` que toca «q» o «buscar» pasa por direccionDe, y un
//       enlace fijo «?q=» lleva solo lo de ENLACES;
//   (4) cada página que lee lo buscado lo abre con conBusqueda, y cada exportación con filtrosConBusqueda.
// Catálogo y Textos buscan en listas de To'Latino (platos, ayudas, cadenas), sin datos de personas: están en SIN_PERSONAS.
// Al revés: pruebas/alreves/alrevesBusquedaSinDecirla.cjs. De punta a punta: pruebas/e2e/busqueda-sin-decirla.cjs.
const G = "busquedaSinDecirla";
export const NOMBRE = G;
const W = "apps/web/", L = `${W}lib/busqueda.ts`, I = `${W}app/_buscar/ir.ts`, C = `${W}app/_buscar/acciones.ts`, AD = `${W}app/admin/`;
const SIN_PERSONAS = new Set(["Catalogo.tsx", "TextosAyuda.tsx", "TextosCadenas.tsx", "catalogo/page.tsx", "textos/page.tsx", "textos/cadenas/page.tsx"].map((x) => AD + x));
// Lo que un enlace fijo puede llevar: el número de una operación, o el id público de un negocio.
const ENLACES = new Set(["x.numero", "x.numero!", "x.num", "x.number", "id"]);
const u = (t) => t.replace(/\s+/g, " ");

export function busquedaSinDecirla({ existsSync, falla, sinComent, archivos }) {
  for (const f of [L, I, C]) if (!existsSync(f)) return falla(G, f, 0, "falta la pieza común de los buscadores");
  const l = u(sinComent(L)), i = u(sinComent(I)), c = u(sinComent(C));
  // (1)
  if (!l.includes('const llave = (uid: string) => llaveDerivada("busqueda", uid);') || !l.includes('createCipheriv("aes-256-gcm", llave(uid), iv)') || !l.includes("d.setAuthTag(x.subarray(12, 28));")) falla(G, L, 0, "la llave se cifra y se comprueba con la de esa persona");
  if (!l.includes("claro.writeUInt32BE(Math.floor(Date.now() / 1000) + HORAS * 3600, 0);") || !l.includes("return claro.readUInt32BE(0) * 1000 < Date.now() ? null :") || !/HORAS = (?:[1-9]|1[0-2]),/.test(l)) falla(G, L, 0, "la llave caduca (12 horas como mucho)");
  if (!c.includes("return u && t ? sellarBusqueda(t, u.id) : null;")) falla(G, C, 0, "la llave se da solo con sesión, y para esa persona");
  // (2)
  if (!i.includes('if (u.has(campo)) { u.delete(campo); u.delete("b"); }') || !i.includes('u.set("b", b);') || /u\.set\(campo/.test(i)) falla(G, I, 0, "direccionDe quita lo escrito de la dirección y pone la llave");
  if (!l.includes('/^(?:\\d{1,6}|[A-Za-z]{1,4}-?\\d[A-Za-z0-9-]{0,13})$/') || !l.includes("!esNumeroDeAlgo(r[campo]!.trim()) ? { ...r, [campo]: undefined } : r;") || !l.includes('u.set("b", sellarBusqueda(v, uid)); redirect(')) falla(G, L, 0, "en ?q= solo vale el número de una operación o de un caso");
  // (3) y (4)
  let vistas = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/(?:app\/(?:admin|panel)\/.*\.tsx?|lib\/(?:admin|panel)[^/]*\.ts)$/.test(x) && !SIN_PERSONAS.has(x) && existsSync(x))) {
    const t = sinComent(f);
    for (const m of t.matchAll(/[?&](?:q|buscar)=(?:\$\{(?:encodeURIComponent\()?([^)}]*)|["'`]\s*\+)/g)) if (!ENLACES.has((m[1] ?? "").trim())) falla(G, f, t.slice(0, m.index).split("\n").length, "un enlace lleva lo buscado en la dirección (?q=…): va con direccionDe (app/_buscar/ir.ts)");
    if (/\bir\(\{[^}]*\b(?:q|buscar):|\.set\("(?:q|buscar)"/.test(t)) {
      vistas++;
      if (!/\bdireccionDe\(/.test(t)) falla(G, f, 0, "este buscador pone lo escrito en la dirección: su `ir` pasa por direccionDe (app/_buscar/ir.ts)");
      for (const m of t.matchAll(/const ir = [\s\S]*?\n(?= {0,2}\S)/g)) if (/["\s{(]q\b|buscar/.test(m[0]) && !m[0].includes("direccionDe(") && /router\.(?:push|replace)|c\.nav/.test(m[0])) falla(G, f, t.slice(0, m.index).split("\n").length, "este `ir` navega con lo buscado sin pasar por direccionDe");
    }
    if (/\/page\.tsx$/.test(f) && /\bsp\.(?:q|buscar)\b|\.q \?\?|leerFiltros(?:Tx|Cont|Evt)?\(|leerFiltroDlv\(/.test(t) && !/\bconBusqueda\(/.test(t)) falla(G, f, 0, "la página lee lo buscado sin abrir su llave (conBusqueda)");
    if (/^apps\/web\/app\/admin\/acciones.*\.ts$/.test(f) && /\bleerFiltros(?:Tx|Cont|Evt)?\((?!filtrosConBusqueda\()/.test(t.replace(/import[^;]*;/g, "").replace(/\{ leerFiltros[^}]*\}/g, ""))) falla(G, f, 0, "la exportación usa los filtros sin abrir la llave (filtrosConBusqueda)");
  }
  if (vistas < 10) falla(G, I, 0, `encontré ${vistas} buscadores: el patrón ya no los encuentra`);
}
