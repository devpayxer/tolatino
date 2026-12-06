import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { simularLlamada } from "@/lib/llamada";
import { modoVoz } from "@/lib/voz-proveedor";

/* 9w-6 · Simulador del sandbox: «marcar» el número de To'Latino desde el teléfono de MI cuenta, como lo haría Telnyx (eventos firmados por el mismo camino
   que el webhook de verdad). Solo existe con el simulador (sin Telnyx y fuera de producción). Quien prueba elige si la otra parte contesta y cuántos
   segundos dura, y (9w-12o1) qué dice la red del número (?atestacion=A|B|C|ninguna; «A» de fábrica) y qué PIN marca (?pin=47,12: uno por intento).
   No devuelve ningún número: el resultado, el estado, los segundos, el costo y cuántas veces se pidió el PIN. */
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (modoVoz() !== "simulador") return new NextResponse("No disponible", { status: 404 });
  if (!(await mismoOrigen())) return new NextResponse("No permitido", { status: 403 });
  const me = await yo();
  if (!me) return new NextResponse("Sin acceso", { status: 403 });
  const contesta = req.nextUrl.searchParams.get("contesta") !== "no", segundos = Number(req.nextUrl.searchParams.get("segundos") ?? 42);
  const q = req.nextUrl.searchParams.get("atestacion"), atestacion = q === "B" || q === "C" ? q : q === "ninguna" ? null : "A";
  const pin = (req.nextUrl.searchParams.get("pin") ?? "").split(",").filter((x) => /^\d{0,4}$/.test(x)).slice(0, 5);
  const r = await simularLlamada(me.phone, { contesta, segundos: Number.isFinite(segundos) ? segundos : 42, atestacion, pin: req.nextUrl.searchParams.has("pin") ? pin : [] });
  return r ? NextResponse.json({ ok: true, ...r }) : new NextResponse("No disponible", { status: 404 });
}
