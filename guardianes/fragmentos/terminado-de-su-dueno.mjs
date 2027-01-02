/* 2 ene · Lo que ya terminó es de quien tenía el negocio cuando terminó (operacion_cerrada_por_otro y antes_del_dueno, 1519): las listas, los detalles, las fotos, los mensajes y el archivo del panel miran la regla
   antes de enseñar el nombre o los datos de un cliente. Lo que sigue vivo es de quien lo tiene hoy. Al revés: pruebas/alreves/alrevesTerminadoDeSuDueno.cjs. Prueba: pruebas/e2e/panel-de-su-dueno.cjs. */
const G = "terminadoDeSuDueno";
export const NOMBRE = G;
const W = "apps/web", S = `${W}/lib/de-quien-sql.ts`, Q = `${W}/lib/de-quien.ts`, CB = `${W}/lib/cobros.ts`, GA = `${W}/lib/garantia-reclamo.ts`, CP = `${W}/lib/citas-panel.ts`, MG = "packages/db/migrations";
// Cuántas veces mira la regla cada archivo: una lectura que la pierde, o una nueva que la usa, se anota aquí.
const LIB = { "alergia-pedido": 1, apartados: 2, "cobro-tardio": 1, "boletos-despues": 1, boletos: 1, "catering-panel": 1, "citas-panel": 2, "cocina-estaciones": 1, "garantia-reclamo": 1, "datos/exportar": 3, "encargos-panel": 1, "envios-buscar": 1, espera: 1, "evento-privado": 1, "evt-publico": 1, "fiestas-reservas": 1, "fogon-panel-lee": 1, "fotos-privadas": 2, inscripciones: 1, jobs: 5, mayoreo: 2, "medida-panel": 2, mensajes: 9, mercado: 2, "mesa-qr-panel": 1, "noche-reservas": 2, pedidos: 5, puestos: 1, rentas: 2, "reparto-envios": 1, reservas: 3, "semana-panel": 1, viajes: 1, "visitas-inm": 2 };
const SITIOS = { ...Object.fromEntries(Object.entries(LIB).map(([f, n]) => [`${W}/lib/${f}.ts`, n])), [`${W}/app/api/entrega/foto/[id]/route.ts`]: 1, [`${W}/app/api/mensajes/foto/[id]/route.ts`]: 1 };
const USA = /\$\{(?:YA_ERA_DE_OTRO|DE_ANTES|HILO_DE_ANTES|SOL_DE_ANTES)\(|await (?:yaEraDeOtro|hiloDeAntes)\(/g;
export function terminadoDeSuDueno({ existsSync, falla, sinComent, ultimaFn }) {
  const no = (f, m) => falla(G, f, 0, m);
  for (const f of [S, Q, CB, GA, ...Object.keys(SITIOS)]) if (!existsSync(f)) return no(f, "ya no está: el guardián se quedó sin qué mirar");
  const s = sinComent(S), q = sinComent(Q);
  if (!s.includes("`((select negocio_tuvo_otro_dueno(${neg})) and operacion_cerrada_por_otro(${op}) is not false)`")) no(S, "YA_ERA_DE_OTRO: la regla de la base; lo que no se sabe no se enseña");
  if (!s.includes("`((select negocio_tuvo_otro_dueno(${neg})) and antes_del_dueno(${neg}, ${at}))`")) no(S, "DE_ANTES: la regla de la base, por el momento en que terminó");
  if (!s.includes("and ${t}.biz_unread = 0 and not ${SIN_CONTESTAR(t)} and not exists (select 1 from operations oh where oh.kind is not null and oh.user_id = ${t}.user_id and oh.business_id = ${t}.business_id and operacion_cerrada_por_otro(oh.id) is false))`")) no(S, "HILO_DE_ANTES: la conversación sin leer, o de alguien con algo de quien está hoy, se queda");
  if (!s.includes("`(${t}.last_at > now() - interval '30 days' and (${t}.last_from = 'user' or ${t}.last_from = 'auto' and not coalesce(")) no(S, "a quien nadie le contestó se le ve 30 días");
  if (!q.includes("`select ${YA_ERA_DE_OTRO()} as si from operations o where o.business_id = $1 and o.number = $2`") || !q.includes("rows.some((x) => x.si)") || !q.includes("`select ${HILO_DE_ANTES(\"t\")} as si from chat_threads t where t.business_id = $1 and t.id = $2::bigint`")) no(Q, "el detalle y la foto preguntan lo mismo que las listas");
  const ult = (fn) => ultimaFn(fn).replace(/--.*$/gm, "").replace(/\s+/g, " "), fo = ult("operacion_cerrada_por_otro"), fa = ult("antes_del_dueno");
  if (!fa.includes("p_at is not null and negocio_tuvo_otro_dueno(p_negocio) and coalesce(negocio_dueno_al(p_negocio, p_at) <> negocio_dueno_al(p_negocio, now()), true)")) no(MG, "antes_del_dueno: quién tenía el negocio en ese momento; lo que no se sabe es de otro");
  if (!fo.includes("o.status in ('done', 'cancelled', 'declined', 'expired') and coalesce(o.status_detail, '') <> 'por_aclarar' and not (o.kind = 'appointment' and coalesce(o.details->>'rubro', '') = 'salud') and antes_del_dueno(o.business_id, coalesce(o.done_at, o.cancelled_at, case when o.status_detail = 'sinmarcar' then o.scheduled_at end, o.answered_at, o.respond_by, o.sent_at))")) no(MG, "operacion_cerrada_por_otro: solo lo terminado, por la hora en que terminó");
  if (!fo.includes("when o.kind = 'tickets' then antes_del_dueno(o.business_id, (select max(d.ends_at)")) no(MG, "operacion_cerrada_por_otro: un boleto termina con su fecha");
  for (const [f, n] of Object.entries(SITIOS)) if ((sinComent(f).match(USA) ?? []).length !== n) no(f, `tiene que mirar de quién es lo terminado en ${n} ${n === 1 ? "sitio" : "sitios"} (lib/de-quien-sql)`);
  // La única excepción: un trabajo con garantía vigente, con siete datos y ninguno de la persona.
  const ga = sinComent(GA), d0 = ga.indexOf("export async function garantiaDeAntes"), de = ga.slice(d0, ga.indexOf("\n}", d0)), se = de.slice(de.indexOf("`select"), de.indexOf(" from operations o join cities ci")).match(/ as ("?\w+"?)/g)?.join();
  if (d0 < 0 || se !== ' as numero, as svc, as hecho, as hasta, as meses, as cubre, as "noCubre"' || /customer_|user_id|users u|first_name|address|phone|media/.test(de)) no(GA, "garantiaDeAntes: qué se hizo, cuándo y hasta cuándo cubre; nada de quién lo pidió");
  if (!de.includes("o.business_id = $1 and o.number = $2 and ${YA_ERA_DE_OTRO()} and ${CON_GARANTIA_VIVA}")) no(GA, "garantiaDeAntes: solo lo de antes, de este negocio y con la garantía viva");
  if (!/CON_GARANTIA_VIVA = `\(o\.kind = 'appointment' and o\.status = 'done'[^`]*operation_warranties w join cities ci on ci\.id = o\.city_id where w\.operation_id = o\.id and w\.months > 0 and \$\{VIVA\("w\.months"\)\}\)\)`/.test(ga)) no(GA, "CON_GARANTIA_VIVA: la copia de ese trabajo, hasta su último día en su ciudad");
  const cp = sinComent(CP);
  if (!cp.includes('({ ...x, who: "Cliente", con: null, dep: 0, silla: null, late: null, porAsignar: false, falta: false })') || !cp.includes("paraEquipo(antes ? deAntes(x) : x)") || !cp.includes('and (not z.antes or ${soloLectura() ? "false" : CON_GARANTIA_VIVA})') || !cp.includes("or not z.antes and (u.first_name ilike")) no(CP, "la fila de un trabajo de antes no dice de quién es, ni se busca por su nombre");
  if (!sinComent(CB).includes('(not (select negocio_tuvo_otro_dueno($1)) or cobro_de_otro_dueno(p.id) is false or m.user_id::text = $2::text and ${PAGO_DE_SILLA("p.operation_id")})')) no(CB, "un cobro es de quien lo recibió");
}
