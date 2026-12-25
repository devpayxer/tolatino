import { mismoOrigen, yo } from "@/lib/cuenta";
import { panelVisto } from "@/lib/panel";

/* Equipo 17 · POST /api/panel/abierto {negocio} — la persona abrió este panel o cambió de sección: /panel la trae aquí la próxima vez. Lo manda la pantalla (sendBeacon) y no la
   lectura de la página, porque un panel encendido se vuelve a leer solo y pisaría el que la persona está usando en otro aparato. Siempre 204: nadie lee la respuesta. A quien no
   abre ese panel no se le apunta nada (panelVisto pasa por equipo_hoy). */
export const dynamic = "force-dynamic";
const NADA = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
export async function POST(req: Request) {
  if (!(await mismoOrigen())) return NADA();
  const u = await yo();
  if (!u) return NADA();
  const b = (await req.json().catch(() => null)) as { negocio?: unknown } | null;
  if (typeof b?.negocio === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.negocio) && b.negocio.length <= 80) await panelVisto(u.id, b.negocio);
  return NADA();
}
