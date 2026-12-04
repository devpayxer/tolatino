import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { llamadaDisponible, pedirLlamada } from "@/lib/llamada";

/* 9w-6 · «Llamar» con número oculto (lib/llamada.ts; plan repartidor-envios-mandao.md §5.1). Con la sesión de la persona: el repartidor del tramo, quien
   pidió el Mandao, o alguien activo del negocio del Envío (?negocio=…). GET: a quién puede llamar en ese tramo (vacío = sin botón). POST: deja el intento
   de 60 s y devuelve SOLO el número de To'Latino que su teléfono marca. Nunca el número de nadie. */
export const dynamic = "force-dynamic";
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });

export async function GET(req: NextRequest) {
  const me = await yo();
  if (!me) return err(401, "Entra para llamar.", "Sign in to call.");
  const tramo = String(req.nextUrl.searchParams.get("tramo") ?? ""), negocio = req.nextUrl.searchParams.get("negocio");
  return NextResponse.json({ ok: true, a: await llamadaDisponible({ userId: me.id, negocio }, tramo) });
}

export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para llamar.", "Sign in to call.");
  const b = (await req.json().catch(() => null)) as { tramo?: unknown; a?: unknown; negocio?: unknown } | null;
  const r = await pedirLlamada({ userId: me.id, negocio: typeof b?.negocio === "string" ? b.negocio : null }, String(b?.tramo ?? ""), String(b?.a ?? ""));
  return r.ok ? NextResponse.json({ ok: true, numero: r.numero, vence: r.vence }) : NextResponse.json({ ok: false, mensaje: r.msg }, { status: 400 });
}
