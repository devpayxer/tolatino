// 24 dic · Guardián busquedaSinDecirla (S-75; datos personales): lo que se escribe en un buscador del Super Admin o del panel no va en la dirección.
//   (1) la llave: AES-256-GCM con la llave derivada de ESA persona, con vencimiento, y solo una con sesión la recibe;
//   (2) la única pieza que arma la dirección (app/_buscar/ir.ts) quita lo escrito y pone la llave; un ?q= que no es un número de operación o de caso no se usa tal cual;
//   (3) ninguna pantalla del Super Admin ni del panel arma por su cuenta una dirección con lo buscado: cada `ir` que toca «q» o «buscar» pasa por direccionDe, y un
//       enlace fijo «?q=» lleva solo lo de ENLACES;
//       un archivo que arma una dirección con URLSearchParams y navega, o pasa por direccionDe, o está en SIN_CAJA (leído: sus filtros salen de una lista, nadie escribe);
//       y cada nombre de filtro que un enlace fijo lleva con un dato está en FILTROS: uno nuevo se lee antes de entrar;
//   (4) cada página que lee lo buscado lo abre con conBusqueda, y cada exportación con filtrosConBusqueda; una llave vencida o ajena se dice (?bv=1) y nunca exporta ni enseña la lista entera como si fuera lo buscado;
//   (5) la ruta a la que se vuelve tras entrar (middleware) va sin lo buscado; dar la llave tiene tope por persona y minuto.
// Catálogo y Textos buscan en listas de To'Latino (platos, ayudas, cadenas), sin datos de personas: están en SIN_PERSONAS.
// Al revés: pruebas/alreves/alrevesBusquedaSinDecirla.cjs. De punta a punta: pruebas/e2e/busqueda-sin-decirla.cjs.
const G = "busquedaSinDecirla";
export const NOMBRE = G;
const W = "apps/web/", L = `${W}lib/busqueda.ts`, I = `${W}app/_buscar/ir.ts`, C = `${W}app/_buscar/acciones.ts`, AD = `${W}app/admin/`;
const SIN_PERSONAS = new Set(["Catalogo.tsx", "TextosAyuda.tsx", "TextosCadenas.tsx", "catalogo/page.tsx", "textos/page.tsx", "textos/cadenas/page.tsx"].map((x) => AD + x));
// Lo que un enlace fijo puede llevar: el número de una operación, o el id público de un negocio.
const ENLACES = new Set(["repartidor", "x.numero", "x.numero!", "z.numero", "x.num", "x.number", "id"]);
// Arman su dirección con filtros de una lista (pestañas, estados, ciudades, fechas, cursores, ids): nadie escribe en ellos.
const SIN_CAJA = new Set(["admin/AjustesTx.tsx", "admin/Analitica.tsx", "admin/Colas.tsx", "admin/ColasCotizaciones.tsx", "admin/ColasUrgencias.tsx", "admin/Crecimiento.tsx", "admin/DevolucionesFirmaTx.tsx", "admin/DisputasTx.tsx", "admin/DriveAdmin.tsx", "admin/Gamificacion.tsx", "admin/Planes.tsx", "admin/PuertaAuditoria.tsx", "admin/PuertaIncidencias.tsx", "admin/SistemaAppsBeta.tsx", "admin/TextosPaginas.tsx", "panel/Panel.tsx"].map((x) => `${W}app/${x}`));
const FILTROS = new Set(["antes", "app", "art", "autor", "c", "caso", "cat", "ciudad", "cola", "cp", "despues", "det", "dia" /* el día de una venta del Fogón, por su número: sale de una lista */, "ed", "fecha", "g", "id", "negocio", "op", "q", "r", "repartidor", "sub", "subir", "tab", "terminos", "v", "venta"]);
const N = `${W}lib/numero-de-algo.ts`, MW = `${W}middleware.ts`;
const u = (t) => t.replace(/\s+/g, " ");

