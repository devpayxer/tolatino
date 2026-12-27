// 23 dic (carril Confianza, pieza 1; docs/diseno/plan/carril-confianza.md §1) · Guardián reporteDeNegocio: reportar un negocio o una propiedad y decidir su caso.
//   (1) reportarNegocio es la única puerta: la nota pasa por tapar(), toma el candado de la cosa antes de mirar nada, y antes de guardar comprueba que se ve, que
//       no es lo suyo y el tope del día (el contador compartido, limiteDia); reabre solo un reporte cerrado; nunca oculta nada;
//   (2) decidirRepNeg: ocultar pide neg:retirar; el candado de la cosa va ANTES del caso (el mismo orden que reportar), la ciudad del negocio se comprueba y
//       cierra todos los reportes abiertos, con cada persona una sola vez;
//   (3) nadie fuera del equipo sabe quién reportó: lo que lee el caso no trae a la persona, y al dueño solo le llega el nombre y el motivo de quien decide;
//   (4) ocultar es un solo camino: decidirRepNeg llama, en un solo sitio, a las acciones de la ficha 360 y no bloquea antes el negocio (lo bloquean ellas);
//   (5) la base sabe de quién es una propiedad reportada (caso_partes) y acepta todos los motivos de la pantalla.
// Al revés: pruebas/alreves/alrevesReporteNegocio.cjs. Prueba: pruebas/e2e/reportar-negocio.cjs.
const G = "reporteDeNegocio";
export const NOMBRE = G;
const W = "apps/web", RC = `${W}/lib/reportar-negocio.ts`, CO = `${W}/lib/reportar-negocio-comun.ts`, AR = `${W}/lib/admin-rep-neg.ts`, AC = `${W}/app/admin/acciones-colas.ts`, CL = `${W}/lib/admin-colas.ts`,
  DM = "packages/db/migrations", M = `${DM}/1223_reportar_negocio_y_propiedad.sql`;
const u = (t) => t.replace(/\s+/g, " ");

