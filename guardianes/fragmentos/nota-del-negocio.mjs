// 24 dic (S-93) · Guardián notaDelNegocio (datos personales): la nota que alguien le escribió al negocio no llega a la vista del equipo.
//   (1) lib/nota-negocio.ts: si la hay, sin leerla; leerla pide motivo, rol y ciudad, y deja su rastro ANTES; lo delicado y lo cifrado no se abren;
//   (2) la página solo pregunta si la hay, y solo en la vista del equipo; la pantalla la pide a verNotaNegocio (con permiso) cuando hay un motivo;
//   (3) toda lectura de operations.customer_note vive en un archivo conocido: uno nuevo se mira y se suma aquí (su dato entra al panel por sinTextoDePersonas).
// Que todo lo de una operación pase por sinTextoDePersonas lo guarda panelEquipoSoloLectura. Al revés: pruebas/alreves/alrevesNotaDelNegocio.cjs.
const G = "notaDelNegocio";
export const NOMBRE = G;
const W = "apps/web/", L = `${W}lib/nota-negocio.ts`, P = `${W}app/panel/[id]/[[...r]]/page.tsx`, C = `${W}app/panel/NotaDelEquipo.tsx`, A = `${W}app/admin/acciones-sistema.ts`;
const CONOCIDOS = new Set(["apartados", "apartados-encargo", "ayuda", "citas", "citas-panel", "citas-pro", "citas-quien", "citas-salud", "cocina-estaciones" /* C-4b: la pantalla de la cocina y el ticket, con VE_LA_NOTA y nada en la vista del equipo */, "datos/exportar", "encargos-panel", "evento-privado", "fogon" /* F-2: solo la escribe */, "fogon-panel-lee" /* F-3: «Qué cocinar», con VE_LA_NOTA y nada en la vista del equipo */, "fiestas-reservas", "inscripciones", "lugar-pedido", "mayoreo", "mercado",
  "ninos-privado", "noche-reservas", "nota-negocio", "pedidos", "pedir", "planes", "reservas", "solicitudes", "viajes", "viaje-purga", "visita-garantia", "visitas", "visitas-inm"].map((x) => `${W}lib/${x}.ts`));
const u = (t) => t.replace(/\s+/g, " ");

export function notaDelNegocio({ existsSync, falla, sinComent, archivos }) {
  for (const f of [L, P, C, A]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la nota para el negocio");
  const l = u(sinComent(L)), corte = (n) => { const i = l.indexOf(`export async function ${n}(`); return i < 0 ? "" : l.slice(i, l.indexOf("export ", i + 10) < 0 ? undefined : l.indexOf("export ", i + 10)); };
  const hay = corte("hayNotaParaNegocio"), lee = corte("leerNotaNegocio");
  if (!l.includes("const HAY = { op: `select x.nota is not null as hay, x.delicada, x.id, x.city from (${OPERACION}) x`, sol: `select x.nota is not null as hay, x.delicada, x.id, x.city from (${SOLICITUD}) x` };") || !hay.includes("(HAY[q.k], ") || /TEXTO/.test(hay) || !hay.includes("return r?.hay ? { det: det!, delicada: r.delicada } : null;")) falla(G, L, 0, "saber si hay una nota no trae su texto");
  const pasos = ["if (m.length < 10) return", 'if (!colasVisibles(s).includes("sop")) return { ok: false', "if (!x || !x.hay || x.delicada || (s.ciudadesRol.length && (!x.city || !s.ciudadesRol.includes(x.city)))) return no;", 'await auditar(c, { actor: s.id, action: "nota.negocio.leer"', "reason: m });", "TEXTO[q.k]"];
  if (!l.includes("const TEXTO = { op: `select x.nota from (${OPERACION}) x where not x.delicada`, sol: `select x.nota from (${SOLICITUD}) x where not x.delicada` };")) falla(G, L, 0, "al leer el texto se vuelve a mirar que no sea delicado");
  let k = -1; for (const p of pasos) { const j = lee.indexOf(p, k + 1); if (j < 0) { falla(G, L, 0, "leer la nota pide motivo, rol y ciudad, no abre lo delicado y deja su rastro antes de leerla"); break; } k = j; }
  if ((l.match(/o\.business_id = \$1 and o\.number = \$2/g) ?? []).length !== 1 || !l.includes("t.business_id = $1 and r.number = $2") || !l.includes('${OPERACION_DELICADA("o")} as delicada') || !l.includes("negocio_delicado(t.business_id) as delicada") || /descifrar|op_private/.test(l)) falla(G, L, 0, "la nota es de este negocio, y lo delicado se marca (lo cifrado ni se pregunta)");
  const p = u(sinComent(P));
  if (!p.includes('const notaEq = acc.soloVer ? await (await import("@/lib/nota-negocio")).hayNotaParaNegocio(d.id, ruta.det) : null;') || /leerNotaNegocio|customer_note/.test(p)) falla(G, P, 0, "la página solo dice si hay una nota, y solo al equipo");
  if (!u(sinComent(C)).includes("verNotaNegocio(negocio, nota.det, motivo)")) falla(G, C, 0, "la nota se pide con el motivo escrito");
  const a = u(sinComent(A));
  const iA = a.indexOf("export async function verNotaNegocio("), bA = iA < 0 ? "" : a.slice(iA, a.indexOf("export async", iA + 10));
  if (!bA.includes('{ const s = await requerir("neg", "ver"); return leerNotaNegocio(s, ')) falla(G, A, 0, "verNotaNegocio exige el permiso en el servidor");
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && !CONOCIDOS.has(x) && existsSync(x))) if (/\bcustomer_note\b/.test(sinComent(f))) falla(G, f, 0, "lee la nota del cliente desde un archivo nuevo: al panel entra por sinTextoDePersonas y al equipo solo por lib/nota-negocio.ts");
  { const M = `${W}lib/mayoreo.ts`, m = u(sinComent(M));
    if (!m.includes('const equipo = "negocio" in quien && !!quien.equipo;') || !m.includes("nota: equipo ? null : l.nota") || !m.includes("nota: equipo ? null : o.nota") || (m.match(/\bo\.nota\b/g) ?? []).length !== 1) falla(G, M, 0, "la nota de un pedido al por mayor no llega al equipo que mira el panel"); }
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && x !== L && x !== A && existsSync(x))) if (/\bleerNotaNegocio\b/.test(sinComent(f))) falla(G, f, 0, "la nota se lee solo por la acción con permiso (verNotaNegocio)");
}
