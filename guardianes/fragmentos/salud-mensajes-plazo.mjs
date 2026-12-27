// 24 dic (Doctores · DO-3, decisión 8 del fundador) · Guardián saludMensajesPlazo: los mensajes con un consultorio se borran 12 meses después del último, y solo ellos.
//   (1) solo de un negocio de Salud, a los 12 meses del último mensaje, con un aviso de hace 30 días o más y posterior a ese mensaje;
//   (2) no se borra ni se avisa con algo abierto (cita o pedido, ayuda, disputa) ni con un reporte abierto;
//   (3) primero el aviso y después la marca: sin aviso no se borra; el aviso no dice con quién;
//   (4) se va todo: las fotos del almacén antes que sus filas, las traducciones, el texto y lo que copiaron los avisos y El Compa;
//   (5) corre en el barrido, y las dos pantallas dicen el día.
// Al revés: pruebas/alreves/alrevesSaludMensajesPlazo.cjs. Prueba: pruebas/e2e/doc-mensajes-plazo.cjs.
const G = "saludMensajesPlazo";
export const NOMBRE = G;
const L = "apps/web/lib/salud-mensajes.ts", M = "packages/db/migrations/1085_doctores_mensajes_plazo.sql", BA = "apps/web/lib/barrido.ts", MS = "apps/web/lib/mensajes.ts",
  CH = "apps/web/app/(app)/cuenta/mensajes/[negocio]/Chat.tsx", PA = "apps/web/app/panel/MensajesPanel.tsx";
const u = (t) => t.replace(/\s+/g, " ");
const parte = (t, a, b) => { const i = t.indexOf(a), j = b ? t.indexOf(b, i) : t.length; return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };

export function saludMensajesPlazo({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [L, M, BA, MS, CH, PA]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del plazo de los mensajes con un consultorio");
  const t = u(sinComent(L)), av = parte(t, "async function avisarLasQueVencen", "async function borrarUna"), bo = parte(t, "async function borrarUna", "export async function barrerMensajesSalud");
  if (!t.includes("b.id = t.business_id and b.category_id = 'NEG-SALUD')`") || !av.includes("where b.category_id = 'NEG-SALUD' and u.status <> 'deleted_pending' and ${NADA_ABIERTO}") || !bo.includes("and ${SALUD} and ${NADA_ABIERTO}")) falla(G, L, 0, "solo se borran los de un negocio de Salud, y sin nada abierto entre los dos");
  if (!t.includes("case when t.purge_notice_at > t.last_at then greatest(t.last_at + interval '365 days', t.purge_notice_at + interval '30 days') end`") || !bo.includes("t.last_at < now() - interval '12 months' and ${SE_BORRA} <= now()"))
    falla(G, L, 0, "se borra a los 12 meses del último mensaje y con el aviso de hace 30 días");
  for (const x of ["r.target_kind = 'chat' and r.target_id = t.id::text and r.status = 'open'", "o.status in ('pending', 'change_proposed', 'confirmed')", "h.operation_id = o.id and h.status <> 'resolved'", "d.operation_id = o.id and d.status in ('needs_response', 'under_review')"])
    if (!t.includes(x)) falla(G, L, 0, `con algo abierto no se borra: falta «${x.slice(0, 60)}»`);
  if (!/unaVez: `msg_borrar:\$\{x\.id\}:\$\{x\.ultimo\}` \}\)\) === false\) continue; await qAcceso\(SISTEMA, `update chat_threads set purge_notice_at = now\(\) where id = \$1::bigint and last_at = \$2::timestamptz`/.test(av)) falla(G, L, 0, "primero el aviso y después la marca: sin aviso no se borra");
  if (!/if \(!\(await c\.query\(`select 1 from chat_threads t where t\.id = \$1::bigint and \$\{VENCIDA\}`, \[t\.id\]\)\)\.rowCount\) throw new Error\([^)]*\); if \(F\.length\)/.test(bo) || !/fallidas\.push\(id\)/.test(t)) falla(G, L, 0, "se mira otra vez con el candado puesto, y la que falla no tapa a las demás");
  if (!av.includes('avisar(x.uid, "sal_msg_borrar", {}, { href: "/cuenta/mensajes",') || /consultorio|doctor|m[eé]dic|salud|health|clinic/i.test(/'sal_msg_borrar'[\s\S]*?;/.exec(readFileSync(M, "utf8"))?.[0] ?? "salud")) falla(G, M, 0, "el aviso no dice con quién es la conversación");
  const pasos = ["for update of t skip locked", "await borrarConVariantes(", "update media set status = 'removed'", "delete from ugc_translations where target_kind = 'chat_message'", "update chat_messages set body = ''", "update notifications n set title", "select compa_purgar_conversaciones(", "update chat_threads set last_text = null, context = null"].map((x) => bo.indexOf(x));
  if (pasos.some((x, i) => x < 0 || (i > 0 && x < pasos[i - 1]))) falla(G, L, 0, "se va todo, y la foto sale del almacén antes que su fila: fotos, traducciones, texto y lo que copiaron los avisos");
  if (!/\["saludMensajes", async \(\) => \(await import\("\.\/salud-mensajes"\)\)\.barrerMensajesSalud\(\)\]/.test(sinComent(BA))) falla(G, BA, 0, "el plazo corre en el barrido");
  if (!sinComent(MS).includes("m.hidden_reason is distinct from '${BORRADO_POR_PLAZO}'") || !/if \(c\.salud\) B\.push\([\s\S]{0,300}?12 meses después del último/.test(sinComent(CH)) || !/if \(x\.borra\) out\.push\(/.test(sinComent(PA))) falla(G, CH, 0, "las dos pantallas dicen cuánto se guarda y el día");
}
