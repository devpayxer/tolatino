import { NextResponse, type NextRequest } from "next/server";
import { auditar, staff } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { AYUDA_DE_HOY } from "@/lib/de-quien-sql";
import { yo } from "@/lib/cuenta";
import { db, tx } from "@/lib/db";
import { entregarPrivado } from "@/lib/entrega-privada";
import { motivoVigente } from "@/lib/rastro-lectura";
import { llavesAEntregar, RESERVADA_SQL } from "@/lib/fotos-privadas";
import { SOPORTE_DELICADO } from "@/lib/delicado-equipo";
import { accesoPanel } from "@/lib/panel";
import { fotoRetenida } from "@/lib/retencion-legal";
import { ayudaDeSalud, ayudaResuelta, casoAbierto, vidrioVigente } from "@/lib/sistema/vidrio";

/* Ver una foto privada de una ayuda (Salud y Pro). La ven: quien la subió; el negocio de esa solicitud (con permiso de
   citas), salvo en un reporte de seguridad; el equipo de To'Latino que trabaja Soporte en esa ciudad, y cada vez queda en la auditoría («vidrio roto»). 9j: si la ayuda es de Salud,
   el equipo primero escribe el motivo (break_glass, 10 minutos); sin eso, 404.
   7b · La foto de un caso de Soporte (owner_kind 'support'): quien la subió, quien abrió el caso, el dueño del negocio si el caso es de
   su negocio, y el equipo con Soporte › ver en esa ciudad (auditado). El negocio de una operación NUNCA ve la foto de un caso con To'Latino.
   Nunca se cachea. Lo demás: 404 (no se dice si existe). */
export const dynamic = "force-dynamic";
// 23 nov · El MISMO 404 para «no tienes permiso», «no existe» y «el archivo no está en el almacén», y nunca se guarda (private, no-store): un
// navegador o Cloudflare no siguen dando 404 cuando el archivo vuelve. Guardián almacenPrivadoSinQuinientos.
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return no();
  if (await fotoRetenida(id)) return no(); // S-47 · lo retenido no se entrega a nadie por aquí, tampoco a quien la subió
  const m = (await db().query<{ url: string; var_widths: number[] | null; uploaded_by: string | null; owner_kind: string; owner_id: string; biz: string | null; city: string | null; hnum: string | null; reservada: boolean; deHoy: boolean;
    tk: string | null; tkid: string | null; tkdel: boolean | null; tkcerrado: boolean | null; tkuser: string | null; tkbiz: string | null; tkcity: string | null }>(
    `select m.url, m.var_widths, m.uploaded_by::text, m.owner_kind, m.owner_id, h.business_id as biz, h.city_id as city, h.number as hnum, coalesce(${RESERVADA_SQL}, false) as reservada, case when h.id is not null then ${AYUDA_DE_HOY()} end as "deHoy",
            sc.number as tk, sc.id::text as tkid, case when sc.id is not null then ${SOPORTE_DELICADO("sc")} end as tkdel, sc.status in ('resolved', 'merged') as tkcerrado, sc.user_id::text as tkuser, sc.business_id as tkbiz, sc.city_id as tkcity
       from media m left join help_requests h on m.owner_kind = 'help' and h.id = entero_o_nulo(m.owner_id)
       left join support_cases sc on m.owner_kind = 'support' and sc.id = entero_o_nulo(m.owner_id)
      where m.id = $1 and m.private and m.status = 'visible' and m.purged_at is null and m.url like 'privado/a/%'`, [id])).rows[0];
  if (!m) return no();
  const me = await yo();
  let ver: (() => Promise<unknown>) | undefined; // el renglón del equipo se deja solo si el archivo existe y sale (entregarPrivado alEntregar)
  let ok = !!me && me.id === m.uploaded_by;
  if (!ok && m.tk) {
    ok = !!me && me.id === m.tkuser;
    if (!ok && me && m.tkbiz) ok = (await db().query(`select 1 where equipo_hoy_puede($1, $2::uuid, array['all'])`, [m.tkbiz, me.id])).rowCount === 1;
    if (!ok) {
      const s = await staff();
      // Br-2 (1046) · Un reporte de vivienda contra un negocio suyo no es para esta persona.
      // S-73 · La de un caso ya resuelto, solo con el motivo vigente de esta persona (soporte.releer). S-99 · La de un caso reservado, abierto o resuelto, solo con el caso abierto.
      if (s && s.puede("sop", "ver") && (!s.cities.length || (m.tkcity && s.cities.includes(m.tkcity))) && (!m.tkcerrado || (await motivoVigente(s.id, m.tk))) && (!m.tkdel || (await casoAbierto(s.id, "support_case", m.tkid!))) && !(await db().query<{ x: boolean }>(`select vivienda_oculta_a(k.id, $2::uuid) as x from support_cases k where k.number = $1`, [m.tk, s.id])).rows[0]?.x) {
        ver = () => tx((c) => auditar(c, { actor: s.id, action: "soporte.foto.ver", targetKind: "support_case", targetId: m.tk, city: m.tkcity ?? undefined }));
        ok = true;
      }
    }
  }
  if (!ok && m.biz && !m.reservada && m.deHoy) ok = !!(await accesoPanel(m.biz, "ord"));
  if (!ok && m.biz) {
    const s = await staff();
    // 9j · «Vidrio roto»: la foto de una ayuda de Salud (consultorio) solo con un motivo escrito y vigente de esta persona (lib/sistema/vidrio.ts).
    const sinMotivo = !!s && m.owner_kind === "help" && (await ayudaDeSalud(m.owner_id)) && !(await vidrioVigente(s.id, m.owner_id));
    // 23 dic (S-73) · Y la de una ayuda ya resuelta, de cualquier rubro, solo si esta persona la reabrió con motivo.
    const cerrada = !!s && m.owner_kind === "help" && (await ayudaResuelta(m.owner_id)) && !(await vidrioVigente(s.id, m.owner_id));
    if (s && !sinMotivo && !cerrada && colasVisibles(s).includes("sop") && (!s.cities.length || (m.city && s.cities.includes(m.city)))) {
      ver = () => tx((c) => auditar(c, { actor: s.id, action: "ayuda.foto.ver", targetKind: "help_request", targetId: m.hnum ?? m.owner_id, city: m.city ?? undefined }));
      ok = true;
    }
  }
  if (!ok) return no();
  // 9t · En flujo desde el almacén, con ETag y 304 a If-None-Match (lib/entrega-privada.ts). F3b · Con `?w=` la variante (llavesAEntregar), con el
  // MISMO permiso de arriba y las mismas cabeceras privadas; si la variante falla en el almacén, la maestra.
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline", vary: "Accept, Cookie" };
  const llaves = llavesAEntregar(req, m.url, m.var_widths);
  return entregarPrivado(req, llaves, cab, no, ver).catch(() => entregarPrivado(req, llaves.slice(-1), cab, no, ver));
}
