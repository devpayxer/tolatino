import { NextResponse, type NextRequest } from "next/server";
import { modoAntecedentes } from "@/lib/antecedentes-proveedor";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { simCompletarAntecedentes } from "@/lib/repartidor-papeles";

/* 9w-5 · Simulador del sandbox: «terminar en la página del proveedor». Solo existe sin proveedor real y fuera de producción; solo la persona de esa
   invitación la completa. Aquí NO se pide ningún dato (ni SSN ni fecha de nacimiento: en el proveedor real los escribe la persona en su página). El
   resultado lo elige quien prueba (?resultado=clear|consider); los eventos llegan firmados por el mismo camino que el webhook de verdad. */
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (modoAntecedentes() !== "simulador") return new NextResponse("No disponible", { status: 404 });
  if (!(await mismoOrigen())) return new NextResponse("No permitido", { status: 403 });
  const me = await yo();
  if (!me) return new NextResponse("Sin acceso", { status: 403 });
  const inv = req.nextUrl.searchParams.get("inv") ?? "", res = req.nextUrl.searchParams.get("resultado") === "consider" ? "consider" : "clear";
  const ok = await simCompletarAntecedentes(me.id, inv, res);
  return ok ? NextResponse.json({ ok: true }) : new NextResponse("Enlace no válido", { status: 400 });
}
