import { NextResponse } from "next/server";
import { dispositivo, ErrorCuenta, mismoOrigen } from "@/lib/cuenta";
import { pedirRevision } from "@/lib/huella-baneo";
import { respuestaError } from "../_respuesta";

/* 24 dic (KR) · «Pedir que lo revisen»: solo con la ficha que dio el servidor a quien acaba de probar ese número con su código, en ese aparato (lib/huella-baneo.ts). El cuerpo solo trae
   el texto: la ficha dice de qué se trata. Guardián huellaDeBaneo. */
export async function POST(req: Request) {
  try {
    if (!(await mismoOrigen())) throw new ErrorCuenta("origen");
    const { ficha, texto } = (await req.json().catch(() => ({}))) as { ficha?: string; texto?: string };
    const r = await pedirRevision(String(ficha ?? ""), await dispositivo(false), String(texto ?? ""));
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, mensaje: r.msg }, { status: 400 });
  } catch (e) {
    return respuestaError(e);
  }
}
