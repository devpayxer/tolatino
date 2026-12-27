import { NextResponse } from "next/server";
import { llaveDeSubida } from "@/lib/tiendas/llave-subida";
import { autenticar } from "@/lib/tiendas/tuberia";
import { leerCuerpo, NO_CACHE } from "../cuerpo";

/* Apps listas para tiendas, pieza A · La primera llave de subida de Android la crea el CI: pide la versión y la contraseña, y devuelve el almacén, cada
   vez con un token OIDC nuevo (autenticar(): los mismos rechazos que las demás). Solo si no hay ni hubo ninguna; nunca reemplaza una. Nunca en caché. */
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const a = await autenticar(req, "llave");
  if (!a.ok) return NextResponse.json({ ok: false, motivo: a.motivo }, { status: a.status, headers: NO_CACHE });
  const t = await leerCuerpo(req, 96 * 1024);
  if (!t) return NextResponse.json({ ok: false, msg: "El almacén es demasiado grande (64 KB)." }, { status: 413, headers: NO_CACHE });
  let b: unknown = null;
  try { b = JSON.parse(t.toString("utf8")); } catch { b = null; }
  t.fill(0);
  const r = await llaveDeSubida(a.c, b);
  return NextResponse.json(r.json, { status: r.status, headers: NO_CACHE });
}
