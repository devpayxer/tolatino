import { NextResponse, type NextRequest } from "next/server";
import { auditar, staff } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { tx } from "@/lib/db";
import { entregarPrivado } from "@/lib/entrega-privada";
import { llaveDeUrl, llavesAEntregar } from "@/lib/fotos-privadas";
import { accesoPanel } from "@/lib/panel";
import { fotoRetenida } from "@/lib/retencion-legal";
import { fotoDeVelorio } from "@/lib/velorio";

/* Ig-7 · La foto de un aviso de velorio. Vive en privado/o/ y sale solo por aquí, que mira el estado en cada petición: al público, la aprobada de un aviso que se ve
   (ni escondido, ni cancelado, ni cerrado); si no, solo al panel de ese negocio y al equipo con la cola «velorio» en su ciudad (queda en la auditoría). A los demás, el
   mismo 404. Nunca se guarda en ninguna caché (private, no-store). Guardián velorioEscondido. */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, f = await fotoDeVelorio(id), url = f ? llaveDeUrl(f.url) : null;
  let ver: (() => Promise<unknown>) | undefined; // el renglón del equipo se deja solo si el archivo sale (entregarPrivado)
  let ok = !!f && !!url && f.publica;
  if (!ok && f && url) ok = !!(await accesoPanel(f.negocio, "cat"));
  if (!ok && f && url) {
    const s = await staff();
    if (s && colasVisibles(s).includes("velorio") && (!s.cities.length || s.cities.includes(f.ciudad))) {
      ver = () => tx((c) => auditar(c, { actor: s.id, action: "velorio.foto.ver", targetKind: "wake_notice", targetId: id, city: f.ciudad }));
      ok = true;
    }
  }
  if (!ok) return no();
  const media = f!.id;
  if (await fotoRetenida(media)) return no(); // S-47 · lo retenido no se entrega a nadie por aquí
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline", vary: "Accept, Cookie" };
  const llaves = llavesAEntregar(req, url!, f!.w);
  return entregarPrivado(req, llaves, cab, no, ver).catch(() => entregarPrivado(req, llaves.slice(-1), cab, no, ver));
}
