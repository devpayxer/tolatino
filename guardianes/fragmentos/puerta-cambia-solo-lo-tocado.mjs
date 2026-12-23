// 23 dic · Guardián puertaCambiaSoloLoTocado (seguridad de la puerta; pta9c): cada regla de la puerta se guarda sola, sobre lo que hay en la base y con el evento cerrado.
//   Antes el panel mandaba todas las reglas como las tenía la pantalla: tocar el aviso del 90 % con la pantalla sin refrescar apagaba el freno al 100 %.
//   (1) el panel no manda las reglas leídas (G.… / ...R), solo la que se tocó;  (2) la acción no completa lo que falta con un valor propio;
//   (3) cambiarReglasAforo y reglasPuerta leen con el candado y suman el cambio a lo guardado; subirAforo pasa por ahí.
// Al revés: pruebas/alreves/alrevesPuertaSoloLoTocado.cjs. Prueba: pruebas/e2e/pta9a.cjs (a la vez) y pta9c.cjs (pantalla).
const G = "puertaCambiaSoloLoTocado";
export const NOMBRE = G;
const P1 = "apps/web/app/panel/PuertaPestanas.tsx", P2 = "apps/web/app/panel/EventosPuerta.tsx", A1 = "apps/web/app/panel/acciones-puerta-flujo.ts", A2 = "apps/web/app/panel/acciones-puerta.ts",
  F = "apps/web/lib/puerta-flujo.ts", Q = "apps/web/lib/puerta-equipo.ts";
const u = (t) => t.replace(/\s+/g, " ");
const cuerpo = (t, n) => { const i = t.indexOf(`export async function ${n}(`); if (i < 0) return ""; const j = t.indexOf("\nexport ", i + 10); return u(t.slice(i, j < 0 ? t.length : j)); };

export function puertaCambiaSoloLoTocado({ existsSync, falla, sinComent }) {
  for (const f of [P1, P2, A1, A2, F, Q]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de las reglas de la puerta");
  const llam = [...u(sinComent(P1)).matchAll(/evtPuertaAvisoFreno\(c\.d\.id, e\.id, (\{[^}]*\})\)/g)].map((m) => m[1]);
  if (llam.length < 2 || llam.some((x) => x.includes(","))) falla(G, P1, 0, "el panel manda más de una regla de aforo a la vez: devolvería las otras a como las tenía la pantalla");
  const p2 = u(sinComent(P2));
  if (!p2.includes("evtPuertaReglas(c.d.id, e.id, x)") || /guardar\(\{[^)]*\.\.\.R/.test(p2)) falla(G, P2, 0, "el panel manda todas las reglas de la puerta y no solo la que se tocó");
  const a1 = cuerpo(sinComent(A1), "evtPuertaAvisoFreno"), a2 = cuerpo(sinComent(A2), "evtPuertaReglas");
  if (!a1.includes('typeof x?.aviso === "boolean" ? { aviso: x.aviso } : {}') || !a1.includes('typeof x?.freno === "boolean" ? { freno: x.freno } : {}') || !a1.includes("cambiarReglasAforo(negocio, a.yo.id,")) falla(G, A1, 0, "la regla que no llegó se rellena con un valor propio");
  if (!a2.includes('typeof x.reentrada === "boolean" ? { reentrada: x.reentrada } : {}') || !a2.includes('typeof x.pideId === "boolean" ? { pideId: x.pideId } : {}') || !a2.includes("reglasPuerta(a.negocio.id, String(evento ?? \"\"), y, c)")) falla(G, A2, 0, "la regla de la puerta que no llegó se rellena con un valor propio");
  const f = sinComent(F), lee = cuerpo(f, "reglasAforo"), cam = cuerpo(f, "cambiarReglasAforo");
  if (!/if \(cx\) await cx\.query\(`select 1 from events where id = \$1::bigint for no key update`, \[eventoId\]\); const r = /.test(lee) || !cam.includes("reglasAforo(negocio, eventoId, c)") || !cam.includes("{ ...r, ...cambio }")) falla(G, F, 0, "cambiar una regla de aforo no lee lo guardado con el candado antes de sumarle el cambio");
  if (!cuerpo(f, "subirAforo").includes("return cambiarReglasAforo(")) falla(G, F, 0, "subir el aforo no pasa por cambiarReglasAforo");
  const q = cuerpo(sinComent(Q), "reglasPuerta");
  if (!q.includes("for no key update`") || !q.includes("r.reentrada ?? antes.reentrada") || !q.includes("r.pideId ?? antes.pideId") || !q.includes("{ ...(antes.caps ?? {}) }")) falla(G, Q, 0, "las reglas de la puerta no se suman a lo guardado con el candado");
}
