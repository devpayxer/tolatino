// Seguridad · S-46 (23 dic) · Guardián inscOculto (dinero): en Inscripciones, lo que el equipo tiene oculto no se confirma, no recibe otra propuesta ni se acepta.
//   (1) se mira el negocio y el servicio con su fila tomada, en el orden de todos (negocio, artículo, reserva);  (2) el «no» sale antes de escribir.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesInscOculto.cjs. Lo que pasa de verdad: pruebas/e2e/insc-oculto.cjs.
const G = "inscOculto", I = "apps/web/lib/inscripciones.ts", P = "pruebas/e2e/insc-oculto.cjs", E = "apps/web/lib/ayuda-estafa.ts";
export const NOMBRE = G;
export function inscOculto({ existsSync, falla, sinComent }) {
  for (const f of [I, P]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const t = sinComent(I), fn = (n) => { const i = t.indexOf(`function ${n}(`); return i < 0 ? "" : t.slice(i, t.indexOf("\n}\n", i)); };
  const m = fn("ocultoPorElEquipo"), b = m.indexOf("from businesses where id = $1 for share"), a = m.indexOf("for share of i`");
  if (b < 0 || a < b || !m.includes('return !b || ["hidden", "suspended", "closed"].includes(b.st) ? "negocio" : i?.st === "hidden" || pausaPorEstafa(b.pausa) ? "servicio" : null;')) falla(G, I, 0, "ocultoPorElEquipo: el negocio y después el servicio, con su fila tomada");
  if (!m.includes("modules_off->'svc'->>'reason' as pausa")) falla(G, I, 0, "ocultoPorElEquipo: lee la pausa por posible estafa");
  const e = existsSync(E) ? sinComent(E) : "";
  if (!e.includes("(motivo.startsWith(MARCA_PAUSA) || motivo.startsWith(MARCA_RETIRO))") || !e.includes("const motivo = `${MARCA_PAUSA} (") || !e.includes("const razon = `${MARCA_RETIRO} (")) falla(G, E, 0, "la pausa por estafa se reconoce por la misma marca con la que se escribe, en revisión y sancionada");
  const of = fn("ofrecerCupo"), v = of.indexOf("if (!x || x.off.svc || !(await servicio(c, negocio, w.item))) return no("), u = of.indexOf("update waitlist_entries w set");
  if (v < 0 || u < v) falla(G, I, 0, "ofrecerCupo: no ofrece el cupo de un servicio que no está a la vista");
  for (const [n, llama] of [["responderInsc", 'const oculto = paso !== "nohay" ? await ocultoPorElEquipo(c, negocio, numero) : null;'], ["inscCliente", 'const oculto = que !== "cancelar" && que !== "nogracias" ? await ocultoPorElEquipo(c, o0.biz, numero) : null;']]) {
    const f = fn(n), h = f.indexOf(llama), l = f.search(/leerInsc\(c, [^\n]*, true\)/), s = f.indexOf('if (oculto) return oculto === "negocio" ? { ok: false, msg: textoParte("negocio", '), w = f.indexOf("set status = 'confirmed'"), p = f.indexOf("insert into change_proposals");
    if (h < 0 || l < h) falla(G, I, 0, `${n}: mira si está oculto antes de tomar la inscripción`);
    if (s < l || w < s || (p >= 0 && p < s)) falla(G, I, 0, `${n}: el «no» de lo oculto sale antes de escribir`);
  }
}
