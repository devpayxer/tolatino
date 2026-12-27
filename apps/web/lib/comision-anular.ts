import "server-only";
import { diaComision } from "./comision-aviso";
import { auditar, type Staff } from "./admin";
import { tx } from "./db";

/* ADM-40 (23 dic) · Anular una comisión PROGRAMADA (Super Admin › Planes › Comisiones): la que todavía no rige deja de contar y sigue la de hoy. Como Márgenes
   (anularMargen) y la tarifa del reparto (anularTarifa). Nada se borra: la fila queda con quién, cuándo y por qué (1165). Al anular, su fecha pasa a
   'infinity' y la original queda en voided_from: ni una versión anterior de la app la cobraría. Una que ya rige, o empieza en menos de un minuto, no se anula: se programa otra. El mismo permiso que programarla (plan:aprobar), con motivo y su auditoría en la misma transacción; la fila bloqueada: dos a la vez, una sola la anula.
   A los negocios que ya recibieron el aviso de la tasa les llega que no cambia (lib/comision-aviso.ts › avisarComisionesAnuladas).
   Comparado con Stripe (una subscription schedule que aún no empieza se cancela y queda «canceled», no se borra) y con Uber/DoorDash para comercios (la tarifa nueva
   se anuncia con su fecha; si no va, se vuelve a avisar). Guardián deshacerAntesDeQuePase. */
type Bi = { es: string; en: string };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const YA_RIGE = () => no("Esa comisión ya rige: no se anula, se programa otra.", "That fee is already in effect: it isn't canceled, schedule another one.");
const POR_REGIR = () => no("Esa comisión empieza en menos de un minuto: ya no se anula, se programa otra.", "That fee starts in less than a minute: it can no longer be canceled, schedule another one.");
const YA_ANULADA = () => no("Ese cambio ya estaba anulado.", "That change was already canceled.");

export async function anularComision(s: Staff, id: string, motivo: string): Promise<{ ok: true; kind: string; sigue: number } | { ok: false; msg: Bi }> {
  if (!s.puede("plan", "aprobar")) return no("Tu rol no cambia comisiones.", "Your role does not change fees.");
  // eslint-disable-next-line no-control-regex
  const m = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se anula (de 3 a 200 letras).", "Write why it's canceled (3 to 200 characters).");
  if (!/^\d{1,18}$/.test(String(id))) return no("Ese cambio no existe.", "That change doesn't exist.");
  try {
    return await tx(async (c) => {
      const f = (await c.query<{ kind: string; bp: number; desde: string; anulada: boolean; rige: boolean; ya: boolean }>(
        `select kind, rate_bp as bp, ${diaComision("effective_from", "YYYY-MM-DD")} as desde, voided_at is not null as anulada, effective_from <= clock_timestamp() as rige,
                effective_from <= clock_timestamp() + interval '1 minute' as ya
           from fee_rules where id = $1::bigint for update`, [id])).rows[0];
      if (!f) return no("Ese cambio no existe.", "That change doesn't exist.");
      if (f.anulada) return YA_ANULADA();
      if (f.rige) return YA_RIGE();
      if (f.ya) return POR_REGIR();
      await c.query(`update fee_rules set voided_at = now(), voided_by = $2::uuid, void_reason = $3, voided_from = effective_from, effective_from = 'infinity' where id = $1::bigint`, [id, s.id, m]);
      const hoy = (await c.query<{ bp: number }>(`select rate_bp as bp from fee_rules where kind = $1 and effective_from <= now() and voided_at is null order by effective_from desc, id desc limit 1`, [f.kind])).rows[0]?.bp ?? 0;
      await auditar(c, { actor: s.id, action: "plan.comision_anular", targetKind: "fee_rule", targetId: f.kind, before: { programada: `${f.bp / 100} %`, desde: f.desde }, after: { estado: "anulada", sigue: `${hoy / 100} %`, regla: id }, reason: m });
      return { ok: true as const, kind: f.kind, sigue: hoy };
    });
  } catch (x) {
    const h = (x as { hint?: string })?.hint;
    if (h === "comision_ya_rige") return YA_RIGE();
    if (h === "comision_por_regir") return POR_REGIR();
    if (h === "comision_ya_anulada") return YA_ANULADA();
    throw x;
  }
}
