/* 28 dic (LU) · panelMenuPorPermiso: el menú del panel nuevo lo arma el servidor (lib/panel-menu.ts) con las partes de quien mira, y al navegador llega ya recortado.
   Las reglas: docs/diseno/plan/panel-menu-reglas.md. Al revés: pruebas/alreves/alrevesPanelMenu.cjs. */
import { readdirSync } from "node:fs";
export const NOMBRE = "panelMenuPorPermiso";
// Entrada → su parte: la tabla aprobada. Una entrada nueva se agrega aquí, en la tabla del plan y en lib/panel-menu.ts.
const PARTE = { inicio: "ord", miscitas: "own", pedidos: "ord", citas: "ord", menu: "cat", rsv: "ord", cot: "ord", productos: "cat", servicios: "cat", delivery: "dlv", fogon: "ord", renta: "cat", envios: "dlv", eventos: "evt", nov: "page", jobs: "cat", clientes: "ord", mensajes: "msg", cobros: "pay", pagina: "page", equipo: "team" };
const FUNCION = { pedidos: "cat", citas: "cat", rsv: "cat", eventos: "evt", nov: "page", jobs: "cat" };
// La parte que page.tsx pide para abrir una dirección (su línea de accesoPanel la vigila panelPartesSinFuga, palabra por palabra).
const parteDe = (a) => { const r = a.split("?")[0]; return /^\/(hoy|clientes|fogon)(\/|$)/.test(r) ? "ord" : r === "/citas" ? "own" : r === "/mensajes" ? "msg" : /^\/vendes(\/|$)/.test(r) ? "cat" : r === "/entrega" || r === "/envios" ? "dlv" : r === "/cobros" ? "pay" : r === "/eventos" ? "evt" : r === "/pagina/equipo" ? "team" : /^\/pagina(\/|$)/.test(r) ? "page" : null; };
export function panelMenuPorPermiso({ existsSync, falla, sinComent }) {
  const G = NOMBRE, L = "apps/web/lib/panel-menu.ts", P = "apps/web/app/panel/[id]/[[...r]]/page.tsx", B = "apps/web/lib/panel.ts", D = "apps/web/app/panel/limpio", M = "packages/db/migrations/1460_panel_limpio.sql";
  for (const f of [L, P, B, M]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const lee = (f) => sinComent(f).replace(/\s+/g, " "), l = lee(L), p = lee(P), b = lee(B);
  const pide = (f, s, x, m) => { if (!(typeof x === "string" ? s.includes(x) : x.test(s))) falla(G, f, 0, m); };
  // 1 · Cada entrada declara su parte, y es la que pide su dirección.
  const T = l.slice(l.indexOf("export const ENTRADAS"), l.indexOf("const suyas =")), E = [...T.matchAll(/\{ k: "(\w+)", g: "\w+", parte: (?:"(\w+)"|null), a: "([^"]+)"/g)].map((m) => ({ k: m[1], parte: m[2] ?? null, a: m[3] }));
  if (E.length !== (T.match(/\{ k: /g) ?? []).length || E.length !== Object.keys(PARTE).length) falla(G, L, 0, "hay una entrada que no está en la tabla aprobada, o le falta su parte o su dirección");
  for (const e of E) if (!PARTE[e.k] || e.parte !== PARTE[e.k] || parteDe(e.a) !== e.parte) falla(G, L, 0, `la entrada «${e.k}» no pide la parte de la dirección que abre (${e.a})`);
  const F = [...l.slice(l.indexOf("const FUNCIONES"), l.indexOf("function funciones(")).matchAll(/\{ k: "(\w+)", mod: "\w+", parte: "(\w+)"/g)];
  if (F.length !== Object.keys(FUNCION).length || F.some(([, k, x]) => FUNCION[k] !== x)) falla(G, L, 0, "una función de «Agregar función» no pide la parte de su acción");
  // 2 · Se filtra por la parte antes de agregar, y antes de contar.
  pide(L, l, "const suyas = (acc: Acceso, x: Negocio) => ENTRADAS.filter((e) => (e.parte === null || puedeParte(acc.partes, e.parte)) && e.sale(x, acc));", "el menú no se filtra por la parte de cada entrada");
  pide(L, l, "const L = FUNCIONES.filter((f) => puedeParte(acc.partes, f.parte) && f.aplica(x))", "«Agregar función» manda funciones de una parte que la persona no tiene");
  pide(L, l, "const partes = E.flatMap((e) => e.cuenta ?? []).filter((p) => puedeParte(acc.partes, PERMISO_PARTE[p]));", "se cuentan cosas de una parte que la persona no tiene");
  pide(L, l, 'puedeParte(acc.partes, "msg") ? qAcceso<', "los mensajes sin leer se cuentan sin la parte Mensajes");
  pide(L, l, "return { entradas: E.map(({ k, g, a }) => ({ k, g, a, ...(num[k] ? { n: num[k] } : {}) })), funciones: funciones(acc, x), volver: !acc.soloVer };", "al navegador viaja algo más que claves, direcciones y cuentas");
  // 3 · La pantalla pinta lo que llegó: no decide por partes, por quién es ni por módulos.
  const archivos = existsSync(D) ? readdirSync(D).filter((f) => /\.tsx?$/.test(f)) : [];
  if (!archivos.includes("Marco.tsx")) falla(G, D, 0, "falta el marco del panel nuevo");
  for (const f of archivos) if (/\bd\.(partes|kind|mods)\b|\b(partes|kind|mods)\b[^=;]*\} = (c\.)?d\b/.test(lee(`${D}/${f}`))) falla(G, `${D}/${f}`, 0, "la pantalla nueva decide el menú por su cuenta (partes, kind o mods)");
  // 4 · La vista del equipo: sin números, sin «Agregar función» y siempre a la página.
  pide(L, l, /if \(!acc\.soloVer\) \{ const partes = /, "la vista del equipo pide los números");
  pide(L, l, /export async function primeraLimpia\(acc: Acceso\): Promise<string> \{ if \(acc\.soloVer\) return "\/pagina";/, "la vista del equipo no entra a la página del negocio");
  pide(L, l, "export const mueveFunciones = (acc: Acceso) => !acc.soloVer && PARTES_FUNCION.some((p) => puedeParte(acc.partes, p));", "«Agregar función» se abre en la vista del equipo o sin ninguna de sus partes");
  pide(L, l, "if (!mueveFunciones(acc)) return [];", "las funciones viajan a quien no puede moverlas");
  pide(P, p, /if \(agregar && !mueveFunciones\(acc\)\) redirect\(/, "/agregar se abre sin poder mover ninguna función");
  // 28 dic · Aceptar cobra: tocar varias veces mientras el servidor contesta aceptaba también el pedido de la fila que sube.
  const UI = "packages/ui/src/panel/Limpio.tsx", u = existsSync(UI) ? lee(UI) : "", fila = (f) => (archivos.includes(f) ? lee(`${D}/${f}`) : "");
  if (!u.includes("if (!toqueDeRebote(e, fila)) a.onClick?.();") || !u.includes("fila !== undefined ? <BotonDeFila key={i} a={a} fila={fila} />")) falla(G, UI, 0, "un botón de fila no descarta el toque que cae en la fila de otra persona");
  if (!fila("Inicio.tsx").includes('<BotonDeFila v="primary" a={x.a} fila={x.key} />')) falla(G, D, 0, "«Aceptar» en una lista no usa el botón de fila");
  if (/\breqRow\(|\bBotonDeFila\b/.test(fila("Pedidos.tsx"))) falla(G, `${D}/Pedidos.tsx`, 0, "la lista de Pedidos trae un botón suelto: se acepta en Inicio o dentro del pedido");
  // 31 dic · «El lunes pasado a esta hora llevabas…»: dinero de otro día. Solo con «Hoy y pedidos», nunca lo de un dueño anterior y nunca en la vista del equipo.
  const VH = "apps/web/lib/vendido-hoy.ts", CO = "apps/web/lib/cobros.ts";
  pide(VH, lee(VH), "or not coalesce(operacion_de_dueno_anterior($1, o.id), true))", "lo vendido hoy o hace una semana cuenta lo de un dueño anterior");
  pide(VH, lee(VH), "($2::int = 0 or case when o.status = 'done' then o.done_at else o.cancelled_at end <= ${HASTA}) and ${SUYO}) x`", "lo vendido hace una semana no se corta a esta hora, o alguno de los dos días no mira de quién era");
  pide(CO, lee(CO), 'return soloLectura() ? null : (await import("./vendido-hoy")).semanaPasadaHoy(negocio);', "lo vendido hace una semana sale en la vista del equipo");
  pide(P, p, 'ruta.sec === "hoy" && !ruta.sub && ord && vendido != null ? await import("@/lib/cobros")', "lo vendido hace una semana se lee sin «Hoy y pedidos»");
  const BL = "packages/ui/src/panel/Bloques.tsx", bl = lee(BL), pn = lee("apps/web/app/panel/Panel.tsx");
  if (!bl.includes("if (enCurso) { if (margen) filasOcupadas(false); return true; }") || !bl.includes("if (si) detener(true); else if (enCurso) margen = setTimeout(() => { margen = undefined; detener(false); }, 600);")) falla(G, BL, 0, "con una acción en curso los botones de fila siguen respondiendo");
  if (!/start\(async \(\) => \{ filasOcupadas\(true\);/.test(pn) || !pn.includes("useLayoutEffect(() => { filasOcupadas(pending); return () => filasOcupadas(false); }, [pending]);")) falla(G, "apps/web/app/panel/Panel.tsx", 0, "el panel no detiene los botones de fila mientras el servidor contesta");
  // 5 · Nace apagado, y apagado no corre nada de esto.
  pide(M, sinComent(M).replace(/\s+/g, " "), "('panel.limpio', false,", "panel.limpio no nace apagado");
  pide(P, p, /const lim2 = lim \? \{ \.\.\.\(await menuDelPanel\(acc\)\)/, "el menú nuevo se arma con el interruptor apagado");
  if ((p.match(/\bmenuDelPanel\(/g) ?? []).length !== 1) falla(G, P, 0, "el menú se arma en más de un sitio");
  // 6 · El aterrizaje y el menú, de la misma lista.
  pide(L, l, /return \(x \? suyas\(acc, x\) : \[\]\)\.reduce</, "el aterrizaje no sale de la misma lista que el menú");
  pide(B, b, 'if (await panelLimpio()) return (await import("./panel-menu")).primeraLimpia(acc);', "con el panel nuevo, el aterrizaje no usa la lista del menú");
  pide(P, p, /if \(raiz\) redirect\(`\/panel\/\$\{acc\.negocio\.id\}\$\{await primeraSeccion\(acc\)\}\$\{resto\(\)\}`\)/, "la raíz del panel no va a la primera entrada de quien mira");
}
