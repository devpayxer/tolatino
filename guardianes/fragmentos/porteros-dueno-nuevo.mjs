// 24 dic (KG · 1248, docs/diseno/plan/carril-equipo.md) · Guardián porterosDelDuenoNuevo. Al cambiar el dueño de un negocio, por cualquier camino, sus porteros se cierran en ese momento:
//   (1) la base: la invitación muere, el portero queda con owner_change_at, sus puertas abiertas se cierran, y todo queda en la auditoría;
//   (2) la excepción es una sola (portero_hasta): el evento en curso o el que empieza en las 12 h siguientes, hasta que termina; la miran abrir, escanear, subir lo de sin señal y la lista;
//   (3) el panel: cada cambio de porteros toma el candado del equipo y vuelve a mirar quién puede hoy; «Darle lo mismo» solo abre lo que se cerró, y se avisa.
// Al revés: pruebas/alreves/alrevesPorterosDuenoNuevo.cjs. Lo que pasa de verdad: pruebas/e2e/porteros-dueno-nuevo.cjs.
const G = "porterosDelDuenoNuevo";
export const NOMBRE = G;
export function porterosDelDuenoNuevo({ falla, sinComent, ultimaFn, readFileSync }) {
  const M = "packages/db/migrations/1248_porteros_cambio_de_dueno.sql", PU = "apps/web/lib/puerta.ts", PE = "apps/web/lib/puerta-equipo.ts", A = "apps/web/app/panel/acciones-puerta.ts", D = "apps/web/lib/equipo-cambio-dueno.ts";
  const uno = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " "), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); }, lee = (f) => uno(sinComent(f));
  const fn = (n, re, m) => pide(M, uno(ultimaFn(n)), re, m), mig = uno(readFileSync(M, "utf8"));
  // (1)
  pide(M, mig, /create trigger businesses_puerta_cambio_de_dueno after update of owner_user_id on businesses for each row when \(new\.owner_user_id is not null and new\.owner_user_id is distinct from old\.owner_user_id\) execute function puerta_cambio_de_dueno\(\)/, "cambiar el dueño no cierra a los porteros");
  fn("puerta_cambio_de_dueno", /set status = 'removed'[^;]*invite_code = null where business_id = new\.id and status = 'invited';.*set owner_change_at = now\(\) where business_id = new\.id and status = 'active' and owner_change_at is null/, "la invitación muere primero y después se cierra a quien ya era portero");
  fn("puerta_cambio_de_dueno", /insert into audit_entries/, "cerrar a un portero queda en la auditoría");
  fn("puerta_cambio_de_dueno", /set ended_at = now\(\), ended_by = case when d\.ends_at <= now\(\) then 'system' else 'removed' end from door_staff f, event_dates d where d\.id = s\.event_date_id and f\.id = s\.door_staff_id and f\.business_id = new\.id and f\.owner_change_at is not null and s\.ended_at is null and portero_hasta\(f\.owner_change_at, s\.event_date_id\) is null/, "las puertas abiertas que no son de esa noche se cierran en el acto");
  // (2)
  fn("portero_hasta", /when min\(e\.created_at\) <= p_cambio and min\(x\.starts_at\) <= p_cambio \+ interval '12 hours' and max\(x\.ends_at\) > p_cambio then max\(x\.ends_at\) end/, "sigue solo el evento en curso o el que empieza en 12 horas, hasta que termina");
  fn("puerta_puede", /or e\.id = any\(f\.event_ids\)\) and now\(\) < portero_hasta\(f\.owner_change_at, d\.id\)\)/, "un portero del dueño anterior abre o escanea fuera de su última noche");
  fn("puerta_sesion_cola", /f\.status = 'active' and \(portero_hasta\(f\.owner_change_at, s\.event_date_id\) is not null or d\.ends_at <= f\.owner_change_at\)\)/, "lo que escaneó sin señal sube si es de su última noche o de antes del cambio, y nada más");
  const pu = lee(PU), pe = lee(PE), a = lee(A), d = lee(D);
  if ((pu.match(/now\(\) < portero_hasta\((?:x\.cambio|f\.owner_change_at), d\.id\)/g) ?? []).length !== 2) falla(G, PU, 0, "su app o el aviso «Hoy escaneas» le ofrecen una puerta que ya no le toca");
  // (3)
  pide(A, a, /async function yaNoPuede\(.*?await candadoEquipo\(c, a\.negocio\.id\); return \(await c\.query<\{ ok: boolean \}>\(`select equipo_hoy_puede\(\$1, \$2::uuid, '\{evt\}'\) as ok`/, "quien perdió el negocio cambia porteros con lo que tenía al abrir la pantalla");
  for (const n of ["Invitar", "Reenviar", "Quitar", "Asignar", "Devolver", "Desasignar"]) pide(A, a, new RegExp(`export async function evtPortero${n}\\((?:(?!export async function ).)*?tx\\(async \\(c\\) => \\{ const falta = await yaNoPuede\\(c, a\\); if \\(falta\\) return falta;`), `evtPortero${n}: vuelve a mirar quién puede, con el candado del equipo`);
  for (const n of ["PuertaCerrarSesion", "PuertaRevocar"]) pide(A, a, new RegExp(`export async function evt${n}\\((?:(?!export async function ).)*?tx\\(async \\(c\\) => \\{ const falta = await yaNoPuede\\(c, a\\); if \\(falta\\) return falta;`), `evt${n}: vuelve a mirar quién puede, con el candado del equipo`);
  pide(PE, pe, /set owner_change_at = null from businesses b where f\.id = \$1::bigint and f\.business_id = \$2 and b\.id = f\.business_id and f\.status = 'active' and f\.owner_change_at is not null/, "«Darle lo mismo» abre a un portero de otro negocio, o a uno que ya se quitó");
  pide(PE, pe, /if \(f\.cambio\) return no\(/, "un portero cerrado se suma a otro evento sin que el dueño nuevo decida");
  pide(A, a, /if \(r\.ok\) await auditar\(c, a, "puerta\.devolver"/, "devolverle la puerta a un portero no queda en la auditoría");
  // (4) quitar a un portero es un permiso, no una función de Pro: con candado también se ven y se quitan, y la acción no mira el plan
  const EV = "apps/web/app/panel/EventosPanel.tsx", ep = "apps/web/app/panel/EventosPuerta.tsx", PG = "apps/web/app/panel/[id]/[[...r]]/page.tsx";
  pide(EV, lee(EV), /if \(!d\.pro\) \{ out\.push\(candadoPro\(c, .*?\.\.\.porterosSinPro\(c, X\.porteros\)\); return/, "sin Pro, el dueño no puede quitar a los porteros que quedan");
  pide(PG, lee(PG), /porteros: d\.pro \? \[\] : await \(await import\("@\/lib\/puerta-equipo"\)\)\.porterosDe\(d\.id\)/, "sin Pro, el panel no lee los porteros que quedan");
  pide(ep, lee(ep), /export function porterosSinPro\(.*?pQuitar: \{ id: p\.id, m: "" \}.*?\.\.\.quitarForm\(c\)\]/, "sin Pro, la lista no deja quitar");
  if (/plan|\bpro\b/i.test(a.slice(a.indexOf("function evtPorteroQuitar("), a.indexOf("function evtPorteroDevolver(")))) falla(G, A, 0, "quitar a un portero pide un plan");
  pide(D, d, /unaVez: `puerta_dueno:/, "al portero no se le dice, o se le dice más de una vez");
}
