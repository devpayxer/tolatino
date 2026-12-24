import { NextResponse } from "next/server";
import { salaPorLlave } from "@/lib/salud-fila";

export const dynamic = "force-dynamic";

/* DO-4 · Lo que pide la pantalla de la sala cada 5 s: los números de ahora. Sin sesión y sin nada de nadie. Es una ruta y no una acción para que una tele
   encendida desde hace días siga funcionando después de actualizar la app. 404 = ese código no abre. */
export async function GET(_: Request, { params }: { params: Promise<{ llave: string }> }) {
  const x = await salaPorLlave((await params).llave);
  return NextResponse.json(x ?? { ok: false }, { status: x ? 200 : 404, headers: { "cache-control": "no-store" } });
}
