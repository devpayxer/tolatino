// 23 dic (Hogar H-7) · Guardián casaSoloSuya: los equipos, los apuntes y los recordatorios de la casa son datos personales SIN RLS (como el vehículo): el aislamiento es el código.
//   (1) solo lib/mi-casa.ts y lib/recordatorios-casa.ts nombran esas tablas (y los caminos del mapa de datos); toda consulta suya lleva user_id;
//   (2) las acciones sacan a la persona de la sesión y desde la misma app; la página no enseña la casa de otra persona (404);
//   (3) quitar no borra: apaga los recordatorios en la misma transacción, y una casa con un plan vivo no se quita;
//   (4) la garantía del historial es la copia de la cita (operation_warranties), nunca la de hoy, y la cita se busca por la persona y la casa;
//   (5) el barrido lee el interruptor antes de reclamar, reclama en una sentencia y manda cada aviso una vez;
//   (6) el mapa de datos los exporta, los mueve al fusionar y los vacía al borrar la cuenta.
// Al revés: pruebas/alreves/alrevesMiCasa.cjs. Prueba: pruebas/e2e/mi-casa.cjs.
const G = "casaSoloSuya";
export const NOMBRE = G;
const MC = "apps/web/lib/mi-casa.ts", RC = "apps/web/lib/recordatorios-casa.ts", D = "apps/web/app/(app)/cuenta/casas/", AC = `${D}acciones.ts`, PG = `${D}[id]/page.tsx`, MAPA = "packages/db/mapa-de-datos.json", M0 = "packages/db/migrations/0840_mi_casa_equipos.sql";
const T3 = /\b(home_equipment|home_services|home_reminders)\b/;
const u = (t) => t.replace(/\s+/g, " ");
const fn = (t, n) => { const i = t.indexOf(`export async function ${n}(`); if (i < 0) return ""; const j = t.indexOf("\nexport ", i + 1); return t.slice(i, j < 0 ? undefined : j); };

