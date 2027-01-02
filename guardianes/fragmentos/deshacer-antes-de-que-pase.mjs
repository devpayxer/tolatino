// 23 dic (ADM-20 y ADM-40) · Guardián deshacerAntesDeQuePase (permisos y dinero): lo que se pidió o se programó por error se deshace antes de que pase, sin saltarse a nadie.
//   (1) retirar un cambio sensible: solo quien lo pidió, con el permiso con que se pide, con motivo; con el caso y el pedido bloqueados en el orden de decidirCambio;
//       pendiente todavía; con su auditoría. Y decidirCambio sigue exigiendo que sea OTRA persona;
//   (2) anular una comisión programada: plan:aprobar, motivo, la fila bloqueada, solo si no rige ni está anulada, estado (nunca borrar) y auditoría;
//   (3) la base lo exige también (1165), y ningún lector de fee_rules cuenta una anulada;
//   (4) a los negocios que recibieron el aviso de la tasa se les dice, una vez, que ya no cambia.
// Al revés: pruebas/alreves/alrevesDeshacerAntesDeQuePase.cjs. De punta a punta: pruebas/e2e/admin-retirar-y-anular.cjs.
import { readdirSync, readFileSync } from "node:fs";
const G = "deshacerAntesDeQuePase";
export const NOMBRE = G;
const L = "apps/web/lib/", A = "apps/web/app/admin/", RE = `${A}acciones-retirar.ts`, CO = `${A}acciones-colas.ts`, AN = `${L}comision-anular.ts`, AV = `${L}comision-aviso.ts`, PL = `${A}acciones-planes.ts`, DB = "packages/db/migrations/";
const u = (t) => t.replace(/\s+/g, " ");
const enOrden = (t, ps) => { let i = 0; for (const p of ps) { const j = t.indexOf(p, i); if (j < 0) return p; i = j + p.length; } return null; };
const fn = (t, n) => { const i = t.indexOf(`function ${n}(`); if (i < 0) return ""; const j = t.slice(i + 9).search(/^(?:export )?(?:async )?function |^\$\$/m); return u(j < 0 ? t.slice(i) : t.slice(i, i + 9 + j)); };

