import { NextResponse, type NextRequest } from "next/server";
import { ipCliente, mismoOrigen } from "@/lib/cuenta";
import { RUTA_SUSPENDIDA, yoSuspendido } from "@/lib/cuenta-suspendida";
import { bajarExportacion } from "@/lib/datos/exportar";
import { irA } from "@/lib/ir-a";

/* 24 dic (S-92) · «Bajar» el archivo de «Descargar mis datos» con la cuenta suspendida: como /api/datos/archivo/<id> (POST del mismo sitio, UN uso, en flujo; un GET nunca lo
   gasta), con la ficha de la cuenta suspendida y solo el archivo de la persona (el de un negocio, no). */
export const dynamic = "force-dynamic";

export async function GET() { return irA(RUTA_SUSPENDIDA, 303, { "cache-control": "no-store" }); }

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await mismoOrigen())) return new NextResponse(null, { status: 403 });
  const u = await yoSuspendido();
  if (!u) return new NextResponse(null, { status: 404 });
  const r = await bajarExportacion(String(id ?? ""), u.id, await ipCliente(), true);
  if (!r.ok) return new NextResponse(null, { status: r.status, headers: { "cache-control": "no-store" } });
  return new NextResponse(r.cuerpo, { status: 200, headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${r.nombre}"`, "cache-control": "no-store, private", "x-robots-tag": "noindex" } });
}
