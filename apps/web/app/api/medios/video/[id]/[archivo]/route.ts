import { NextResponse, type NextRequest } from "next/server";
import { staff } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { db } from "@/lib/db";
import { entregarPorPartes } from "@/lib/entrega-privada";
import { accesoPanel } from "@/lib/panel";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { anotarVista, claveOriginal, videoGuardado } from "@/lib/video-archivo";

/* Seguridad · S-47 · Ver un video de presentación que no está publicado (/api/medios/video/<id del video>/mp4 o jpg), desde su original privado y con Range. Lo ven:
   - el dueño y su equipo con «Tu página»: en revisión y aprobado, también con el negocio cerrado;
   - el equipo de To'Latino con «Negocios › ver» o la cola «Medios», en su ciudad, también uno que ocultó; nunca el de su persona ni el de su negocio. Queda en la
     auditoría, una vez por persona, video y hora.
   El permiso se mira antes que Range y que todo lo demás; para todo lo que no se puede ver, el mismo 404. Nunca se guarda. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; archivo: string }> }) {
  const { id, archivo } = await params;
  if (archivo !== "mp4" && archivo !== "jpg") return no();
  const v = await videoGuardado(id);
  if (!v) return no();
  let ver: (() => Promise<unknown>) | undefined, ok = v.duenoLoVe && !!(await accesoPanel(v.negocio, "page"));
  if (!ok) {
    const s = await staff();
    if (!s || !(s.puede("neg", "ver") || colasVisibles(s).includes("medios"))) return no();
    if (s.cities.length && !s.cities.includes(v.ciudad)) return no();
    if (await esSuPersona(db(), s.id, v.subio)) return no();
    if (await esSuNegocio(db(), s.id, v.negocio)) return no();
    ver = () => anotarVista(s.id, v);
    ok = true;
  }
  if (!ok) return no();
  const cab = { "cache-control": "private, no-store", "content-disposition": "inline", vary: "Cookie" };
  return entregarPorPartes(req, { clave: claveOriginal(v.uuid, archivo), tipo: archivo === "mp4" ? "video/mp4" : "image/jpeg" }, cab, no, ver);
}
