import { NextResponse, type NextRequest } from "next/server";
import { autenticarVigia } from "@/lib/tiendas/tuberia";
import { archivosEstado, galletaValida, medir, RUTAS_BASE, rutaMedible, salud } from "@/lib/vigia";

/* Seguridad · S-12 · «Estado del sandbox» (.github/workflows/estado-sandbox.yml) lee aquí lo que antes leía de fuera: la página de estado del servidor
   y sus archivos (diag, demos, avisos, sync, https, filtro de origen), /api/salud y el código y el tiempo de las rutas principales y de las pedidas
   (?rutas=/a /b, &texto=, &galleta=), medidos desde dentro. Lo primero es autenticarVigia() (token OIDC de GitHub de ESE flujo, jti de un uso,
   anotado); sin token válido, 401 sin detalle. Nunca en caché. */
export const dynamic = "force-dynamic";
const NO_CACHE = { "cache-control": "no-store" } as const;
export async function GET(req: NextRequest) {
  const a = await autenticarVigia(req, ["estado-sandbox"], "estado");
  if (!a.ok) return new NextResponse(null, { status: a.status, headers: NO_CACHE });
  const q = req.nextUrl.searchParams;
  const pedidas = (q.get("rutas") ?? "").split(/\s+/).filter(Boolean).slice(0, 12);
  const validas = pedidas.map(rutaMedible);
  const texto = (q.get("texto") ?? "").slice(0, 200) || null;
  const [archivos, s, base, extra] = await Promise.all([
    archivosEstado(), salud(), medir(RUTAS_BASE, null, null),
    medir(validas.filter((x): x is string => x !== null), galletaValida(q.get("galleta")), texto),
  ]);
  return NextResponse.json({ ok: true, rutas: base, pedidas: extra, rechazadas: pedidas.filter((_, i) => validas[i] === null).length, salud: s, ...archivos }, { headers: NO_CACHE });
}
