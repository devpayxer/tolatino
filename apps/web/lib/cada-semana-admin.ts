import "server-only";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { esSuPersona } from "./su-persona";

/* 9w-12l2 · Super Admin › Envíos y Mandao › «Cada semana»: pausar o terminar un Mandao repetido de una persona (regla 8: lo que existe se gestiona en el Super Admin;
   auditoría A-1). «Transacciones › aprobar», solo en las ciudades del rol, con motivo (3 a 200 letras) y su renglón de auditoría en la MISMA transacción; lo de
   su propia persona lo decide otra persona del equipo. Nada se borra: el estado pasa a «paused» o «ended» (la base no deja editar lo programado ni reabrir uno
   terminado). El motivo del equipo va a la auditoría; en la fila solo queda un texto fijo (la persona lo lee en su pantalla y no debe ver el motivo interno).
   Pausar no mueve nada más: quien lo pidió puede seguirlo desde su pantalla; terminar es definitivo. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const ID = /^[0-9]{1,18}$/;
const TEXTO: Record<"paused" | "ended", string> = { paused: "Pausado por el equipo", ended: "Terminado por el equipo" };

/* Las palabras para el historial (nada interno en la auditoría que lee una persona). */
const ESTADO: Record<string, string> = { active: "Activo", paused: "Pausado", ended: "Terminado" };

export async function cambiarCadaSemanaEquipo(s: Staff, id: string, a: "paused" | "ended", motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cambia los «Cada semana».", "Your role does not change the weekly errands.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe por qué (de 3 a 200 letras).", "Write why (3 to 200 characters).");
  if (!ID.test(String(id ?? "")) || (a !== "paused" && a !== "ended")) return no("Ese «Cada semana» ya no está.", "That weekly errand is no longer there.");
  return tx(async (c) => {
    const r = (await c.query<{ ciudad: string; estado: string; usuario: string; que: string | null }>(
      `select r.city_id as ciudad, r.status as estado, r.user_id::text as usuario, (select s.what from shipments s where s.operation_id = r.source_operation_id) as que from mandao_recurrences r
        where r.id = $1::bigint and ($2::text[] is null or r.city_id = any($2::text[])) for update`, [id, s.cities.length ? s.cities : null])).rows[0];
    if (!r) return no("Ese «Cada semana» ya no está.", "That weekly errand is no longer there.");
    if (await esSuPersona(c, s.id, r.usuario)) return no("Ese «Cada semana» es tuyo: lo decide otra persona del equipo.", "That weekly errand is yours: another team member decides it.");
    if (r.estado === "ended") return no("Ese «Cada semana» ya terminó.", "That weekly errand already ended.");
    if (r.estado === a) return no("Ya estaba pausado.", "It was already paused.");
    await c.query(`update mandao_recurrences set status = $2, ended_reason = case when $2 = 'ended' then $3 end where id = $1::bigint`, [id, a, TEXTO[a]]);
    await auditar(c, { actor: s.id, action: a === "paused" ? "reparto.cadasemana.pausar" : "reparto.cadasemana.terminar", targetKind: "mandao_recurrence", targetId: id, city: r.ciudad, before: { estado: ESTADO[r.estado] ?? "—" }, after: { estado: ESTADO[a] }, reason: m });
    // Revisión de Opus (9w-12m2) · La llave del aviso es única POR CAMBIO: cuenta los renglones de auditoría de esta fila (la fila está bloqueada: dos cambios no cuentan lo mismo),
    // así pausar, reanudar la persona y volver a pausar avisa las dos veces.
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from audit_entries where target_kind = 'mandao_recurrence' and target_id = $1 and action in ('reparto.cadasemana.pausar', 'reparto.cadasemana.terminar')`, [id])).rows[0]!.n;
    return { ok: true as const, aviso: { uid: r.usuario, que: r.que, n } };
  }).then(async (x) => {
    if (!x.ok) return x;
    // 9w-12m2 · A la persona se le avisa DESPUÉS de guardar, con un texto fijo (la plantilla): el motivo del equipo nunca sale. Un aviso que no sale no deshace nada.
    const { avisar } = await import("./avisos");
    await avisar(x.aviso.uid, a === "paused" ? "mandao_semana_pausa" : "mandao_semana_fin", { que: { es: String(x.aviso.que ?? "").slice(0, 80) || "tu Mandao", en: String(x.aviso.que ?? "").slice(0, 80) || "your Mandao" } }, { href: "/mandao", unaVez: `semana-equipo:${id}:${a}:${x.aviso.n}` }).catch(() => undefined);
    return { ok: true as const };
  });
}
