import { NextResponse, type NextRequest } from "next/server";
import { ipCliente, yo } from "@/lib/cuenta";
import { leerTexto } from "@/lib/cuerpo-con-tope";
import { inversa, sugerir } from "@/lib/direcciones";
import { dentroDelTope } from "@/lib/topes";
import { ubicacion } from "@/lib/ubicacion";

/* 9m · Direcciones propias (decisión AC): autocompletar mientras se escribe ({ q, centro? }) y «Usar mi ubicación» ({ inversa: [lat, lng] }), de nuestra
   base, sin terceros. Solo lectura y sin guardar nada (el punto del GPS nunca se guarda aquí). El punto de partida para ordenar «lo más cerca primero» es
   la ciudad que la persona está viendo (o el punto que la pantalla manda, el mismo que ve en el mapa). Tope por persona o por IP: 120 por minuto (escribir
   rápido son ~3 por segundo con la espera de la pantalla).
   Seguridad · S-75 · Por POST, en el cuerpo (1 KB, con tope por partes). Guardián direccionEnElCuerpo. */
export const dynamic = "force-dynamic";
const MAX = 1024;
const NO = { headers: { "Cache-Control": "no-store" } };
const mal = (status: number) => NextResponse.json({ ok: false, items: [], item: null }, { status, ...NO });

/* Un punto [lat, lng] de números de verdad y dentro del mapa; cualquier otra cosa, null. */
function punto(v: unknown): { lat: number; lng: number } | null {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const [lat, lng] = v as unknown[];
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export async function POST(req: NextRequest) {
  const u = await yo();
  const quien = u?.id ?? (await ipCliente()) ?? "sin-ip";
  if (!(await dentroDelTope("dir", quien, 120))) return NextResponse.json({ ok: false, tope: true, items: [] }, { status: 429, ...NO });
  const t = await leerTexto(req, MAX);
  if (t === null) return mal(413);
  let b: Record<string, unknown>;
  try { const x: unknown = JSON.parse(t); if (!x || typeof x !== "object" || Array.isArray(x)) return mal(400); b = x as Record<string, unknown>; } catch { return mal(400); }
  if (b.inversa !== undefined) {
    const p = punto(b.inversa);
    if (!p) return mal(400);
    return NextResponse.json({ ok: true, item: await inversa(p.lat, p.lng) }, NO);
  }
  if (typeof b.q !== "string") return mal(400);
  const q = b.q.slice(0, 120), loc = await ubicacion(u), c = punto(b.centro);
  const t0 = Date.now();
  const items = await sugerir(q, { ...(c ?? { lat: loc.lat, lng: loc.lng }), estado: loc.c.state });
  return NextResponse.json({ ok: true, items, ms: Date.now() - t0 }, NO);
}

/* El GET no lee nada y contesta sin sugerencias; las pantallas usan el POST. */
export function GET() {
  return NextResponse.json({ ok: false, items: [], item: null }, NO);
}