export function busquedaSinDecirla({ existsSync, falla, sinComent, archivos }) {
  for (const f of [L, I, C, N]) if (!existsSync(f)) return falla(G, f, 0, "falta la pieza común de los buscadores");
  const l = u(sinComent(L)), i = u(sinComent(I)), c = u(sinComent(C)), n = u(sinComent(N));
  // (1)
  if (!l.includes('const llave = (uid: string) => llaveDerivada("busqueda", uid);') || !l.includes('createCipheriv("aes-256-gcm", llave(uid), iv)') || !l.includes("d.setAuthTag(x.subarray(12, 28));")) falla(G, L, 0, "la llave se cifra y se comprueba con la de esa persona");
  if (!l.includes("claro.writeUInt32BE(Math.floor(Date.now() / 1000) + HORAS * 3600, 0);") || !l.includes("return claro.readUInt32BE(0) * 1000 < Date.now() ? null :") || !/HORAS = (?:[1-9]|1[0-2]),/.test(l)) falla(G, L, 0, "la llave caduca (12 horas como mucho)");
  if (!c.includes("if (!u || !t) return { b: null, tope: false };") || !c.includes("return { b: sellarBusqueda(t, u.id) };")) falla(G, C, 0, "la llave se da solo con sesión, y para esa persona");
  if (!/if \(!\(await dentroDelTope\("buscar_llave", u\.id, \d{2,3}\)\)\) return \{ b: null, tope: true \};/.test(c)) falla(G, C, 0, "dar la llave no tiene tope por persona y minuto");
  // (2)
  if (!i.includes('if (u.has(campo)) { u.delete(campo); u.delete("b"); }') || !i.includes('u.set("b", r.b);') || /u\.set\(campo/.test(i)) falla(G, I, 0, "direccionDe quita lo escrito de la dirección y pone la llave");
  if (!n.includes('/^(?:\\d{1,6}|[A-Za-z]{1,4}-?\\d{1,9}(?:-\\d{1,4})?)$/') || !l.includes("!esNumeroDeAlgo(r[campo]!.trim()) ? { ...r, [campo]: undefined } : r;") || !l.includes('u.set("b", sellarBusqueda(v, uid)); redirect(')) falla(G, L, 0, "en ?q= solo vale el número de una operación o de un caso");
  if (!l.includes("const v = abrirBusqueda(b, uid); return v === null ? null : { ...r, [campo]: v };") || !/if \(!f\) \{.{0,260}u\.set\("bv", "1"\); redirect\(/.test(l)) falla(G, L, 0, "una llave vencida o de otra persona enseña la lista entera sin decirlo");
  if (!/h\.set\(RUTA_ADMIN, rutaSinBuscado\(req\.nextUrl\.pathname, req\.nextUrl\.searchParams\)/.test(u(sinComent(MW))) || !n.includes('for (const k of ["q", "buscar"])')) falla(G, MW, 0, "la ruta a la que se vuelve tras entrar lleva lo buscado");
  for (const [f, re] of [["ui.tsx", /<AvisoBusqueda en=/], ["../panel/Panel.tsx", /if \(vencio\) toast\(busquedaVencida\(/]]) if (!re.test(sinComent(AD.replace("admin/", "") + (f.startsWith("..") ? f.slice(3) : `admin/${f}`)))) falla(G, AD + f, 0, "la búsqueda vencida no se dice en pantalla");
  // (3) y (4)
  let vistas = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/(?:app\/(?:admin|panel)\/.*\.tsx?|lib\/.*\.ts)$/.test(x) && !SIN_PERSONAS.has(x) && existsSync(x))) {
    const t = sinComent(f);
    for (const m of t.matchAll(/[?&](?:q|buscar)=(?:\$\{(?:encodeURIComponent\()?([^)}]*)|["'`]\s*\+)/g)) if ((!/^apps\/web\/lib\//.test(f) || /\/(?:admin|panel)\b[^\s"'`]*$/.test(t.slice(Math.max(0, m.index - 80), m.index))) && !ENLACES.has((m[1] ?? "").trim())) falla(G, f, t.slice(0, m.index).split("\n").length, "un enlace lleva lo buscado en la dirección (?q=…): va con direccionDe (app/_buscar/ir.ts)");
    for (const m of t.matchAll(/\/(?:admin|panel)\/[^\s"'`]*?[?&](\w+)=(?:\$\{|["'`]\s*\+)/g)) if (!FILTROS.has(m[1])) falla(G, f, t.slice(0, m.index).split("\n").length, `un enlace lleva «${m[1]}» con un dato: si alguien lo escribe va con direccionDe; si sale de una lista, a FILTROS`);
    if (/\.tsx$/.test(f) && /new URLSearchParams\(/.test(t) && /router\.(?:push|replace)\(|c\.nav\(|\birDe\w*\(/.test(t) && !/\bdireccionDe\(/.test(t) && !SIN_CAJA.has(f)) falla(G, f, 0, "este archivo arma direcciones y navega: con lo que alguien escribe, por direccionDe; si no hay caja, a SIN_CAJA");
    // Lo que se escribe en una caja nunca es argumento de quien navega, tenga el nombre que tenga.
    if (/\.tsx$/.test(f) && !/\bdireccionDe\(/.test(t)) for (const m of t.matchAll(/type: "search"[^}]{0,300}?onChange: (set\w+)/g)) {
      const v = new RegExp(`\\[(\\w+), ${m[1]}\\]`).exec(t)?.[1];
      if (v && new RegExp(`\\b(?:ir|irDe|push|replace|nav)\\((?:[^;\\n]{0,200}[^\\w."])?${v}\\b(?!:)`).test(t)) falla(G, f, 0, `lo escrito en la caja («${v}») se manda en la dirección: va con direccionDe`);
    }
    if (/\bir\(\{[^}]*\b(?:q|buscar):|\.set\("(?:q|buscar)"/.test(t)) {
      vistas++;
      if (!/\bdireccionDe\(/.test(t)) falla(G, f, 0, "este buscador pone lo escrito en la dirección: su `ir` pasa por direccionDe (app/_buscar/ir.ts)");
      for (const m of t.matchAll(/const ir = [\s\S]*?\n(?= {0,2}\S)/g)) if (/["\s{(]q\b|buscar/.test(m[0]) && !m[0].includes("direccionDe(") && /router\.(?:push|replace)|c\.nav/.test(m[0])) falla(G, f, t.slice(0, m.index).split("\n").length, "este `ir` navega con lo buscado sin pasar por direccionDe");
    }
    if (/\/page\.tsx$/.test(f) && /\bsp\.(?:q|buscar)\b|\.q \?\?|leerFiltros(?:Tx|Cont|Evt)?\(|leerFiltroDlv\(/.test(t) && !/\bconBusqueda\(/.test(t)) falla(G, f, 0, "la página lee lo buscado sin abrir su llave (conBusqueda)");
    if (/^apps\/web\/app\/admin\/acciones.*\.ts$/.test(f) && (/\bleerFiltros(?:Tx|Cont|Evt)?\((?!con\))/.test(t.replace(/import[^;]*;/g, "").replace(/\{ leerFiltros[^}]*\}/g, "")) || (/\bleerFiltros(?:Tx|Cont|Evt)?\(con\)/.test(t) && !/const con = filtrosConBusqueda\([^;]*;\s*if \(!con\) return /.test(t)))) falla(G, f, 0, "la exportación usa los filtros sin abrir la llave (filtrosConBusqueda)");
  }
  if (vistas < 10) falla(G, I, 0, `encontré ${vistas} buscadores: el patrón ya no los encuentra`);
}
