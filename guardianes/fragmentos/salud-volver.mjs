// 24 dic (Doctores · DO-3) · Guardián saludVolver: cuándo volver a un consultorio es un dato de salud de la persona.
//   (1) lo lee y lo quita solo la persona de la cita; lo pone solo su consultorio, en una cita que terminó y a la que sí llegó;  (2) un solo aviso por cita, neutro, y ninguno si ya tiene
//   otra cita ahí, si ya volvió, después de quitarlo o de borrar la cuenta;  (3) la auditoría, que no se borra, no dice cuándo;  (4) la fecha se borra 30 días después de cumplirse;  (5) solo lo toca lib/salud-proxima.ts.
// Al revés: pruebas/alreves/alrevesSaludVolver.cjs. Lo que pasa de verdad: pruebas/e2e/doc-volver.cjs.
const G = "saludVolver";
export const NOMBRE = G;
const L = "apps/web/lib/salud-proxima.ts", AC = "apps/web/app/panel/acciones-citas.ts", FL = "apps/web/lib/barrido.ts", MAPA = "packages/db/mapa-de-datos.json", M = "packages/db/migrations/1082_doctores_proxima_cita.sql", CP = "apps/web/lib/citas-panel.ts";
const fn = (t, n) => { const i = t.indexOf(`export async function ${n}(`), j = t.indexOf("\nexport ", i + 1); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
export function saludVolver({ readFileSync, existsSync, codigo, falla, sinComent }) {
  for (const f of [L, AC, FL, M, CP, MAPA]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de cuándo volver (Doctores)");
  const t = sinComent(L), po = fn(t, "proximaPoner"), qu = fn(t, "proximaQuitar"), de = fn(t, "proximaDe"), ba = fn(t, "barrerProximas");
  // (1)
  if (!/o\.details->>'rubro' = 'salud' and o\.status = 'done' and coalesce\(o\.status_detail, ''\) <> 'noshow'`/.test(t) || !/PUEDE_MARCAR = `\$\{TERMINADA\} and o\.done_at > now\(\) - interval '30 days'`/.test(t)) falla(G, L, 0, "solo se marca en una cita que terminó y a la que la persona sí llegó, hasta 30 días después");
  if (!/ponerAcceso\(c, \{ negocio \}\)/.test(po) || !/where o\.business_id = \$1 and o\.number = \$2 and \$\{PUEDE_MARCAR\} for update of o/.test(po)) falla(G, L, 0, "lo pone solo el consultorio de esa cita");
  if (!/where op_private\.follow_sent_at is null`/.test(po)) falla(G, L, 0, "avisada o quitada por la persona, el consultorio ya no lo vuelve a poner");
  if (!/\{ usuario: userId \}/.test(qu) || !/o\.user_id = \$1 and o\.number = \$2/.test(qu) || !/\{ usuario: userId \}/.test(de) || !/o\.user_id = \$1 and o\.number = \$2/.test(de)) falla(G, L, 0, "lo lee y lo quita solo la persona de esa cita");
  // (2)
  if (!/set follow_sent_at = now\(\)/.test(ba) || !/p2\.follow_sent_at is null/.test(ba) || !/for update of p2 skip locked\)\s*and p\.follow_sent_at is null/.test(ba)) falla(G, L, 0, "un solo aviso por cita, aunque corran dos barridos");
  if (!/not exists \(select 1 from operations x where x\.user_id = o\.user_id and x\.business_id = o\.business_id and x\.kind = 'appointment'\s+and \(x\.status in \('pending', 'change_proposed', 'confirmed'\) or \(x\.status = 'done' and coalesce\(x\.status_detail, ''\) <> 'noshow' and x\.id <> o\.id and x\.scheduled_at > o\.scheduled_at\)\)\)/.test(ba)) falla(G, L, 0, "a quien ya tiene otra cita ahí, o ya volvió, no se le avisa");
  if (!/u\.status not in \('deleted_pending', 'deleted', 'merged'\)/.test(ba) || !/"op_private": \{[^\n]*"follow_on": "null"/.test(readFileSync(MAPA, "utf8"))) falla(G, L, 0, "borrar la cuenta borra la fecha, y a una cuenta borrada no se le avisa");
  if (!/=== false\)\s*await qAcceso\([^`]*`update op_private set follow_sent_at = null where operation_id = \$1::bigint and follow_on is not null`/.test(ba)) falla(G, L, 0, "un aviso que no quedó vuelve a intentarse");
  if (!/avisar\(x\.uid, "sal_cita_volver", \{\}, /.test(ba)) falla(G, L, 0, "el aviso de volver es neutro: no lleva la fecha, el consultorio ni el servicio");
  if (!/set follow_on = null, follow_sent_at = coalesce\(p\.follow_sent_at, now\(\)\)/.test(qu)) falla(G, L, 0, "quitarlo borra la fecha y apaga el aviso");
  const av = /'sal_cita_volver'[\s\S]*?;/.exec(readFileSync(M, "utf8"))?.[0] ?? "";
  if (!av || /\{\w+\}|consultorio|doctor|clinic|m[eé]dic/i.test(av.replace(/\{"es"/g, ""))) falla(G, M, 0, "el aviso de volver no dice que es de un consultorio");
  // (3)
  if (!/auditar\(c, a, "cita\.volver", \{ cita: numero \}\)/.test(sinComent(AC)) || !/a\.negocio\.category_id !== "NEG-SALUD"\) return SIN_ACCESO;/.test(sinComent(AC))) falla(G, AC, 0, "la auditoría, que no se borra, no dice cuándo volver");
  // (4)
  if (!/set follow_on = null, follow_sent_at = coalesce\(follow_sent_at, now\(\)\) where follow_on < \$\{HOY\} - 30`/.test(ba) || !/barrerProximas\(\)/.test(sinComent(FL))) falla(G, L, 0, "la fecha se borra 30 días después de cumplirse, y el barrido la llama");
  // (5)
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== L && f !== CP && /follow_on|follow_sent_at/.test(readFileSync(f, "utf8"))) falla(G, f, 0, "cuándo volver solo se toca en lib/salud-proxima.ts (y el panel lo lee en citas-panel.ts)");
}
