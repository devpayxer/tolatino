import { NextResponse, type NextRequest } from "next/server";
import { dispositivo } from "@/lib/cuenta";
import { entregarPrivado } from "@/lib/entrega-privada";
import { conexionFallo, conexionLink, conexionPasa } from "@/lib/link-ip";
import { fotoRecogidaDelLink } from "@/lib/reparto-envios";
import { fotoRetenida } from "@/lib/retencion-legal";
import { segundaEtapaAbierta } from "@/lib/reparto-etapa";

/* 9w-12l1 (C-7; plan §5.3 «la foto de la recogida», §5.4 «privada, solo a quien le toca») · La foto al recoger de un tramo, para el link de la otra persona o
   de quien entrega. SIN SESIÓN (guardián linkSinSesion): el link vivo y atado a ESTE dispositivo (la cookie tl_dev), de papel 'counterpart' u 'origin'
   (reparto-envios.ts › fotoRecogidaDelLink). Pasa por el tope de su conexión como el resto del link (lib/link-ip.ts); a cualquier otro, o si no existe: el
   MISMO 404 (no dice si existe) y suma un intento fallido. Nunca se guarda (private, no-store). Guardián linkFotoRecogida. */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await segundaEtapaAbierta())) return no(); // 9dd-5 · segunda etapa
  const seq = Number(req.nextUrl.searchParams.get("tramo") ?? "");
  const disp = await dispositivo(false);
  const ip = await conexionLink();
  if ((await conexionPasa(ip, false)) !== "ok") return no();
  if (!disp || !/^[A-Za-z0-9_-]{22}$/.test(String(token ?? "")) || !Number.isInteger(seq) || seq < 1 || seq > 2) { await conexionFallo(ip); return no(); }
  const llave = await fotoRecogidaDelLink(String(token), disp, seq);
  if (!llave) { await conexionFallo(ip); return no(); }
  if (await fotoRetenida(llave)) return no(); // S-47 · lo retenido no se entrega a nadie por aquí, tampoco a quien la subió
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline", "referrer-policy": "no-referrer" };
  const ver = undefined; // (sin renglón de auditoría: el link es de la parte que recibe o entrega este Mandao; la base ya anota cada vez que se abre)
  return entregarPrivado(req, [{ clave: llave, tipo: "image/jpeg" }], cab, no, ver).catch(() => no());
}
