import { NextResponse } from "next/server";
import { staff } from "@/lib/admin";

/* S-73 · El equipo no baja el archivo de una persona: lo pide por Soporte y le llega a ella (lib/datos/pedido-equipo.ts, /api/datos/archivo/<id>). Esta dirección
   ya no existe: al equipo se lo dice (410); a los demás, como si nunca hubiera estado (404). No lee ni entrega nada. Guardián exportacionEnFlujo. */
export const dynamic = "force-dynamic";
const fuera = async () => new NextResponse(null, { status: (await staff()) ? 410 : 404, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });
export async function GET() { return fuera(); }
export async function POST() { return fuera(); }