export function casaSoloSuya({ readFileSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [MC, RC, AC, PG, MAPA, M0]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de Mi casa");
  const mc = sinComent(MC), rc = sinComent(RC), ac = sinComent(AC), pg = u(sinComent(PG));
  for (const f of codigo.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x) && x !== MC && x !== RC && !x.startsWith("apps/web/lib/datos/"))) if (T3.test(sinComent(f))) falla(G, f, 0, "los equipos, los apuntes y los recordatorios de la casa se leen y escriben solo en lib/mi-casa.ts y lib/recordatorios-casa.ts");
  // Cada tabla de la casa que aparece en una consulta va comparada con la persona: su propio user_id = algo (no basta con que otra tabla lo lleve). El reclamo del barrido lee de todos: lo mira (5).
  for (const [f, t] of [[MC, mc], [RC, rc]]) for (const m of t.matchAll(/`[^`]*`/g)) {
    const q = u(m[0]); if (q.startsWith("`update home_reminders x set notified_cycle")) continue;
// Con la persona = comparado con un valor que llega ($n), o con otra tabla de la misma consulta que ya lo está (una igualdad entre dos tablas sueltas no prueba nada).
    const con = new Set([...q.matchAll(/\b(\w+)\.user_id = \$\d/g)].map((x) => x[1]));
    for (let k = 0; k < 4; k++) for (const [, a, b] of q.matchAll(/\b(\w+)\.user_id = (\w+)\.user_id\b/g)) { if (con.has(a)) con.add(b); if (con.has(b)) con.add(a); }
    for (const x of q.matchAll(/\b(?:from|join|update) (home_equipment|home_services|home_reminders|user_homes)\b(?: (?!set\b|where\b|on\b|join\b|left\b|order\b)(\w+))?/g))
      if (!(x[2] ? con.has(x[2]) : /(?<![\w.])user_id = \$\d/.test(q))) falla(G, f, 0, `${x[1]} se lee o se cambia sin comparar su user_id con la persona: ${q.slice(0, 90)}`);
  }
  if (/delete from/.test(mc + rc)) falla(G, MC, 0, "quitar no borra: se marca removed_at");
  // Una consulta que cambia o lee UNA fila por su id lleva además la persona en la misma condición.
  for (const [f, t] of [[MC, mc], [RC, rc]]) for (const m of t.matchAll(/`[^`]*where (?:r\.|h\.|e\.)?id = \$1::uuid[^`]*`/g)) if (!/user_id = \$2/.test(m[0])) falla(G, f, 0, `se busca una fila por su id sin la persona: ${u(m[0]).slice(0, 90)}`);
  const acU = u(ac);
  if (!acU.includes("async function quien() { if (!(await mismoOrigen())) return null; return yo(); }")) falla(G, AC, 0, "quién es no sale de la sesión o no se mira que venga de la misma app");
  for (const m of ac.matchAll(/export async function (\w+)\(([^)]*)\)/g)) if (!fn(ac, m[1]).includes("await quien()")) falla(G, AC, 0, `${m[1]} no pregunta quién es`);
  if (/\buser(Id|_id)\b/.test(ac)) falla(G, AC, 0, "una acción recibe la persona de afuera");
  if (!pg.includes("const c = await miCasa(u.id, id); if (!c) notFound();")) falla(G, PG, 0, "la página no comprueba que la casa sea de la persona");
  const q = u(fn(mc, "quitarCasa"));
  if (!q.includes("return tx(async (c) => { await candado(c, userId);") || !q.includes("update home_reminders set status = 'apagado'") || !q.includes("from plan_subscriptions where home_id = $1::uuid and user_id = $2 and status in ('active', 'paused')")) falla(G, MC, 0, "quitar una casa no apaga sus recordatorios o no mira si tiene un plan vivo");
  if (!u(fn(mc, "quitarEquipo")).includes("update home_reminders set status = 'apagado'")) falla(G, MC, 0, "quitar un equipo deja vivo su recordatorio");
  if (/work_warranties|garantiaVigente/.test(mc) || !mc.includes("left join operation_warranties w on w.operation_id = o.id")) falla(G, MC, 0, "la garantía del historial no es la copia que guardó la cita");
  if (!mc.includes("where o.user_id = $1 and o.kind = 'appointment' and o.details->>'rubro' = 'hogar' and o.details#>>'{casa,id}' = $2")) falla(G, MC, 0, "el historial no se busca por la persona y su casa");
  if (/street|access_note/.test(fn(mc, "casas360"))) falla(G, MC, 0, "el 360 del equipo enseña la calle o cómo entrar a la casa");
  const op = sinComent("apps/web/lib/oficios-publico.ts");
  const LLAVE = "c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`casa:${userId}`]);";
  if (!op.includes(LLAVE) || !mc.includes(LLAVE)) falla(G, "apps/web/lib/oficios-publico.ts", 0, "el candado de la casa no usa la misma llave que lib/mi-casa.ts");
  for (const n of ["guardarCasa", "elegirCasa"]) if (!u(fn(op, n)).includes("return tx(async (c) => { await candado(c, userId);")) falla(G, "apps/web/lib/oficios-publico.ts", 0, `${n} no toma el candado de la casa: se cruza con quitarla o con otro guardado`);
  const b = u(fn(rc, "barrerRecordatoriosCasa")), i = b.indexOf('if ((await valor("casa_recordatorios")) !== 1) return 0;'), j = b.indexOf("update home_reminders x set notified_cycle = x.cycle");
  if (i < 0 || j < 0 || i > j || !b.includes("for update of r skip locked") || !b.includes("unaVez: `casa_rec:${x.id}:${x.ciclo}:")) falla(G, RC, 0, "el barrido no lee el interruptor antes de reclamar, no reclama en una sentencia o puede avisar dos veces");
  for (const n of ["yaLoHice", "aplazar"]) if (!fn(rc, n).includes("cycle = $3")) falla(G, RC, 0, `${n} no comprueba el ciclo que la persona vio`);
  if (!/=== false|!== false/.test(b) || !b.includes("set notified_cycle = null, notified_snooze = null where id = $1::uuid and user_id = $2 and cycle = $3")) falla(G, RC, 0, "un aviso que no quedó gasta la marca: esa persona no se entera nunca");
  const mapa = JSON.parse(readFileSync(MAPA, "utf8")), txt = JSON.stringify(mapa);
  for (const t of ["home_equipment", "home_services", "home_reminders"]) {
    const m = new RegExp(`"${t}":\\{"reglas":\\[(\\{.*?\\})\\]\\}`).exec(txt), r = m ? JSON.parse(m[1]) : null;
    if (!r || r.col !== "user_id" || r.accion !== "vaciar" || r.fusion !== "mover" || !r.exporta || !r.set?.removed_at) falla(G, MAPA, 0, `${t} no se exporta, no se mueve al fusionar o no se vacía al borrar la cuenta`);
  }
  const m0 = u(readFileSync(M0, "utf8"));
  if (!m0.includes("and removed_at is null for share;") || !m0.includes("before insert on plan_subscriptions for each row execute function plan_casa_viva();")) falla(G, M0, 0, "un plan puede nacer en una casa que se está quitando");
  if ((u(readFileSync(M0, "utf8")).match(/foreign key \(home_id, user_id\) references user_homes \(id, user_id\)/g) ?? []).length !== 2) falla(G, M0, 0, "la base deja colgar un equipo o un apunte de la casa de otra persona");
}
