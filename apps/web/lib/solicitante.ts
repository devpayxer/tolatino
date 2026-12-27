import "server-only";
import { nombreCorto } from "./puerta-comun";
import { soloLectura } from "./vista-equipo";
import { VE_TELEFONO_CANDIDATO } from "./ve-telefono";

/* Seguridad · S-42 · LA regla de lo que el negocio recibe de quien aplicó a una vacante. Toda lectura de job_applications hacia el negocio pasa por aquí:
   la consulta trae SOLICITANTE_SQL (con los alias a = job_applications y j = job_postings) y la fila sale por paraNegocio.
   - Viva: nombre, teléfono y nota.                    - La retiró la persona: nombre e inicial, desde ya.
   - Cerrada (no seleccionada, vacante cubierta o quitada): igual que viva hasta SOLICITUD_DIAS de cerrarse; después, nombre e inicial.
   - Cerrada por el equipo de To'Latino al ocultar la vacante por seguridad (cut_at, S-46): nombre e inicial, desde ya.
   - Contratada: el nombre completo se queda; teléfono y nota, hasta SOLICITUD_DIAS.
   - La vista del equipo de To'Latino (lib/vista-equipo.ts): nombre e inicial, siempre.
   «Contratada» no es un estado de la base: es quien seguía en «le va a llamar» o «entrevista» al cubrirse la vacante, si no son más que los puestos que
   había (si son más, no se sabe quién fue y vale lo más reservado). Sin la fecha del cierre, también lo más reservado.
   - S-74 · El teléfono, además, solo mientras dura el trato (lib/ve-telefono.ts): sale si las DOS reglas lo dejan.
   Guardianes solicitanteReservado y telefonoSoloMientrasDura. */
export const SOLICITUD_DIAS = 30;
export const PLAZO_SQL = "interval '30 days'"; // = SOLICITUD_DIAS, escrito fijo para que sql9u compruebe estas consultas; el guardián exige que sean el mismo
/* Desde cuándo está cerrada (null: viva). Una solicitud de antes de que la vacante volviera a publicarse (published_at, pasoVacante) es de una ronda ya vencida.
   La fecha de una vacante cubierta es su updated_at: editarla no la mueve (guardarVacante). */
const CIERRE = `case when a.status = 'withdrawn' or a.cut_at is not null or a.created_at < j.published_at then '-infinity'::timestamptz
    when a.status = 'not_selected' then coalesce(a.answered_at, '-infinity') when j.status in ('filled', 'removed') then j.updated_at end`;
export const VENCIDA_SQL = `coalesce(${CIERRE} <= now() - ${PLAZO_SQL}, false)`;
export const SOLICITANTE_SQL = `a.name, case when ${VE_TELEFONO_CANDIDATO("a", "j")} then a.phone end as phone, a.note, ${VENCIDA_SQL} as vencida,
  (a.cut_at is null and a.status in ('contact', 'interview') and count(*) filter (where a.status in ('contact', 'interview')) over (partition by a.job_id, a.created_at < j.published_at) <= j.openings) as contratada`;

/* S-46 · Lo que se lee de una solicitud que cerró el equipo («cut»); en la base queda retirada, para que la persona pueda volver a aplicar. */
export const CORTADA_SQL = "(a.status = 'withdrawn' and a.cut_at is not null)"; // si la vacante vuelve, en su página es como si no hubiera aplicado: puede aplicar otra vez
export const ESTADO_SOL = `case when ${CORTADA_SQL} then 'cut' else a.status end`;

type Crudo = { name: string; phone: string | null; note: string | null; vencida: boolean; contratada: boolean };
const inicial = (n: string) => (n === "Cuenta borrada" ? n : nombreCorto(n.replace(/[^\p{L}\s'’-]/gu, "").split(/\s+/).filter((x) => /\p{L}/u.test(x)).join(" ")));
export function paraNegocio<T extends Crudo>(x: T): Omit<T, "contratada"> {
  const { contratada, ...r } = x, equipo = soloLectura();
  if (!equipo && !r.vencida) return r;
  return { ...r, name: contratada && !equipo ? r.name : inicial(r.name), phone: null, note: null };
}
