import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { staff } from "@/lib/admin";
import { consumirCodigo, mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { ENTORNO } from "@/lib/entorno";
import { olvidarLlaves } from "@/lib/llaves-proveedores";
import { guardarTexto, llaveroListo, revisarTexto } from "@/lib/tiendas/llavero";
import { llegoPorHttps } from "@/lib/tiendas/tuberia";
import { leerTexto } from "@/lib/cuerpo-con-tope";

/* 9dd-3 · «Generar la clave de los avisos de DoorDash» (Super Admin › Sistema › Integraciones › Proveedores › DoorDash). Antes se inventaba y se pegaba a
   mano; ahora la hace el SERVIDOR (48 caracteres al azar, randomBytes) y la guarda en el llavero (doordash_webhook_auth, cifrada, con su versión, su
   rotación y su auditoría con la huella). La respuesta la trae UNA sola vez, para escribirla en el portal de DoorDash (Developer › Webhooks ›
   Authorization): DoorDash no tiene API para ponerla. Después solo se ve su huella. El mismo permiso, el mismo origen, el mismo código al teléfono
   (propósito «llavero», un uso) y, en producción, solo por HTTPS, que pegar una llave (../route.ts). Generar otra retira la anterior: los avisos de
   DoorDash se rechazan (401) hasta que se escriba la nueva en el portal. */
export const dynamic = "force-dynamic";
const H = { "cache-control": "no-store" };
const no = (msg: string, en: string, status: number) => NextResponse.json({ ok: false, msg, en }, { status, headers: H });

export async function POST(req: Request) {
  const s = await staff();
  if (!s || s.role !== "admin" || !s.puede("integ", "editar") || !(await mismoOrigen())) return no("Solo un Admin genera la clave.", "Only an Admin generates the key.", 403);
  if (ENTORNO === "produccion" && !llegoPorHttps(req)) return no("Las llaves solo se guardan por HTTPS.", "Keys are only saved over HTTPS.", 403);
  if (!llaveroListo()) return no("Falta la llave del llavero en los secretos del entorno: no se guarda nada.", "The keychain key is missing from the environment secrets: nothing is saved.", 503);
  const crudo = await leerTexto(req, 1024);
  let codigo = "";
  try { codigo = String((JSON.parse(crudo ?? "") as { codigo?: unknown }).codigo ?? "").replace(/\D/g, "").slice(0, 6); } catch { return no("No llegó el código.", "The code did not arrive.", 400); }
  const nueva = randomBytes(36).toString("base64url");
  const rev = revisarTexto("doordash_webhook_auth", nueva, ENTORNO);
  if (!rev.ok) return no(rev.msg.es, rev.msg.en, 500);
  const r = await tx(async (c) => {
    const cod = await consumirCodigo(c, s.phone, "llavero", codigo);
    if (cod !== "ok") return { error: cod };
    return guardarTexto(c, { tipo: "doordash_webhook_auth", valor: rev.valor, meta: rev.meta, actor: s.id, motivo: "Clave de los avisos de DoorDash generada por el servidor" });
  });
  if ("error" in r) return r.error === "codigo_vencido" ? no("El código venció: pide otro.", "The code expired: ask for another.", 403) : r.error === "demasiados" ? no("Demasiados intentos: pide otro código.", "Too many tries: ask for another code.", 403) : no("El código no es correcto.", "The code is not right.", 403);
  olvidarLlaves();
  // La única vez que sale: para escribirla en el portal de DoorDash. No se anota en ningún registro.
  return NextResponse.json({ ok: true, clave: rev.valor, huella: r.huella, version: r.version }, { headers: H });
}