export function deshacerAntesDeQuePase({ existsSync, falla, sinComent, archivos }) {
  for (const f of [RE, CO, AN, AV, PL]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de deshacer antes de que pase");
  // (1)
  const r = fn(sinComent(RE), "retirarCambio");
  let x = enOrden(r, ["const s = await staff();", "if (!s) return", "if (m.length < 3", "from queue_items where id = $1::bigint and queue = 'cambio' and subject_kind = 'sensitive_change' for update", "cuenta_que_queda(requested_by) = cuenta_que_queda($2::uuid) as suya", "from sensitive_changes where id = $1 for update",
    "if (!sc.suya) return", 'if (!s.puede(sc.target_kind === "user" ? "usr" : "neg", "editar")) return', 'if (q.status !== "open" || sc.status !== "pending") return',
    "update sensitive_changes set status = 'withdrawn'", "update queue_items set status = 'decided', decision = 'retirar'", 'await auditar(c, { actor: s.id, action: "cambio.retirar"']);
  if (x) falla(G, RE, 0, `retirar un pedido: falta o está fuera de orden «${x.slice(0, 90)}»`);
  if (/status = '(?:applied|rejected)'|decidirCambio\(/.test(r)) falla(G, RE, 0, "retirar solo retira: no aplica ni rechaza");
  const d = fn(sinComent(CO), "decidirCambio");
  x = enOrden(d, ["const q = await abrir(c, s, id);", "from sensitive_changes where id = $1 for update", 'if (!sc || sc.status !== "pending") return', "if (sc.requested_by === s.id) return", "update sensitive_changes set status = $2"]);
  if (x) falla(G, CO, 0, `decidirCambio: lo decide OTRA persona y mientras siga pendiente; falta «${x.slice(0, 90)}»`);
  // (2)
  const a = fn(sinComent(AN), "anularComision");
  x = enOrden(a, ['if (!s.puede("plan", "aprobar")) return', "if (m.length < 3 || m.length > 200) return", "from fee_rules where id = $1::bigint for update", "if (f.anulada) return", "if (f.rige) return", "if (f.ya) return", "update fee_rules set voided_at = now(), voided_by = $2::uuid, void_reason = $3, voided_from = effective_from, effective_from = 'infinity'", 'await auditar(c, { actor: s.id, action: "plan.comision_anular"']);
  if (x) falla(G, AN, 0, `anular una comisión: falta o está fuera de orden «${x.slice(0, 90)}»`);
  // (3)
  const migs = readdirSync(DB).filter((f) => f.endsWith(".sql")).sort().map((f) => ({ f: DB + f, t: readFileSync(DB + f, "utf8").replace(/--[^\n]*/g, "") }));
  const ultima = (n) => migs.filter((m) => m.t.includes(`create or replace function ${n}(`)).map((m) => ({ f: m.f, t: fn(m.t, n) })).at(-1);
  const t = ultima("fee_rules_antes"), h = ultima("margen_comision_hoy");
  if (!t || enOrden(t.t, ["is distinct from (to_jsonb(old)", "if old.voided_at is not null then raise exception", "if old.effective_from <= clock_timestamp() then raise exception", "if old.effective_from <= clock_timestamp() + interval '1 minute' then raise exception", "if new.voided_by is null or new.effective_from is distinct from 'infinity'::timestamptz or new.voided_from is distinct from old.effective_from then raise exception"]) || !migs.some((m) => u(m.t).includes("voided_from is not null and voided_at < voided_from and effective_from = 'infinity'")))  falla(G, t?.f ?? DB, 0, "la base: una comisión solo se anula una vez y antes de regir, con su fecha llevada a 'infinity' (una versión anterior de la app no la cobra), y nada más de ella cambia");
  if (!h || !h.t.includes("f.voided_at is null")) falla(G, h?.f ?? DB, 0, "margen_comision_hoy cuenta una comisión anulada");
  const quien = ultima("sensitive_changes_retiro");
  if (!quien || enOrden(quien.t, ["if old.status <> 'pending' then raise exception", "if cuenta_que_queda(new.decided_by) is distinct from cuenta_que_queda(old.requested_by) then raise exception"]) || !migs.some((m) => u(m.t).includes("create trigger sensitive_changes_retiro before update on sensitive_changes for each row when (new.status = 'withdrawn')"))) falla(G, quien?.f ?? DB, 0, "la base: solo quien pidió un cambio lo retira");
  let lectores = 0;
  for (const f of archivos.filter((y) => /^(apps\/web|services)\/.*\.tsx?$/.test(y) && existsSync(y))) {
    const c = sinComent(f);
    if (/delete from fee_rules/.test(c)) falla(G, f, 0, "una comisión no se borra: se anula");
    if (f !== AN && /update fee_rules/.test(c)) falla(G, f, 0, "solo lib/comision-anular.ts anula una comisión");
    for (const m of c.matchAll(/from fee_rules(?: (\w))?[^`]*?effective_from (?:<=|<) [^`]*?order by/g)) {
      lectores++;
      if (!m[0].includes("voided_at is null")) falla(G, f, c.slice(0, m.index).split("\n").length, "este lector de fee_rules cuenta una comisión anulada (falta voided_at is null)");
    }
  }
  if (lectores < 7) falla(G, L, 0, `solo ${lectores} lectores de la comisión vigente: ¿cambió la forma de leerla?`);
  // (4)
  const v = fn(sinComent(AV), "avisarComisionesAnuladas"), p = fn(sinComent(PL), "comisionAnular");
  if (!v.includes("where r.voided_at > now() - interval") || !v.includes("exists (select 1 from notif_once n where n.key = $1::text || b.id)")) falla(G, AV, 0, "el aviso de anulada va solo a quien recibió el de la tasa");
  if (/r\.effective_from/.test(v) || !v.includes('diaComision("r.voided_from", "DD/MM/YYYY", "z.tz")')) falla(G, AV, 0, "el aviso de anulada dice la fecha original (voided_from): la otra ya es infinity");
  if (!v.includes('"biz_comision_anulada"') || !v.includes("unaVez: `${k}${b.id}`") || !v.includes("not exists (select 1 from notif_once n where n.key = $2::text || b.id)")) falla(G, AV, 0, "el aviso de anulada sale una sola vez por negocio");
  if (!p.includes("after(() => avisarComisionesAnuladas(String(id))") || !sinComent(`${L}barrido.ts`).includes('(await import("./comision-aviso")).avisarComisionesAnuladas()')) falla(G, PL, 0, "al anular se avisa en el acto y lo que falte lo termina el barrido");
  if (!u(sinComent(AV)).includes("where r.effective_from > now() and r.voided_at is null")) falla(G, AV, 0, "una comisión anulada no se sigue anunciando");
}
