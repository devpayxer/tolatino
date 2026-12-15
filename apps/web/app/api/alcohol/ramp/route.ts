import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { mediosListos } from "@/lib/medios";
import { accesoPanel } from "@/lib/panel";
import { guardarRamp, MAX_RAMP, RAMP_SUBIDAS_HORA, RAMP_TOPE_TEXTO, RAMP_VENTANA_S, venceRampValido } from "@/lib/alcohol-ramp";
import { conFotoSubida } from "@/lib/subida";
import { dentroDelTope } from "@/lib/topes";

/* 9al-13 · Subir la constancia RAMP de un repartidor del negocio (panel › Entrega › Alcohol): «negocio», «repartidor» y «vence» (AAAA-MM-DD) en la
   DIRECCIÓN (?negocio=…&repartidor=…&vence=…) y en el cuerpo solo el archivo («constancia»: foto o PDF, 10 MB como mucho). Solo una persona del negocio con
   la parte Entrega (accesoPanel 'dlv', no solo lectura) y con «alcohol.entrega» encendido en su ciudad (apagado de fábrica; en producción no se enciende
   antes de la fase 9). La base vuelve a exigir que sea del negocio y que el repartidor sea suyo y esté activo (alcohol_ramp_subir). El archivo va al
   almacén PRIVADO (lib/alcohol-ramp.ts › guardarRamp) y entra en revisión. Nunca devuelve una dirección del archivo.
   Seguridad · S-08 · Todo lo que decide (sesión, fecha, permiso, bandera, repartidor y el tope de RAMP_SUBIDAS_HORA por persona y hora, compartido entre
   procesos) se mira ANTES de leer un solo byte del cuerpo: quien no puede no ocupa lugar de subida ni disco. */
export const dynamic = "force-dynamic";
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });

export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para subir la constancia.", "Sign in to upload the certificate.");
  if (!mediosListos()) return err(503, "La constancia no se puede subir en este momento.", "The certificate cannot be uploaded right now.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_RAMP + 8192) return err(413, "El archivo pesa demasiado (máximo 10 MB).", "The file is too large (10 MB max).");
  // El permiso ANTES de recibir el archivo (Seguridad · S-08): los datos llegan en la dirección, no en el cuerpo.
  const q = req.nextUrl.searchParams, negocio = q.get("negocio") ?? "", repartidor = q.get("repartidor") ?? "", vence = q.get("vence") ?? "";
  // La fecha antes de todo lo demás: un día que existe y como mucho a 5 años.
  if (!venceRampValido(vence)) return err(400, "Escribe la fecha de vencimiento de la constancia (como mucho a 5 años).", "Enter the certificate's expiration date (5 years out at most).");
  const a = await accesoPanel(negocio, "dlv");
  if (!a || a.soloVer || a.yo.id !== me.id) return err(403, "No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
  const on = (await db().query<{ on: boolean }>(`select flag_en_ciudad('alcohol.entrega', $1) as on`, [a.negocio.city_id])).rows[0]?.on === true;
  if (!on) return err(403, "La entrega de alcohol todavía no está disponible en tu ciudad.", "Alcohol delivery is not available in your city yet.");
  const suyo = (await db().query(`select 1 from delivery_drivers where id = $1::bigint and business_id = $2 and kind = 'fixed' and status = 'active'`, [/^\d{1,18}$/.test(repartidor) ? repartidor : "0", a.negocio.id])).rowCount;
  if (!suyo) return err(400, "Ese repartidor no está activo en tu equipo.", "That driver is not active on your team.");
  // El tope por persona y hora, compartido entre procesos: cuenta cada subida que llega a recibir su archivo.
  if (!(await dentroDelTope("ramp_subir", me.id, RAMP_SUBIDAS_HORA, RAMP_VENTANA_S)))
    return NextResponse.json({ ok: false, mensaje: RAMP_TOPE_TEXTO }, { status: 429, headers: { "Retry-After": String(RAMP_VENTANA_S - (Math.floor(Date.now() / 1000) % RAMP_VENTANA_S)) } });
  return conFotoSubida(req, {
    tope: MAX_RAMP, campo: "constancia",
    grande: () => err(413, "El archivo pesa demasiado (máximo 10 MB).", "The file is too large (10 MB max)."),
    sinArchivo: () => err(400, "No llegó la constancia.", "The certificate did not arrive."),
  }, async (f) => {
    const r = await guardarRamp(me.id, repartidor, vence, { ruta: f.ruta, bytes: f.bytes }, async (c, x) => {
      // Su renglón de auditoría en la MISMA transacción que la constancia: quién, para qué repartidor y hasta cuándo (nunca el archivo).
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'panel.alcohol_ramp_subir', 'business', $2, $3, null, $4::jsonb)`,
        [me.id, a.negocio.id, a.negocio.city_id, JSON.stringify({ constancia: "RAMP en revisión", vence, ref: { constancia: x.id, repartidor } })]);
    });
    return r.ok ? NextResponse.json({ ok: true, id: r.id }) : NextResponse.json({ ok: false, mensaje: r.msg }, { status: 400 });
  });
}
