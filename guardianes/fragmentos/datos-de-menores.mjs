// 24 dic (Niños y Deporte · Ni-1; docs/diseno/plan/ninos-1-datos.md) · Guardián datosDeMenores.
//   Los datos de un menor viven en un solo sitio (op_private, cifrados) y con una sola puerta (lib/ninos-privado.ts):
//   (1) la cita para un niño los guarda ahí, la confirma su tutor y se comprueba antes de retener; a la operación no va ninguno;   (2) leerNino anota quién mira ANTES de devolver
//   nada, y nadie la llama sin decir quién es;   (3) lo de antes se pasa a su sitio y lo cumplido se borra;   (4) la inscripción sin fin se pregunta y se cierra con el candado del
//   negocio;   (5) la copia que arma el equipo no los trae;   (6) Super Admin dice quién los vio, sin decir nada del niño.
// Al revés: pruebas/alreves/alrevesDatosDeMenores.cjs. Prueba: pruebas/e2e/ninos-datos.cjs.
import { statSync } from "node:fs";
const G = "datosDeMenores";
export const NOMBRE = G;
const W = "apps/web/", L = `${W}lib/`, NP = `${L}ninos-privado.ts`, CI = `${L}citas.ts`, CP = `${L}citas-panel.ts`, SG = `${L}ninos-sigue.ts`, EX = `${L}datos/exportar.ts`, BA = `${L}barrido.ts`, RE = `${L}resenas.ts`, BK = `${W}app/(app)/n/[id]/cita/Booking.tsx`, VM = `${W}app/admin/sistema/VistasMenores.tsx`, SI = `${W}app/admin/sistema/page.tsx`;
const u = (t) => t.replace(/\s+/g, " ");

