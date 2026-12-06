import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { llamadaDisponible, pedirLlamada } from "@/lib/llamada";
import { accesoPanel } from "@/lib/panel";

/* 9w-6 · «Llamar» con número oculto (lib/llamada.ts; plan repartidor-envios-mandao.md §5.1). Con la sesión de la persona: el repartidor del tramo, quien
   pidió el Mandao, o alguien activo del negocio del Envío (?negocio=…). GET: a quién puede llamar en ese tramo (vacío = sin botón). POST: deja el intento
   de 60 s y devuelve SOLO el número de To'Latino que su teléfono marca y el PIN de ese intento (9w-12o1: se enseña junto a «Llamar»; To'Latino lo pide si
   el número con el que marca no viene verificado). Nunca el número de nadie. */
export const dynamic = "force-dynamic";
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });
/* 9w-12i3 (B3) · Con ?negocio= (o «negocio» en el cuerpo): solo quien tiene en el panel de ESE negocio «Hoy» (ord) o «Entrega» (dlv),
   o es su dueño, con su sesión. Sin eso, la llamada no sale como el negocio (lib/llamada.ts › papelDe y la base lo vuelven a mirar). */
async function delNegocio(negocio: unknown, yoId: string): Promise<string | null | false> {
  if (negocio == null || negocio === "") return null;
  if (typeof negocio !== "string") return false;
  const a = (await accesoPanel(negocio, "ord")) ?? (await accesoPanel(negocio, "dlv"));
  return a && a.yo.id === yoId ? a.negocio.id : false;
}

export async function GET(req: NextRequest) {
  const me = await yo();
  if (!me) return err(401, "Entra para llamar.", "Sign in to call.");
  const tramo = String(req.nextUrl.searchParams.get("tramo") ?? ""), negocio = await delNegocio(req.nextUrl.searchParams.get("negocio"), me.id);
  if (negocio === false) return NextResponse.json({ ok: true, a: [] });
  return NextResponse.json({ ok: true, a: await llamadaDisponible({ userId: me.id, negocio }, tramo) });
}

export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para llamar.", "Sign in to call.");
  const b = (await req.json().catch(() => null)) as { tramo?: unknown; a?: unknown; negocio?: unknown } | null;
  const negocio = await delNegocio(b?.negocio, me.id);
  if (negocio === false) return err(403, "No puedes llamar en este viaje.", "You can't call on this trip.");
  const r = await pedirLlamada({ userId: me.id, negocio }, String(b?.tramo ?? ""), String(b?.a ?? ""));
  return r.ok ? NextResponse.json({ ok: true, numero: r.numero, vence: r.vence, pin: r.pin }) : NextResponse.json({ ok: false, mensaje: r.msg }, { status: 400 });
}
