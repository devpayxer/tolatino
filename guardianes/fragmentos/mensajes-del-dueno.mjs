/* 2 ene (OC) · Los mensajes de un negocio que cambió de dueño: quien llega lee desde el cambio y lo último que nadie contestó; lo demás se queda con quien la atendió. El corte va en la lectura
   (MSJ_DE_ANTES, lib/de-quien-sql.ts; hilo_contestado_antes, 1520), nunca en la pantalla, y ninguna acción del negocio toma un número de conversación sin HILO_DE_ANTES. Un archivo nuevo que lea
   mensajes se anota aquí con su motivo. Al revés: pruebas/alreves/alrevesMensajesDelDueno.cjs. Prueba: pruebas/e2e/mensajes-de-su-dueno.cjs. */
const G = "mensajesDelDueno";
export const NOMBRE = G;
const W = "apps/web", L = `${W}/lib`, S = `${L}/de-quien-sql.ts`, Q = `${L}/de-quien.ts`, M = `${L}/mensajes.ts`, TR = `${L}/traduccion.ts`, CI = `${L}/compa/interruptores.ts`, CC = `${L}/compa/conversacion.ts`, CA = `${L}/compa/respuesta-auto.ts`, FO = `${W}/app/api/mensajes/foto/[id]/route.ts`, MG = "packages/db/migrations";
// Quién lee chat_messages. Con la regla: los del negocio. Sin ella: el equipo de To'Latino con su caso, la persona con lo suyo, lo que solo cuenta y lo que borra por plazo.
const CON = [S, Q, M, TR, CC, CA, FO];
const SIN = ["admin-colas", "borrar-resumen", "compa/canales", "datos/exportar", "datos/purgar", "disputas", "mensajes-vivo", "reporte-resultado", "salud-mensajes"].map((x) => `${L}/${x}.ts`).concat(`${W}/app/admin/acciones-colas.ts`);
export function mensajesDelDueno({ existsSync, falla, sinComent, readdirSync, ultimaFn }) {
  const no = (f, m) => falla(G, f, 0, m), veces = (t, x) => t.split(x).length - 1;
  for (const f of [...CON, CI]) if (!existsSync(f)) return no(f, "ya no está: el guardián se quedó sin qué mirar");
  const fn = ultimaFn("hilo_contestado_antes").replace(/--.*$/gm, "").replace(/\s+/g, " ");
  if (!fn.includes("m.thread_id = p_hilo and (m.sender in ('business', 'system') or m.sender = 'auto' and m.compa and not exists (select 1 from compa_handoffs h where h.chat_message_id = m.id)) and antes_del_dueno(t.business_id, m.created_at) order by m.id desc limit 1), 0)")) no(MG, "hilo_contestado_antes: el último mensaje que contestó quien lo tenía antes (también El Compa, si no dijo que se lo pasaba al negocio)");
  if (!sinComent(S).includes("`((select negocio_tuvo_otro_dueno(${neg})) and ${m}.id <= (select hilo_contestado_antes(${hilo})) and antes_del_dueno(${neg}, ${m}.created_at))`")) no(S, "MSJ_DE_ANTES: lo de antes que ya se contestó; lo que nadie contestó lo ve quien llega");
  const q = sinComent(Q); if (!q.includes('`select ${HILO_DE_ANTES("t")} or ${MSJ_DE_ANTES("m", "$1", "t.id")} as si from chat_messages m join chat_threads t on t.id = m.thread_id where t.business_id = $1 and m.id = $2::bigint`') || !q.includes("?.si !== false")) no(Q, "mensajeDeAntes: por su conversación o por el mensaje; sin saberlo, no se enseña");
  if (!sinComent(FO).includes('ok = !!(await accesoPanel(m.biz, "msg")) && !(await mensajeDeAntes(m.biz, m.msg));')) no(FO, "la foto de un mensaje de antes no se le entrega al negocio");
  const m = sinComent(M);
  if (veces(m, 'qAcceso<FilaMsj>({ negocio }, MSJS.replace("__filtro__", `and not ${MSJ_DE_ANTES("m", "$2", "$1")}`), [t.id, negocio])') !== 1 || veces(m, 'qAcceso<FilaMsj>({ negocio }, MSJS.replace("__filtro__", `and m.id > $2 and not ${MSJ_DE_ANTES("m", "$3", "$1")}`), [t.id, Number(desde) || 0, negocio])') !== 1 || veces(m, "qAcceso<FilaMsj>({ negocio }") !== 2) no(M, "la conversación y lo nuevo, del lado del negocio, no traen lo de antes");
  if (!m.includes("when ua.si is true then '${DEL_ANTERIOR}' else t.last_text end as last") || !m.includes("m.hidden_at is null and not ${MSJ_DE_ANTES(\"m\", \"$1\", \"t.id\")} order by m.id desc limit 1) end as pregunta") || !m.includes("left join lateral (select ${MSJ_DE_ANTES(\"mu\", \"$1\", \"t.id\")} as si from chat_messages mu where mu.thread_id = t.id order by mu.id desc limit 1) ua on true") || veces(m, "${YA_ERA_DE_OTRO(\"t.operation_id\"") !== 2) no(M, "la lista no dice lo último de antes, ni de qué pedido terminado era");
  // Toda acción que toma una conversación por su número y su negocio.
  for (const x of m.matchAll(/from chat_threads where id = \$1 and business_id = \$2/g)) no(M, `una conversación se toma por su número sin la regla («${x[0]}»): va con alias t y HILO_DE_ANTES`);
  const T = [...m.matchAll(/where t\.id = \$1 and t\.business_id = \$2(.{0,60})/g)]; if (T.length !== 7 || T.some((x) => !x[1].startsWith(' and not ${HILO_DE_ANTES("t", "$2")}'))) no(M, "toda acción que recibe un número de conversación mira de quién es (7 sitios)");
  if (!sinComent(CC).includes("left join chat_threads t on t.id = $2 and t.business_id = b.id and not ${HILO_DE_ANTES(\"t\")} left join")) no(CC, "el borrador de El Compa: solo de una conversación que quien pregunta puede abrir");
  if (!sinComent(CC).includes('m.text is not null and not ${DE_ANTES("m.at")} and')) no(CC, "lo que contestó El Compa por WhatsApp o SMS antes del cambio no le sale a quien llega");
  if (!sinComent(CI).includes("DESDE_COMPA_SQL = (m: string, neg: string) => `not ${MSJ_DE_ANTES(m, neg, \"$1\")} and ")) no(CI, "El Compa lee lo mismo que quien tiene el negocio hoy");
  const ca = sinComent(CA); if (!ca.includes('q.hidden_at is null and not ${MSJ_DE_ANTES("q", "$1", "t.id")} order') || !ca.includes('m.compa and m.hidden_at is null and not ${MSJ_DE_ANTES("m", "$1", "t.id")} and')) no(CA, "lo que contestó El Compa antes del cambio no le sale a quien llega");
  if (!sinComent(TR).includes('and (t.user_id = $1::uuid or not ${HILO_DE_ANTES("t", "t.business_id")} and not ${MSJ_DE_ANTES("m", "t.business_id", "t.id")})')) no(TR, "«Ver traducción»: el negocio, solo lo que puede leer; la persona, lo suyo");
  const anda = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === ".next" ? [] : e.isDirectory() ? anda(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of [...anda(L), ...anda(`${W}/app`)]) if (!CON.includes(f) && !SIN.includes(f) && /\bchat_messages\b/.test(sinComent(f))) no(f, "lee mensajes y no está anotado: con MSJ_DE_ANTES si es del negocio, o en SIN con su motivo");
}