export function datosDeMenores({ readFileSync, existsSync, readdirSync, falla, sinComent }) {
  for (const f of [NP, CI, CP, SG, EX, BA, RE, BK, VM, SI]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de los datos de un menor");
  const T = Object.fromEntries([NP, CI, CP, SG, EX, BA, RE, BK, VM, SI].map((f) => [f, u(sinComent(f))]));
  const pide = (f, trozo, msg, veces = 1) => { if (T[f].split(trozo).length - 1 < veces) falla(G, f, 0, msg); };
  const antes = (f, a, b, msg, desde = "") => { const t = T[f].slice(Math.max(0, T[f].indexOf(desde))), i = t.indexOf(a), j = t.indexOf(b); if (i < 0 || j < 0 || i > j) falla(G, f, 0, msg); };
  // (1) La cita
  pide(CI, "if (f.tutor !== true || f.tutorV !== TUTOR.v) return no(", "la cita para un niño entra sin que su tutor lo confirme");
  antes(CI, "limpiarNinoCita({ nombre, rango: f.edad, nota })", "pasarela.retener(", "los datos del niño se comprueban después de retener", "export async function enviarCita(");
  pide(CI, "...(nino ? { guardian_v: tutorV, guardian_at: new Date().toISOString() } : { nombre:", "el nombre o la edad del niño van a la operación en claro");
  pide(CI, 'P.buf, nino ? "" : nota,', "la nota sobre el niño va a la operación en claro");
  pide(CI, 'if (nino) { await ponerAcceso(c, { usuario: userId }); await (await import("./ninos-privado")).guardarNinoCita(c, op, { ...nino, resp: R.v }); }', "los datos del niño no se guardan en su sitio cifrado al crear la cita");
  pide(CI, "nino ? null : R.v ? JSON.stringify(R.v) : null]", "lo que se contesta sobre el niño va a la operación en claro");
  pide(NP, "values ($1::bigint, 'nino', $2)`, [operacion, cifrar(JSON.stringify(v))]", "los datos del niño se guardan sin cifrar");
  pide(BK, "18 años o más · tú recibes los avisos", "la hoja de la cita ya no dice que «otra persona» es de 18 o más: un menor entraría por ahí");
  pide(BK, "tutor, tutorV: TUTOR.v", "la hoja de la cita no manda lo que el tutor confirmó");
  // (2) Quién miró
  antes(NP, "await anotarVista(", "if (!t) return null;", "leerNino enseña los datos antes de anotar quién los mira", "export async function leerNino(");
  pide(NP, "insert into audit_entries", "ya no se anota quién ve los datos de un menor");
  const archivos = (d) => readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return n === "node_modules" || n.startsWith(".") ? [] : statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(n) ? [p] : []; });
  for (const f of [...archivos(`${W}lib`), ...archivos(`${W}app`)]) {
    const s = readFileSync(f, "utf8");
    if (f !== NP && /reason\s*=\s*'nino'/.test(s) && /note_enc/.test(s)) falla(G, f, 0, "lee los datos de un niño sin pasar por leerNino");
    if (f === NP || !s.includes("leerNino(")) continue;
    for (const m of u(sinComent(f)).matchAll(/leerNino\(([^{}]*)\{([^}]*)\}/g)) if (!/usuario/.test(m[2]) && !/actor/.test(m[2]) && !(/equipo/.test(m[2]) && /motivo/.test(m[2]))) falla(G, f, 0, "abre los datos de un niño sin decir quién mira");
  }
  pide(CP, "leerNino(r.id, { negocio, actor: actorId })", "el detalle de la cita no dice quién abre los datos del niño");
  pide(CP, 'nombre: d.para === "kid" ? nino?.nombre ?? null : d.nombre ?? null', "el detalle de la cita enseña el nombre de un niño sin anotar quién mira");
  pide(NP, "from operations o left join op_private p on p.operation_id = o.id and p.reason = 'nino' where o.id = $1::bigint", "el equipo abre un caso de un niño sin datos y no queda anotado");
  // (3) Lo de antes y el borrado
  pide(BA, "ninosP.cifrarCitasDeNinos()", "las citas de antes ya no pasan a su sitio cifrado");
  pide(NP, "update operations set customer_note = null, customer_answers = null, details = details - 'nombre' - 'edad' where kind = 'appointment' and id = any($1::bigint[])", "la cita de antes se queda con los datos en claro");
  pide(NP, "make_interval(days => ${CITA_SIN_CERRAR_DIAS})", "la cita que nadie cierra guarda los datos del niño para siempre");
  pide(NP, 'if (!["done", "cancelled", "expired", "declined"].includes(o.status)) return no(', "«borrar ya» borra los datos de algo en curso");
  pide(NP, "if (o.caso) return no(", "«borrar ya» no espera a que se cierre un caso de Cuidado");
  // (4) ¿Sigue viniendo?
  pide(BA, '(await import("./ninos-sigue")).barrerSigue()', "nadie pregunta si un niño sigue inscrito: sus datos se quedarían para siempre");
  antes(SG, "await lockN(c, negocio);", "(CERRAR, [id])", "el cierre no usa el candado del negocio", "const cerrar = (");
  pide(SG, "where id = $1::bigint and kind = 'enrollment' and ${VENCIO} returning", "el cierre no vuelve a mirar la inscripción antes de cerrarla");
  pide(SG, "const VIVA = `${SIGUEN} and coalesce(status_detail, '') <> 'cancel_req'`", "se pregunta también con la baja pedida");
  pide(SG, "await soltarCupo(c, o.det);", "al cerrarse no devuelve el cupo");
  pide(SG, "make_interval(months => coalesce((details->>'contract_m')::int, 0))", "se pregunta o se cierra con un contrato corriendo");
  // Una inscripción delicada avisa al negocio con su forma neutra (tplNeg, S-36): sin esa plantilla, el aviso no sale y nadie se entera.
  const M = "packages/db/migrations/", sq = readdirSync(M).filter((x) => x.endsWith(".sql")).map((x) => readFileSync(M + x, "utf8")).join("\n");
  for (const m of new Set([...sq.matchAll(/^\s*\('(biz_insc(?:_[a-z_]+)?)',/gm)].map((x) => x[1]))) { const n = m.replace(/^biz_insc/, "biz_inscn"); if (!new RegExp(`^\\s*\\('${n}',`, "m").test(sq)) falla(G, M, 0, `${m} no tiene su forma neutra (${n}): una inscripción delicada no avisa al negocio`); }
  // (5) Su copia
  pide(EX, "marcadas(todas.filter((q) => !q.privado))", "la copia que arma el equipo trae los datos privados");
  pide(EX, "siHay: true, privado: async () =>", "lo privado que escribió la persona no va marcado en su copia");
  // (6) La reseña y Super Admin
  pide(RE, "(kind = 'appointment' and details->>'para' = 'kid')", "la reseña de una cita puede llevar el nombre del niño");
  pide(SI, "<VistasMenores />", "Super Admin ya no enseña quién vio datos de un menor");
  if (/op_private|leerNino|details/.test(T[VM])) falla(G, VM, 0, "la lista de quién miró enseña algo del niño");
}
