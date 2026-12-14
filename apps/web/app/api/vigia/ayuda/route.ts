import { NextResponse, type NextRequest } from "next/server";
import { edicionesVivas } from "@/lib/compa/ayuda-indice";
import { autenticarVigia } from "@/lib/tiendas/tuberia";
import { dentroDelTope } from "@/lib/topes";

/* Seguridad · S-12 · «Ayuda editada» (.github/workflows/ayuda-ediciones.yml) lee aquí lo mismo que /api/ayuda/ediciones (edicionesVivas(): de lo
   público, el texto; de lo del equipo, solo la sección; nunca quién ni su motivo) con el mismo tope por conexión. Lo primero es autenticarVigia()
   (token OIDC de GitHub de ESE flujo, jti de un uso, anotado); sin token válido, 401 sin detalle. Nunca en caché. */
export const dynamic = "force-dynamic";
const NO_CACHE = { "cache-control": "no-store" } as const;
export async function GET(req: NextRequest) {
  const a = await autenticarVigia(req, ["ayuda-ediciones"], "ayuda");
  if (!a.ok) return new NextResponse(null, { status: a.status, headers: NO_CACHE });
  const ip = req.headers.get("x-real-ip") || "?";
  if (!(await dentroDelTope("ayuda_ediciones", /^[0-9a-fA-F:.]{2,45}$/.test(ip) ? ip : "?", 30))) return new NextResponse(null, { status: 429, headers: NO_CACHE });
  return NextResponse.json({ ediciones: await edicionesVivas() }, { headers: NO_CACHE });
}
