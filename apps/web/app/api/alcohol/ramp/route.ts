import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { mediosListos } from "@/lib/medios";
import { accesoPanel } from "@/lib/panel";
import { guardarRamp, MAX_RAMP, venceRampValido } from "@/lib/alcohol-ramp";
import { conFotoSubida } from "@/lib/subida";

/* 9al-13 · Subir la constancia RAMP de un repartidor del negocio (panel › Entrega › Alcohol): multipart con «negocio», «repartidor» y «vence» (AAAA-MM-DD)
   ANTES del archivo («constancia»: foto o PDF, 10 MB como mucho). Solo una persona del negocio con la parte Entrega (accesoPanel 'dlv', no solo lectura) y
   con «alcohol.entrega» encendido en su ciudad (apagado de fábrica; en producción no se enciende antes de la fase 9). La base vuelve a exigir que sea del
   negocio y que el repartidor sea suyo y esté activo (alcohol_ramp_subir). El archivo va al almacén PRIVADO (lib/alcohol-ramp.ts › guardarRamp) y entra en
   revisión. Nunca devuelve una dirección del archivo. */
export const dynamic = "force-dynamic";
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });

export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para subir la constancia.", "Sign in to upload the certificate.");
  if (!mediosListos()) return err(503, "La constancia no se puede subir en este momento.", "The certificate cannot be uploaded right now.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_RAMP + 8192) return err(413, "El archivo pesa demasiado (máximo 10 MB).", "The file is too large (10 MB max).");
  return conFotoSubida(req, {
    tope: MAX_RAMP, campo: "constancia", textos: ["negocio", "repartidor", "vence"],
    grande: () => err(413, "El archivo pesa demasiado (máximo 10 MB).", "The file is too large (10 MB max)."),
    sinArchivo: () => err(400, "No llegó la constancia.", "The certificate did not arrive."),
    // El permiso ANTES de abrir el archivo: quien no puede no gasta el turno de las fotos.
    antes: async (f) => {
      // La fecha antes de todo lo demás (y antes de abrir el archivo): un día que existe y como mucho a 5 años.
      if (!venceRampValido(f.textos.vence)) return err(400, "Escribe la fecha de vencimiento de la constancia (como mucho a 5 años).", "Enter the certificate's expiration date (5 years out at most).");
      const a = await accesoPanel(String(f.textos.negocio ?? ""), "dlv");
      if (!a || a.soloVer || a.yo.id !== me.id) return err(403, "No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
      const on = (await db().query<{ on: boolean }>(`select flag_en_ciudad('alcohol.entrega', $1) as on`, [a.negocio.city_id])).rows[0]?.on === true;
      if (!on) return err(403, "La entrega de alcohol todavía no está disponible en tu ciudad.", "Alcohol delivery is not available in your city yet.");
      const suyo = (await db().query(`select 1 from delivery_drivers where id = $1::bigint and business_id = $2 and kind = 'fixed' and status = 'active'`, [/^\d{1,18}$/.test(f.textos.repartidor ?? "") ? f.textos.repartidor : "0", a.negocio.id])).rowCount;
      if (!suyo) return err(400, "Ese repartidor no está activo en tu equipo.", "That driver is not active on your team.");
      return null;
    },
  }, async (f) => {
    const a = (await accesoPanel(String(f.textos.negocio ?? ""), "dlv"))!;
    const r = await guardarRamp(me.id, String(f.textos.repartidor ?? ""), String(f.textos.vence ?? ""), { ruta: f.ruta, bytes: f.bytes }, async (c, x) => {
      // Su renglón de auditoría en la MISMA transacción que la constancia: quién, para qué repartidor y hasta cuándo (nunca el archivo).
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'panel.alcohol_ramp_subir', 'business', $2, $3, null, $4::jsonb)`,
        [me.id, a.negocio.id, a.negocio.city_id, JSON.stringify({ constancia: "RAMP en revisión", vence: f.textos.vence, ref: { constancia: x.id, repartidor: f.textos.repartidor } })]);
    });
    return r.ok ? NextResponse.json({ ok: true, id: r.id }) : NextResponse.json({ ok: false, mensaje: r.msg }, { status: 400 });
  });
}
