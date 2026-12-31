// 24 dic (Doctores · DO-3, docs/diseno/plan/doctores-completa.md) · Guardián saludNoLlego: «No llegó» en un consultorio.
// Los fallos reales: quien no llegó leía «Cita terminada. Pagaste en la consulta» y se le pedían estrellas; y con «solo mis pacientes», faltar a una cita contaba como haber ido
// (la ficha, además, no dejaba pedir a quien sí era paciente).
//   (1) la historia sale de una sola lectura, de UN consultorio, sin lo discutido, con su plazo y solo si el consultorio lo encendió;  (2) la usan la ficha y el servidor, y el servidor
//   la lee dentro de su transacción;  (3) la pantalla dice que no llegó y no pide estrellas;  (4) la marca se borra: a los 6 meses como mucho,
//   y solo está en la cita: ni la línea de tiempo ni la auditoría, que no se borran, la dicen.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesSaludNoLlego.cjs. Lo que pasa de verdad: pruebas/e2e/doc-no-llego.cjs.
const G = "saludNoLlego";
export const NOMBRE = G;
const FA = "apps/web/lib/salud-faltas.ts", CI = "apps/web/lib/citas-salud.ts", PU = "apps/web/lib/salud-publico.ts", ES = "apps/web/app/(app)/cita/[num]/Estado.tsx", FL = "apps/web/lib/citas-flujo.ts", AC = "apps/web/app/panel/acciones-citas.ts", M = "packages/db/migrations/1080_doctores_no_llego.sql";

