import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { simularLlamada } from "@/lib/llamada";
import { modoVoz } from "@/lib/voz-proveedor";

/* 9w-6 · Simulador del sandbox: «marcar» el número de To'Latino desde el teléfono de MI cuenta, como lo haría Telnyx (eventos firmados por el mismo camino
   que el webhook de verdad). Solo existe con el simulador (sin Telnyx y fuera de producción). Quien prueba elige si la otra parte contesta y cuántos
   segundos dura. No devuelve ningún número: el resultado, el estado, los segundos y el costo. */
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (modoVoz() !== "simulador") return new NextResponse("No disponible", { status: 404 });
  if (!(await mismoOrigen())) return new NextResponse("No permitido", { status: 403 });
  const me = await yo();
  if (!me) return new NextResponse("Sin acceso", { status: 403 });
  const contesta = req.nextUrl.searchParams.get("contesta") !== "no", segundos = Number(req.nextUrl.searchParams.get("segundos") ?? 42);
  const r = await simularLlamada(me.phone, { contesta, segundos: Number.isFinite(segundos) ? segundos : 42 });
  return r ? NextResponse.json({ ok: true, ...r }) : new NextResponse("No disponible", { status: 404 });
}
