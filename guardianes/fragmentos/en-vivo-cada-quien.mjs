// Seguridad · S-28 (23 dic) · Guardián enVivoCadaQuien (permisos y datos personales: CE, nace con su «al revés»). Las rutas en vivo (SSE) comparten UNA conexión con la base
// por proceso. Todo archivo de lib/ que escucha la base y reparte a quien mira guarda cada escucha atada a la petición que la abrió (AsyncResource.bind): la sesión que
// se comprueba después es siempre la suya. Al revés: pruebas/alreves/alrevesEnVivoCadaQuien.cjs. De punta a punta: pruebas/e2e/s28-rutas-en-vivo.cjs.
export const NOMBRE = "enVivoCadaQuien";

export function enVivoCadaQuien({ falla, sinComent, archivos }) {
  const G = NOMBRE; let n = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x))) {
    const s = sinComent(f);
    if (!/query\(\s*["'`]listen\s/i.test(s)) continue;
    const E = [...s.matchAll(/(?:^|\n)export (?:async )?function (escuchar\w*)\(([^)]*)\)[^\n]*\{\n/g)];
    // La Configuración se recarga para todo el proceso, no para quien mira: ninguna ruta se apunta ahí.
    if (f === "apps/web/lib/cambios-config.ts") {
      for (const r of archivos.filter((x) => /^apps\/web\/app\/.*route\.ts$/.test(x))) if (/\balCambiarConfig\b/.test(sinComent(r))) falla(G, r, 0, "una ruta no escucha la recarga de Configuración: es de todo el proceso");
      continue;
    }
    if (!E.length) { falla(G, f, 0, "reparte avisos de la base a quien mira sin una función escuchar…: no se puede ver a qué petición pertenece cada uno"); continue; }
    for (const m of E) {
      n++;
      const cb = m[2].match(/(\w+)\s*:\s*Cb\b/)?.[1], i = m.index + m[0].length, t = s.slice(i, s.indexOf("\n}", i)), v = cb && t.match(new RegExp(`const (\\w+)(?:\\s*:\\s*Cb)? = AsyncResource\\.bind\\(${cb}\\);`))?.[1];
      if (!v || !new RegExp(`\\.add\\(${v}\\)`).test(t) || !new RegExp(`\\.delete\\(${v}\\)`).test(t) || new RegExp(`\\.(?:add|delete|push|set)\\([^)\\n]*\\b${cb}\\b`).test(t)) falla(G, f, 0, `${m[1]}: cada escucha se guarda atada a la petición que la abrió (AsyncResource.bind), y es esa la que se quita`);
      if (!/import \{ AsyncResource \} from "node:async_hooks";/.test(s)) falla(G, f, 0, `${m[1]}: AsyncResource es el de node:async_hooks`);
    }
  }
  if (n < 6) falla(G, "apps/web/lib/ruta-vivo.ts", 0, `solo encontré ${n} escuchas en vivo (puerta, ruta, avisos, mensajes, comunidad y panel): el guardián no está mirando donde debe`);
}
