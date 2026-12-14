import { NextResponse, type NextRequest } from "next/server";
import { auditar, staff } from "@/lib/admin";
import { yo } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { entregarPrivado } from "@/lib/entrega-privada";
import { documentoParaEntregar } from "@/lib/repartidor-papeles";
import { soloFijo } from "@/lib/repartidor-dinero";

/* 9w-5 · Ver un documento del repartidor (privado/docs/) con su enlace FIRMADO de 5 minutos (lib/repartidor-papeles.ts › enlaceDocumento): la firma es
   de ese documento y de ESA sesión, y aquí se vuelve a mirar quién abre y su permiso (su dueño, o el equipo con Repartidores › ver en su ciudad; cada
   vez que lo ve alguien del equipo queda en la auditoría). Lo demás —sin sesión, otra persona, firma vencida o cambiada, purgado o sin archivo— recibe
   el MISMO 404, que nunca se guarda (private, no-store). */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await yo();
  if (!me) return no();
  const s = await staff();
  const p = await documentoParaEntregar(id, { h: req.nextUrl.searchParams.get("h"), f: req.nextUrl.searchParams.get("f") }, me.id, s);
  if (!p.ok) return no();
  // Seguridad · S-07 · Su dueño, solo si no es un fijo sin alta de independiente (el equipo con permiso sigue viéndolo); el mismo 404.
  if (!p.delEquipo && (await soloFijo(me.id))) return no();
  const d = p;
  const ver = d.delEquipo && s ? () => tx((c) => auditar(c, { actor: s.id, action: "repartidor.documento.ver", targetKind: "user", targetId: d.dueno, city: d.ciudad, after: { vio: "un documento del repartidor", ref: { documento: id } } })) : undefined;
  // 5 dic (9w-12d; revisión 9w-5) · El PDF que subió el repartidor se guarda tal cual (sin contenido activo: guardarDocumento lo rechaza), y aquí se entrega
  // como DESCARGA y en una caja de arena (CSP sandbox: sin programas, sin formularios, sin el origen de To'Latino) — nunca se abre como página nuestra. La foto
  // (JPEG que sharp ya rehízo) se ve en línea, también en caja de arena. Guardián pdfDelRepartidor.
  const pdf = d.tipo === "application/pdf" || d.clave.endsWith(".pdf");
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": pdf ? 'attachment; filename="documento.pdf"' : "inline",
    "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'", "referrer-policy": "no-referrer", vary: "Cookie" };
  return entregarPrivado(req, [{ clave: d.clave, tipo: d.tipo }], cab, no, ver);
}
