import { NextResponse } from "next/server";
import { staff } from "@/lib/admin";
import { mismoOrigen } from "@/lib/cuenta";
import { leerTexto } from "@/lib/cuerpo-con-tope";
import { db } from "@/lib/db";
import { ENTORNO } from "@/lib/entorno";
import { avanzarSimDrive, ESTADOS_DRIVE, modoDrive, type EstadoDrive } from "@/lib/drive-proveedor";

/* 9dd-3 · «Avanzar entrega» del simulador de DoorDash Drive DENTRO de la app (el sandbox sin cuenta de DoorDash). SOLO fuera de producción y con el
   simulador puesto (TOLATINO_DRIVE_SIMULADOR=1): en producción contesta 404 y el adaptador ni arranca con el simulador (CANDADO). Un Admin mueve la
   entrega como lo haría el Dasher (solo hacia adelante, por la lista de la API) y el servidor la LEE como siempre (sincronizarDrive): el mismo camino que
   un aviso real. La pantalla es de 9dd-6. */
export const dynamic = "force-dynamic";
const H = { "cache-control": "no-store" };
const no = (msg: string, en: string, status: number) => NextResponse.json({ ok: false, msg, en }, { status, headers: H });

export async function POST(req: Request) {
  if (ENTORNO === "produccion" || modoDrive() !== "simulador") return new NextResponse(null, { status: 404 });
  const s = await staff();
  if (!s || s.role !== "admin" || !(await mismoOrigen())) return no("Solo un Admin avanza una entrega de prueba.", "Only an Admin advances a test delivery.", 403);
  const crudo = await leerTexto(req, 1024);
  let entrega = "", estado = "";
  try { const j = JSON.parse(crudo ?? "") as { entrega?: unknown; estado?: unknown }; entrega = String(j.entrega ?? ""); estado = String(j.estado ?? ""); } catch { return no("No llegó la entrega.", "The delivery did not arrive.", 400); }
  if (!/^\d{1,18}$/.test(entrega) || !(ESTADOS_DRIVE as readonly string[]).includes(estado)) return no("Esa entrega o ese estado no existen.", "That delivery or status does not exist.", 400);
  // La misma puerta del dinero de Drive (lib/drive-staff.ts): avanzar hasta «entregado» cierra el dinero. Permiso de dinero y la ciudad de su rol.
  const p = await (await import("@/lib/drive-staff")).puedeDrive(s, entrega);
  if (!p.ok) return no(p.msg.es, p.msg.en, 403);
  const d = (await db().query<{ ext: string }>(`select external_delivery_id as ext from drive_deliveries where id = $1::bigint`, [entrega])).rows[0];
  if (!d) return no("Esa entrega no existe.", "That delivery does not exist.", 404);
  if (!(await avanzarSimDrive(d.ext, estado as EstadoDrive))) return no("Esa entrega ya terminó o todavía no se aceptó.", "That delivery already ended or was not accepted yet.", 409);
  const ahora = await (await import("@/lib/drive-despacho")).sincronizarDrive(entrega, "api");
  return NextResponse.json({ ok: true, estado: ahora }, { headers: H });
}
