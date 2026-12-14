import { NextResponse, type NextRequest } from "next/server";
import { auditar, staff } from "@/lib/admin";
import { tx } from "@/lib/db";
import { entregarPrivado } from "@/lib/entrega-privada";
import { rampParaEntregar } from "@/lib/alcohol-ramp";

/* 9al-13 · Ver la constancia RAMP (privado/ramp/) con su enlace FIRMADO de 5 minutos (lib/alcohol-ramp.ts › enlaceRamp): la firma es de esa constancia y de
   ESA persona del equipo (su id), y aquí se vuelve a mirar la sesión (staff()), el permiso (Repartidores › aprobar en su ciudad) y que no sea lo suyo. Cada vez queda en la auditoría. Lo demás —sin sesión,
   el negocio, el repartidor, firma vencida o cambiada, sin archivo— recibe el MISMO 404, que nunca se guarda. El PDF sale como DESCARGA y todo en caja de
   arena (CSP sandbox), como los papeles del repartidor. */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await staff();
  if (!s) return no();
  const p = await rampParaEntregar(id, { h: req.nextUrl.searchParams.get("h"), f: req.nextUrl.searchParams.get("f") }, s);
  if (!p.ok) return no();
  const ver = () => tx((c) => auditar(c, { actor: s.id, action: "repartidor.ramp.ver", targetKind: "user", targetId: p.repartidor, city: p.ciudad, after: { vio: "una constancia RAMP", ref: { constancia: id } } }));
  const pdf = p.tipo === "application/pdf";
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": pdf ? 'attachment; filename="constancia-ramp.pdf"' : "inline",
    "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'", "referrer-policy": "no-referrer", vary: "Cookie" };
  return entregarPrivado(req, [{ clave: p.clave, tipo: p.tipo }], cab, no, ver);
}
