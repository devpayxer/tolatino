// S-46 (23 dic, decisión IS) · Guardián ocultarConMotivo: el equipo no oculta nada sin elegir con qué motivo ('seguridad' u 'otra').
// (1) Toda orden que oculta un negocio, evento, artículo, persona del equipo o vacante escribe hidden_cause; las que no, están en SIN con su porqué.
// (2) Las acciones del equipo rechazan ocultar sin él, y cada pantalla que las llama lo pregunta, sin nada marcado.
// Al revés: pruebas/alreves/alrevesOcultarConMotivo.cjs. Prueba: pruebas/e2e/s46-motivo-al-ocultar.cjs.
const G = "ocultarConMotivo";
export const NOMBRE = G;

export function ocultarConMotivo({ existsSync, falla, sinComent, codigo }) {
  const una = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const A = "apps/web/app/admin/";

  // (1)
  const SIN = new Map([["apps/web/lib/pausas.ts", ["hidden_by = null", "la pausa automática de un reporte: todavía no lo ha mirado nadie; al confirmarla el equipo, la causa se escribe"]],
    ["apps/web/lib/escrito-a-mano.ts", ["hidden_by = null", "lo escrito a mano que coincide con algo retenido del catálogo (1146): todavía no lo ha mirado nadie; si el equipo lo deja oculto, la causa se escribe"]]]);
  let ordenes = 0;
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app)\/.*\.tsx?$/.test(f)) continue;
    for (const m of una(f).matchAll(/`update (businesses|events|items|business_members|job_postings)(?: (?!set )\w+)? set ([^`]*)`([^;]{0,220})/g)) {
      const [, tabla, sql, args] = m, set = sql.split(/ where /)[0];
      const oculta = tabla === "events" || tabla === "job_postings" ? /hidden_at = (?:now\(\)|\$)/.test(set)
        : tabla === "business_members" ? /hidden_by_admin = (?!null)/.test(set)
        : /status = 'hidden'/.test(set) || (/status = \$\d/.test(set) && (tabla === "businesses" ? /status_by = /.test(set) : /"hidden"/.test(args)));
      if (!oculta) continue;
      ordenes++;
      if (!/hidden_cause = (?:\$\d|'seguridad'|'otra')/.test(set) && !(SIN.has(f) && set.includes(SIN.get(f)[0]))) falla(G, f, 0, `oculta (${tabla}) sin escribir hidden_cause: ${set.slice(0, 80)}…`);
    }
  }
  if (ordenes < 9) falla(G, `${A}acciones-negocios.ts`, 0, `solo se hallaron ${ordenes} órdenes que ocultan (se esperaban 9 o más): el guardián dejó de verlas`);
  if (!una("apps/web/lib/ayuda-estafa.ts").includes("hidden_cause = 'seguridad'")) falla(G, "apps/web/lib/ayuda-estafa.ts", 0, "una estafa confirmada queda con la causa «seguridad»");

  // (2)
  const ACC = [["acciones-negocios.ts", "cambiarEstado"], ["acciones-negocios.ts", "staffPagina"], ["acciones-negocios.ts", "platoOcultar"], ["acciones-negocios.ts", "vacanteOcultar"],
    ["acciones-negocios.ts", "propiedadOcultar"], ["acciones-negocios.ts", "carroOcultar"], ["acciones-colas.ts", "decidirNuevo"], ["acciones-colas.ts", "decidirRepNeg"], ["acciones-eventos.ts", "evtOcultar"]];
  for (const [f, fn] of ACC) {
    const cuerpo = una(A + f).split(`export async function ${fn}(`)[1]?.split("export async function ")[0] ?? "";
    if (!/causa: string \| null = null/.test(cuerpo) || !/\? causaOculto\(causa\) : null; if \((?:quitar|ocultar|accion === "ocultar"|oculto|\(ocultar && !soloPausar\)) && !k\) return no\(FALTA_CAUSA\(E2\)\);/.test(cuerpo) && !(fn === "cambiarEstado" && /const k = causaOculto\(causa\), seguridad = k === "seguridad"; .{0,200}if \(!k\) return no\(FALTA_CAUSA\(E2\)\);/.test(cuerpo))) falla(G, A + f, 0, `${fn}: sin la causa no se oculta`);
  }
  const LLAMA = /(?:cambiarEstado\([^()]*"(?:hidden|suspended|closed)"|decidirNuevo\([^()]*"ocultar"|decidirRepNeg\([^()]*"ocultar"|(?:platoOcultar|vacanteOcultar|evtOcultar|staffPagina)\([^()]*, true|(?:propiedadOcultar|carroOcultar)\([^()]*, true, m)[^()]*\)/g;
  let llamadas = 0;
  for (const f of codigo) {
    if (!f.startsWith(A) || !f.endsWith(".tsx")) continue;
    const t = una(f);
    for (const m of t.matchAll(LLAMA)) {
      if (/^(?:propiedad|carro)Ocultar\(.*, true\)$/.test(m[0])) continue; // «Pausar»: aún no se decide nada
      llamadas++;
      const antes = t.slice(Math.max(0, m.index - 160), m.index);
      // S-46 · Un evento enseña antes a cuántos se les devuelve y cuánto. «Es por seguridad» (ya estaba oculto por otra cosa) no pregunta la causa: es esa.
      if (m[0].startsWith("evtOcultar(") && !/previo: (?:\(\) => )?previoSeguridad\(/.test(t.slice(Math.max(0, m.index - 420), m.index))) falla(G, f, 0, `${m[0].slice(0, 60)}: antes de confirmar se lee cuántas personas y cuánto dinero se devuelve`);
      if (/^evtOcultar\(e\.id, true, m, "seguridad"\)$/.test(m[0])) continue;
      // S-46 (24 dic) · Un negocio y una persona de su equipo enseñan lo mismo antes de confirmar.
      if (/^(?:cambiarEstado|decidirNuevo|staffPagina)\(/.test(m[0]) && !/previo: (?:\(\) => )?previoNegocio\(/.test(t.slice(Math.max(0, m.index - 420), m.index))) falla(G, f, 0, `${m[0].slice(0, 60)}: antes de confirmar se lee cuántas personas y cuánto dinero se devuelve`);
      if (/, "seguridad"\)$/.test(m[0])) continue;
      if (!/elegir: elegirCausa\(E2\)/.test(antes)) falla(G, f, 0, `${m[0].slice(0, 60)}: la pantalla pregunta con qué motivo`);
    }
  }
  if (llamadas < 12) falla(G, `${A}N360.tsx`, 0, `solo se hallaron ${llamadas} pantallas que ocultan (se esperaban 12 o más): el guardián dejó de verlas`);
  if (!/elegir: ocultar && x\.k === "vac" \? elegirCausa\(E2\)/.test(una(`${A}Contenido.tsx`))) falla(G, `${A}Contenido.tsx`, 0, "ocultar una vacante desde Contenido pregunta con qué motivo");
  // (3) Lo que oculta desde otra acción del servidor (un reporte, un aviso de derechos) también pasa la causa: sin ella la acción contesta «elige» y no oculta nada.
  let dentro = 0;
  for (const f of codigo) {
    if (!f.startsWith("apps/web/") || !f.endsWith(".ts")) continue;
    for (const m of una(f).matchAll(/await (?:N\.|\(await import\("[^"]+"\)\)\.)?(cambiarEstado\([^()]*"hidden"|(?:platoOcultar|vacanteOcultar|ocultarEvento|propiedadOcultar|carroOcultar|staffPagina)\([^()]*, true)([^()]*)\)/g)) {
      dentro++;
      if (!/, (?:"otra"|"seguridad"|k|k0|causaOculto|causa)$/.test(m[2])) falla(G, f, 0, `${m[0].slice(0, 90)}: oculta desde el servidor sin pasar la causa`);
    }
  }
  if (dentro < 7) falla(G, `${A}acciones-colas.ts`, 0, `solo se hallaron ${dentro} llamadas del servidor que ocultan (se esperaban 7 o más): el guardián dejó de verlas`);
  if (/\bini:/.test(una("apps/web/lib/causa-oculto.ts"))) falla(G, "apps/web/lib/causa-oculto.ts", 0, "la causa no viene marcada: la elige una persona");
}
