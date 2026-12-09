import { NextResponse } from "next/server";
import { staff } from "@/lib/admin";
import { consumirCodigo, mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { ENTORNO } from "@/lib/entorno";
import { conectarAvisos, revisarAntes, type ResultadoConectar } from "@/lib/pagos/stripe-avisos";
import { llaveroListo } from "@/lib/tiendas/llavero";
import { llegoPorHttps } from "@/lib/tiendas/tuberia";
import { leerTexto } from "@/lib/cuerpo-con-tope";

/* whconn · «Conectar los avisos de Stripe» (Super Admin › Sistema › Integraciones › Proveedores › Stripe): el mismo permiso, el mismo origen, el mismo
   código al teléfono (propósito «llavero», un uso) y, en producción, solo por HTTPS, que pegar una llave (../route.ts). El servidor crea o reusa los dos
   endpoints y guarda sus secretos en el llavero (lib/pagos/stripe-avisos.ts conectarAvisos); la respuesta dice qué hizo con cada uno, nunca un secreto.
   Revisión de whconn · Lo que se sabe sin Stripe (falta la llave secreta, llave de otro entorno, sin TOLATINO_URL, una firma que viene del entorno del
   servidor) se mira ANTES de gastar el código: un «no» no le cuesta al Admin pedir otro. Guardián webhookConnectConSuSecreto. */
export const dynamic = "force-dynamic";
const H = { "cache-control": "no-store" };
const no = (msg: string, en: string, status: number) => NextResponse.json({ ok: false, msg, en }, { status, headers: H });

export async function POST(req: Request) {
  const s = await staff();
  if (!s || s.role !== "admin" || !s.puede("integ", "editar") || !(await mismoOrigen())) return no("Solo un Admin conecta los avisos.", "Only an Admin connects the notices.", 403);
  if (ENTORNO === "produccion" && !llegoPorHttps(req)) return no("Las llaves solo se guardan por HTTPS.", "Keys are only saved over HTTPS.", 403);
  if (!llaveroListo()) return no("Falta la llave del llavero en los secretos del entorno: no se guarda nada.", "The keychain key is missing from the environment secrets: nothing is saved.", 503);
  const crudo = await leerTexto(req, 1024);
  let codigo = "";
  try { codigo = String((JSON.parse(crudo ?? "") as { codigo?: unknown }).codigo ?? "").replace(/\D/g, "").slice(0, 6); } catch { return no("No llegó el código.", "The code did not arrive.", 400); }
  const antes = await revisarAntes();
  if (antes) return negado({ ok: false, ...antes });
  const cod = await tx((c) => consumirCodigo(c, s.phone, "llavero", codigo));
  if (cod !== "ok") return cod === "codigo_vencido" ? no("El código venció: pide otro.", "The code expired: ask for another.", 403) : cod === "demasiados" ? no("Demasiados intentos: pide otro código.", "Too many tries: ask for another code.", 403) : no("El código no es correcto.", "The code is not right.", 403);
  const r = await conectarAvisos(s.id);
  if (!r.ok) return negado(r);
  return NextResponse.json({ ok: true, pasos: r.pasos.map((p) => ({ tipo: p.tipo, accion: p.accion })), apagados: r.apagados, connect: r.connect }, { headers: H });
}

function negado(r: Extract<ResultadoConectar, { ok: false }>) {
  const env = (r.detalle ?? "").split(","), cual = env.length > 1 ? ["las dos firmas de los avisos vienen", "both notice signing secrets come"]
    : env[0] === "stripe_webhook_secret_connect" ? ["la firma de los avisos de las cuentas conectadas viene", "the connected accounts notice signing secret comes"]
    : ["la firma de los avisos de la plataforma viene", "the platform notice signing secret comes"];
  const m: Record<string, [string, string, number]> = {
    falta_llave: ["Primero pon la llave secreta de Stripe.", "Set the Stripe secret key first.", 409],
    llave_de_otro_entorno: [ENTORNO === "produccion" ? "La llave secreta que usa el servidor es de PRUEBA: en producción va la real." : "La llave secreta que usa el servidor es REAL: en el sandbox va la de prueba.",
      ENTORNO === "produccion" ? "The secret key the server uses is a TEST key: production needs the live one." : "The secret key the server uses is LIVE: the sandbox needs the test one.", 409],
    sin_servidor: ["El servidor no sabe su propia dirección pública (TOLATINO_URL, https): no hay a dónde mandar los avisos.", "The server does not know its own public address (TOLATINO_URL, https): there is nowhere to send the notices.", 409],
    firma_del_entorno: [`No se conectó nada: ${cual[0]} del entorno del servidor (sus secretos), y un endpoint nuevo quedaría tapado por ella. Quítala de ahí para que la maneje el llavero, o déjala como está: los avisos siguen funcionando con ella.`,
      `Nothing was connected: ${cual[1]} from the server environment (its secrets), and a new endpoint would be hidden behind it. Remove it from there so the keychain manages it, or leave it as it is: notices keep working with it.`, 409],
    stripe: [`Stripe no lo aceptó (${r.detalle ?? "error"}). Lo que ya quedó hecho se guardó; vuelve a tocar y sigue desde ahí.`, `Stripe did not accept it (${r.detalle ?? "error"}). What was already done is saved; tap again and it picks up from there.`, 502],
  };
  const [es, en, st] = m[r.error]!;
  return no(es, en, st);
}