export function reporteDeNegocio({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [RC, CO, AR, AC, CL, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de los reportes de negocios");
  const trozo = (f, fn) => { const t = u(sinComent(f)), i = t.indexOf(`export async function ${fn}(`), j = i < 0 ? -1 : t.indexOf(" export ", i + 10); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
  const orden = (f, t, xs, msg) => { let k = -1; for (const x of xs) { const n = t.indexOf(x, k + 1); if (n < 0) return falla(G, f, 0, msg); k = n; } };
  // (1)
  const r = trozo(RC, "reportarNegocio");
  if (!/const n = tapar\(/.test(r) || !r.includes("userId, motivo, n, grave")) falla(G, RC, 0, "la nota del reporte no pasa por tapar()");
  orden(RC, r, ["limiteDia(c, userId, \"reportes\")", "[LLAVE_REP(kind, id)]", "from businesses b join business_stats_cache s on s.business_id = b.id where", "if (!t) return noEsta;", "if (x.suyo) return", "if (x.ya) return", "if (!lim.ok) return lim;", "if (x.hoy >= 10) return", "insert into content_reports", "insert into queue_items"],
    "reportar no comprueba en orden: tope compartido, candado de la cosa, que se vea, que no sea lo suyo y que no lo haya reportado ya, antes de guardar");
  if (!r.includes("es_su_negocio($1::uuid") || (r.match(/sus_cuentas\(cuenta_que_queda\(\$1::uuid\)\)/g) ?? []).length < 2) falla(G, RC, 0, "«lo suyo» deja fuera su otra cuenta o su equipo");
  if (/update (businesses|items)\b|cambiarEstado|propiedadOcultar/.test(r)) falla(G, RC, 0, "un reporte no oculta nada solo: lo decide una persona del equipo");
  const rc = u(sinComent(RC));
  if (!rc.includes("where content_reports.status <> 'open'`") || (rc.match(/do update set \$\{REABRE\}/g) ?? []).length !== 2) falla(G, RC, 0, "un reporte nuevo reabre solo uno ya cerrado");
  for (const s of ["b.id = $1 and b.status = 'active'", "b.status = 'active' and b.category_id = 'NEG-INMUEBLE' and pl.status in ('available', 'pending') and i.removed_at is null and i.status = 'live' and i.sell and ${MAYORES_OK(\"pl\")} and ${CONTROL_OK(\"i\")}"]) if (!rc.includes(s)) falla(G, RC, 0, "se reporta algo que no se ve en público");
  for (const f of codigo) if (f !== RC && /^apps\/web\/.*\.tsx?$/.test(f) && /insert into content_reports[^`]*values \('(business|property)'/.test(sinComent(f))) falla(G, f, 0, "un reporte de negocio o propiedad fuera de reportarNegocio");
  // (2)
  const d = trozo(AC, "decidirRepNeg");
  if (!d.includes('if (accion === "ocultar" && !s.puede("neg", "retirar")) return')) falla(G, AC, 0, "ocultar desde un reporte no pide el permiso de retirar negocios");
  orden(AC, d, ["[LLAVE_REP(d.k, d.i)]", "await abrir(c, s, id)", "await cosaReportada(c, q.subject_kind, q.subject_id, q.business_id, accion !== \"ocultar\")", "!s.cities.includes(x.ciudad)", "await cambiarEstado(", "update content_reports set status = $3", "await cerrar(c, q, s, accion, m)"],
    "decidir no va en orden: el candado de la cosa, el caso, el negocio bloqueado con su ciudad, ocultar, cerrar los reportes y cerrar el caso");
  if (!d.includes("where target_kind = $1 and target_id = $2 and status = 'open' returning reporter_user_id") || !d.includes("select distinct cuenta_que_queda(y.reporter_user_id)")) falla(G, AC, 0, "decidir no cierra todos los reportes o avisa dos veces a la misma persona");
  // (3)
  const ar = u(sinComent(AR));
  if (/first_name|last_name|\bphone\b|join users/.test(ar) || (ar.match(/reporter_user_id/g) ?? []).length !== 1 || !ar.includes("count(distinct cuenta_que_queda(cr.reporter_user_id))")) falla(G, AR, 0, "el caso enseña quién reportó");
  if (!d.includes('"biz_rep_oculto", { nombre: r.nombre, motivo: mm }')) falla(G, AC, 0, "al dueño le llega algo más que el nombre y el motivo de quien decide");
  if (!u(sinComent(CL)).includes('q.status === "open" && q.business_id && !suyoN && !suyoP ? await datosRepNeg(') || !u(sinComent(CL)).includes("es_su_negocio($5::uuid, array[q.business_id])) as nrs") || !sinComent(CL).includes("sub: x.nrs ?")) falla(G, CL, 0, "quien es del negocio reportado lee los motivos o las notas de quien lo reportó");
  if (!d.includes("r.reporter_user_id = any ((select sus_cuentas(cuenta_que_queda($3::uuid)))")) falla(G, AC, 0, "quien reportó puede decidir su propio reporte");
  // (4)
  if ((d.match(/cambiarEstado\(/g) ?? []).length !== 1 || (d.match(/propiedadOcultar\(/g) ?? []).length !== 1 || !d.includes("if (!h.ok) return h.mensaje;") || /update (businesses|items)\b/.test(d)) falla(G, AC, 0, "la ficha 360 y los reportes ocultan por caminos distintos");
  // (5)
  const migs = readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort(), con = (re) => migs.filter((x) => re.test(readFileSync(`${DM}/${x}`, "utf8")));
  const ult = con(/create or replace function caso_partes\(/).at(-1);
  if (!ult || !u(readFileSync(`${DM}/${ult}`, "utf8").replace(/--.*$/gm, "")).includes("when 'property' then negocios := negocios || (select i.business_id from items i where i.id = entero_o_nulo(q.subject_id));")) falla(G, `${DM}/${ult}`, 0, "caso_partes no dice de quién es una propiedad reportada");
  const sabe = con(/content_reports_reason_check/).map((x) => readFileSync(`${DM}/${x}`, "utf8").replace(/--.*$/gm, "").split("\n").filter((l) => l.includes("content_reports_reason_check")).join("\n")).join("\n");
  const motivos = [...sinComent(CO).matchAll(/\b([a-z]+): \{ es: "/g)].map((x) => x[1]);
  if (motivos.length < 11) falla(G, CO, 0, `esperaba 11 motivos; vi ${motivos.length}: ¿se leyó bien?`);
  for (const k of new Set(motivos)) if (!sabe.includes(`'${k}'`)) falla(G, CO, 0, `el motivo «${k}» no lo acepta la base (content_reports_reason_check)`);
}
