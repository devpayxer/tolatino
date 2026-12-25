// 25 dic · Seguridad · S-141 · Guardián colasDecideLoQueVio (dinero: CE, nace con su «al revés»). Las decisiones de Colas sobre algo que otro puede cambiar (la ayuda, la renta, lo escrito a mano) se toman sobre lo que miró quien decide.
//   (1) La versión de la ayuda es su updated_at, y todo lo que la cambia lo mueve; la de la renta, lo que la ficha enseña y puede cambiar.
//   (2) decidirSop y reponerSop la comparan con la solicitud bloqueada, sin esperarla, ANTES de tocar dinero o crear nada; decidirRenta, con la renta tomada.
//   (3) decidirSop, al cerrar, mira si la persona la amplió mientras salía el dinero.   (4) La ficha la enseña y cada botón la manda.
// Al revés: pruebas/alreves/alrevesColasVisto.cjs. De verdad: pruebas/e2e/colas-visto.cjs y s86-tarde.cjs.
export const NOMBRE = "colasDecideLoQueVio";
const V = "apps/web/lib/visto-colas.ts", AC = "apps/web/app/admin/acciones-colas.ts", RE = "apps/web/lib/rentas.ts", CO = "apps/web/lib/admin-colas.ts", UI = "apps/web/app/admin/Colas.tsx";
// Lo que cambia una solicitud sin mover su versión: solo el aviso del plazo (no lo ve quien decide) y la segunda escritura de la propuesta aceptada (la primera, en la misma transacción, ya la movió).
const SIN_VERSION = { "apps/web/lib/citas-salidas.ts": /^update help_requests h set close_notice_at = now\(\) from/, "apps/web/lib/ayuda-acuerdo.ts": /^update help_requests set agreed_cents = \$2, agreed_state = 'applied', agreed_at = now\(\), agreed_due_cents = 0 where/ };
export function colasDecideLoQueVio({ existsSync, falla, sinComent, archivos }) {
  const G = NOMBRE, faltan = [V, AC, RE, CO, UI].filter((f) => !existsSync(f));
  if (faltan.length) { for (const f of faltan) falla(G, f, 0, "no existe: se decidiría dinero sobre algo que ya cambió"); return; }
  const v = sinComent(V), a = sinComent(AC), re = sinComent(RE), co = sinComent(CO), ui = sinComent(UI);
  const si = (c, f, m) => { if (!c) falla(G, f, 0, m); };
  const orden = (t, ...xs) => { let i = 0; for (const x of xs) { const j = t.indexOf(x, i); if (j < 0) return false; i = j + x.length; } return true; };
  const trozo = (t, x) => { const i = t.indexOf(x), j = t.indexOf("\n}\n", i); return i < 0 ? "" : t.slice(i, j); };
  // (1)
  si(v.includes("VISTO_AYUDA_SQL = (h: string) => `extract(epoch from ${h}.updated_at)::text`"), V, "la versión de la ayuda es su updated_at");
  for (const c of ["status", "due_on", "said_at", "said_photo", "not_back_at", "hold_lost_at", "late_status", "late_asked_cents", "gap_cents", "gap_decided_cents", "damage_status", "damage_cents", "damage_note", "damage_photo", "said_miles", "review_at", "received_on", "late_days", "late_cents", "damage_decided_cents"]) si(v.includes("${r}." + c), V, `la versión de la renta no mira ${c}`);
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x) && existsSync(x))) {
    const t = sinComent(f); if (!t.includes("update help_requests")) continue;
    for (const m of t.matchAll(/update help_requests\b[^`]*/g)) if (!/updated_at = (?:now|clock_timestamp)\(\)/.test(m[0]) && !SIN_VERSION[f]?.test(t.slice(m.index, m.index + 240))) falla(G, f, 0, "cambia una solicitud sin mover su updated_at: quien la decide no se entera");
  }
  // (2)
  const to = trozo(v, "export async function tomarSolicitud");
  si(orden(to, "from payments where operation_id = $1::bigint order by id for update`", "from operations where id = $1::bigint for update`", "from help_requests h where h.id = $1::bigint for update nowait`"), V, "tomarSolicitud toma los cobros, la operación y la solicitud, en ese orden y sin esperar por la última");
  si(to.includes('return h && typeof x.visto === "string" && x.visto === h.visto ? { cambio: false, ampliada: h.ampliada } : { cambio: true };'), V, "tomarSolicitud da por bueno algo que no se miró");
  const so = trozo(a, "export async function decidirSop("), rp = trozo(a, "export async function reponerSop(");
  si(orden(so, "V.sinTrabarse(() => tx(", "for update of q`", "await V.tomarSolicitud(c, { op: q.op, ayuda: q.hid, visto });", "if (t.cambio) return E2(V.AYUDA_CAMBIO.es, V.AYUDA_CAMBIO.en);", "ampliada = t.ampliada;", "fiestaDia.decidirCaso(", "acordarRebaja(", "cancelarNoAtendida(", "cobros.anotarDevolucionOperacion(", "cobros.anotarDevolucionPago("), AC, "decidirSop mueve dinero sin mirar antes que la solicitud sea la que se vio");
  si(orden(rp, "V.sinTrabarse(() => tx(", "for update of q`", "if ((await V.tomarSolicitud(c, { op: q.op, ayuda: q.subject_id, visto })).cambio) return no(", "reponerVisita(", "reponerEn("), AC, "reponerSop repone sin mirar antes que la solicitud sea la que se vio");
  const da = trozo(re, "export async function resolverDano(");
  si(orden(da, "await tomarRenta(c, x)", '${VISTO_RENTA_SQL("r")} as v', "?.v !== d?.visto) return { ok: false, msg: RENTA_CAMBIO };", "update rentals set"), RE, "resolverDano decide sin mirar antes que la renta sea la que se vio");
  si(trozo(a, "export async function decidirRenta(").includes("visto: d?.visto ?? null }, s.id,"), AC, "decidirRenta deja caer lo que se vio");
  const EM = "apps/web/lib/escrito-a-mano.ts", em = sinComent(EM);
  for (const c of [".name", ".descr", ".status = 'hidden'", ".removed_at is not null", ".business_id and z.status <> 'withdrawn'"]) si((em.match(/VISTO_ESCRITO_SQL = [^\n]*/)?.[0] ?? "").includes("${i}" + c), EM, `la versión de lo escrito a mano no mira ${c}`);
  si(em.includes('select ${VISTO_ESCRITO_SQL("i")} as v from items i where i.id = $1::bigint and i.business_id = $2`, [item, negocio]'), EM, "vistoEscrito no lee la versión de ese artículo");
  si(em.includes('${VISTO_ESCRITO_SQL("i")} as visto'), EM, "la ficha de lo escrito a mano no trae su versión");
  si(orden(trozo(a, "export async function decidirMano("), "from items where id = (select q.subject_id::bigint", "await abrir(c, s, id)", 'typeof visto !== "string" || (await EM.vistoEscrito(c, q.subject_id, q.business_id)) !== visto) return E2(V.ESCRITO_CAMBIO.es', "EM.decidirEscrito(c,"), AC, "decidirMano decide sin mirar antes que lo escrito sea lo que se vio");
  // (3)
  si(orden(so, "select 1 from help_requests where id = $1::bigint for update`", "select widened_at::text as ampliada from help_requests where id = $1::bigint`", "if (hoy?.ampliada !== ampliada) {", "status = 'resolved'"), AC, "decidirSop cierra sin mirar si la ampliaron mientras salía el dinero");
  si(so.split("V.sinTrabarse(() => tx(").length === 3, AC, "decidirSop, al anotar y al cerrar, repite si se cruza con otro camino: si no, el dinero sale y el caso no se cierra");
  si(/onBack=\{\(\) => \{ if \(err\) refrescar\(alDia\); onBack\(\); \}\}/.test(ui), UI, "volver después de un «no» deja el caso como se abrió: se mandaría siempre lo viejo");
  // (3b) Ampliar y cerrar la devolución toman lo mismo en otro orden: la que la base tumbe se repite; si no, el dinero sale y la decisión se corta.
  for (const [f, fn, g] of [["apps/web/lib/cobros.ts", "export async function cerrarDevolucionPago(", "const guardar = async () => { const h = await tx("], ["apps/web/lib/ayuda-cita.ts", "export async function pedirAyudaCita(", "const guardar = () => tx("]])
    si(orden(trozo(sinComent(f), fn), g, 'await guardar().catch((e) => { if ((e as { code?: string })?.code !== "40P01") throw e; return guardar(); })'), f, `${fn.slice(22, -1)} no se repite si se cruza con otra`);
  // (4)
  si(co.includes('${VISTO_AYUDA_SQL("h")} as visto'), CO, "la ficha de la ayuda no trae su versión"); si(co.includes('${VISTO_RENTA_SQL("r")} as visto'), CO, "la ficha de la renta no trae su versión");
  const cada = (re1, re2, m) => { const L = ui.match(re1) ?? []; si(L.length > 0 && L.every((x) => re2.test(x)), UI, m); };
  cada(/=> decidirSop\([^\n]*?\) ?\}/g, /, h\.visto\) ?\}$/, "un botón de «Resolver» no manda lo que se vio"); cada(/=> reponerSop\([^)]*\)/g, /, h\.visto\)$/, "un botón de «Reponer» no manda lo que se vio"); cada(/=> decidirRenta\([^\n]{0,40}/g, /\(k\.id, \{ visto: r\.visto,/, "un botón de la renta no manda lo que se vio"); cada(/=> decidirMano\([^)]*\)/g, /, m\.visto\)$/, "un botón de lo escrito a mano no manda lo que se vio");
}