export function saludNoLlego({ readFileSync, existsSync, falla, sinComent, ultimaFn }) {
  for (const f of [FA, CI, PU, ES, FL, AC, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de «No llegó» en Doctores");
  const fa = sinComent(FA), ci = sinComent(CI), pu = sinComent(PU), es = sinComent(ES), fl = sinComent(FL), m = readFileSync(M, "utf8");
  if (!/where o\.user_id = \$1::uuid and o\.business_id = \$2 and o\.kind = 'appointment'/.test(fa)) falla(G, FA, 0, "las faltas se cuentan en un solo consultorio, nunca en toda la app");
  if (!/o\.done_at > now\(\) - make_interval\(months => \$\{cfgSql\("sp_nollego_meses"\)\}\)/.test(fa)) falla(G, FA, 0, "una falta vieja no cuenta");
  if (!/not exists \(select 1 from help_requests h where h\.operation_id = o\.id and h\.reason in \('noatendio', 'sifui'\)\)/.test(fa)) falla(G, FA, 0, "la falta que la persona discutió no cuenta");
  if (!/and coalesce\(\(select h\.call_after_noshow from health_settings h where h\.business_id = \$2\), false\) as llamar/.test(fa)) falla(G, FA, 0, "solo si el consultorio encendió «Que llame»");
  if (!/bool_or\(o\.status = 'done' and \(coalesce\(o\.status_detail, ''\) <> 'noshow' or \$\{ACEPTADO_SQL\}\)\)/.test(fa)) falla(G, FA, 0, "faltar a una cita no hace paciente a nadie");
  if (!/const hist = await historiaSalud\(c, userId, negocio\);\s*if \(hist\.debeLlamar\) \{ await c\.query\("rollback"\); return no\(/.test(ci) || !/if \(!H\.nuevos && !hist\.paciente\) \{ await c\.query\("rollback"\); return no\(/.test(ci)) falla(G, CI, 0, "el servidor mira la historia dentro de su transacción antes de guardar la cita");
  if (!/\(h\.nuevos \|\| !userId \|\| hist\.paciente\) && !hist\.debeLlamar/.test(pu)) falla(G, PU, 0, "la ficha ofrece pedir cita con la misma regla que el servidor");
  if (!/if \(c\.noshow\) H\.done = \["warning"[^\n]*No llegaste a tu cita/.test(es)) falla(G, ES, 0, "quien no llegó no lee «Cita terminada. Pagaste en la consulta»");
  if (!/\{done && !c\.noshow && \(\s*<div data-screen-label="Cita · calificar"/.test(es)) falla(G, ES, 0, "a quien no llegó no se le piden estrellas");
  if (!/verCalificar: !\(prof && prof\.disputa && !prof\.total\) && done && !c\.noshow,/.test(es)) falla(G, ES, 0, "a quien no llegó no se le piden estrellas tampoco en la pantalla nueva");
  const VN = "apps/web/app/(app)/cita/[num]/limpio/Vista.tsx";
  if (!sinComent(VN).includes('{p.verCalificar && <div data-screen-label="Cita · calificar"')) falla(G, VN, 0, "la pantalla nueva pide estrellas sin mirar verCalificar");
  if (!/await olvidarNoLlego\(\)\.catch\(/.test(fl)) falla(G, FL, 0, "el barrido de citas borra los «No llegó» que cumplieron su plazo");
  if (!/\('sp_nollego_meses', 1, 6, 6,/.test(m)) falla(G, M, 0, "un «No llegó» se guarda 6 meses como mucho: es lo que promete la ayuda");
  if (!/if \(a\.negocio\.category_id === "NEG-SALUD" && \(paso === "nollego" \|\| paso === "terminada"\)\) return auditar\(c, a, "cita\.cerrada", \{ cita: numero, estado: "Cerrada" \}\);/.test(sinComent(AC))) falla(G, AC, 0, "la auditoría, que no se borra, no dice quién no llegó a su cita de Doctores");
  if (!/if \(rubro === "salud"\) await ev\(c, o\.id, "done", "member", actorId, \{ es: "Cerrada", en: "Closed" \}\);\s*else await ev\(c, o\.id, "noshow"/.test(fl)) falla(G, FL, 0, "la línea de tiempo, que no se borra, no dice quién no llegó a su cita de Doctores");
  if (!/set status = 'expired', status_detail = 'sinmarcar', done_at = null, details = details - 'nl'\s+where id in \(select o\.id from operations o where o\.kind = 'appointment' and o\.details->>'rubro' = 'salud' and o\.status = 'done' and o\.status_detail = 'noshow'\s+and o\.done_at < now\(\) - make_interval\(months => \$\{cfgSql\("sp_nollego_meses"\)\}\)/.test(fl)) falla(G, FL, 0, "al cumplir su plazo la marca se quita con su espera (nl), solo en Doctores, y la cita no vuelve a parecer reciente");
  if (!/if \(o\.det\?\.rubro === "salud"\) await ev\(c, o\.id, "reopened", "member", actorId, \{ es: "Se abrió otra vez", en: "Reopened" \}\);\s*else await ev\(c, o\.id, "noshow_undone"/.test(fl)) falla(G, FL, 0, "deshacer un «No llegó» de Doctores no lo deja escrito en la línea de tiempo");
  if (!/if \(a\.negocio\.category_id === "NEG-SALUD" && paso === "deshacer"\) return auditar\(c, a, "cita\.abierta", \{ cita: numero, estado: "Abierta otra vez" \}\);/.test(sinComent(AC))) falla(G, AC, 0, "deshacer un «No llegó» de Doctores no lo deja escrito en la auditoría");
  const NL = "apps/web/lib/cita-no-llego.ts";
  if (!existsSync(NL) || !/'noshow_reply', 'system', \$2::jsonb from operations o where o\.id = \$1::bigint and o\.details->>'rubro' is distinct from 'salud'`/.test(sinComent(NL)) || /operation_events/.test(sinComent(NL).replace("insert into operation_events", ""))) falla(G, NL, 0, "«Sí fui» en Doctores no deja escrito en la línea de tiempo que hubo un «No llegó»");
  // S-121 · Con la marca se va su aviso, con su push; y lo que no se borra (el registro de SMS y la marca de «una vez») no dice quién faltó.
  if (!/await qAcceso\(\{ sistema: "barrido-citas" \}, `select salud_avisos_nollego_fuera\(\)`\);/.test(fl)) falla(G, FL, 0, "la marca se quita y su aviso se queda");
  const av = ultimaFn("salud_avisos_nollego_fuera");
  if (!/n0\.tpl in \('sal_cita_noshow', 'sal_cita_noshow_fix', 'sal_sifui_ok', 'biz_sal_sifui_ok'\) and n0\.created_at < now\(\) - make_interval\(months => cfg_int\('sp_nollego_meses'\)\)/.test(av) || !/delete from push_deliveries[\s\S]*delete from push_outbox[\s\S]*delete from notifications where id = any \(v\)/.test(av)) falla(G, "packages/db/migrations/1358_aviso_no_llego_se_va.sql", 0, "el aviso de «No llegó» sale entero, con su push, al mismo plazo que la marca");
  if (/unaVez: `[^`]*noshow/.test(fl) || !/\/\^\(biz_\)\?sal_\(cita_noshow\|sifui\)\/\.test\(x\.tpl \?\? ""\) \? "sal_cita_pasada" : x\.tpl \?\? null/.test(sinComent("apps/web/lib/sms/index.ts"))) falla(G, FL, 0, "un registro que no se borra dice quién no llegó a su cita de Doctores");
}
