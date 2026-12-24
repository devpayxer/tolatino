import { NextResponse } from "next/server";
import { conexionFallo, conexionLink, conexionPasa } from "@/lib/link-ip";
import { salaPorLlave } from "@/lib/salud-fila";

export const dynamic = "force-dynamic";
const di = (o: object, status = 200) => NextResponse.json(o, { status, headers: { "cache-control": "no-store" } });

/* DO-4 · Lo que pide la pantalla de la sala cada 5 s: los números de ahora. Sin sesión y sin nada de nadie. Es una ruta y no una acción para que una tele
   encendida desde hace días siga funcionando después de actualizar la app. 404 = el código ya no sirve (la pantalla deja de pedir). */
export async function GET(_: Request, { params }: { params: Promise<{ llave: string }> }) {
  const [{ llave }, ip] = await Promise.all([params, conexionLink()]);
  if ((await conexionPasa(ip, false)) === "fallos") return di({ ok: false }, 429);
  const x = await salaPorLlave(llave);
  if (!x) { await conexionFallo(ip); return di({ ok: false }, 404); }
  return di({ sala: x.sala });
}
