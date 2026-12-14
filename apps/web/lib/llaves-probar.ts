import "server-only";
import { origenes } from "./llaves-proveedores";
import { dentroDelTope } from "./topes";
import { anotarPrueba, type TipoProveedor } from "./tiendas/llavero";

/* 23 nov · «Probar» de Integraciones › Llaves: comprueba la llave que el servidor USA HOY (la del entorno o la del llavero, por el lector) contra su
   proveedor, con la llamada de solo lectura más barata, que vive en el archivo de cada proveedor (el único que le habla):
   Stripe GET /v1/balance · Telnyx GET /v2/balance · Meta GET /{waba}?fields=id (el token y el ID juntos) · SES GET /v2/email/account (el par) · Anthropic
   GET /v1/models · Cloudflare POST purge_cache de una dirección que no existe (el token y la zona) · DoorDash Drive GET de una entrega que no existe (las tres de la llave juntas). En el sandbox va a la dirección de su simulador si el entorno la tiene (STRIPE_API_BASE, TELNYX_API_BASE, WHATSAPP_API_BASE, SES_API_BASE, ANTHROPIC_API_BASE) y,
   si no, al proveedor con la llave de PRUEBA (el llavero no deja poner una real en pruebas). El resultado se anota (store_secret_checks y la auditoría:
   tipo, huella, origen, si sirvió y un código), nunca el valor.
   Las que NO se prueban (no hay una llamada de solo lectura que las use sin mandar nada): la llave pública de Stripe, la llave
   pública de los avisos de Telnyx, el número que manda los SMS, el secreto de la app y la palabra de verificación de WhatsApp, y el tema de SNS. Se
   comprueban solas cuando llega el primer aviso firmado (y su forma, al guardarlas). */
export const SE_PRUEBA: ReadonlySet<TipoProveedor> = new Set<TipoProveedor>(["stripe_secret_key", "stripe_webhook_secret", "stripe_webhook_secret_connect", "telnyx_api_key", "whatsapp_token", "whatsapp_waba_id", "ses_access_key_id", "ses_secret_access_key", "anthropic_api_key",
  "cloudflare_purga_token", "cloudflare_zona_id", "doordash_developer_id", "doordash_key_id", "doordash_signing_secret"]);
// Los pares que se prueban con UNA llamada (cada uno es la compañera del otro).
const PARES: [TipoProveedor, TipoProveedor][] = [["whatsapp_token", "whatsapp_waba_id"], ["ses_access_key_id", "ses_secret_access_key"], ["cloudflare_purga_token", "cloudflare_zona_id"]];
// 9dd-1 · Y las tres de DoorDash Drive, que firman juntas el JWT: una sola llamada (lib/drive-proveedor.ts probarDoordash) vale para las tres.
const TRIOS: TipoProveedor[][] = [["doordash_developer_id", "doordash_key_id", "doordash_signing_secret"]];
const COMPANERA = new Map<TipoProveedor, TipoProveedor[]>([...PARES.flatMap(([a, b]) => [[a, [b]], [b, [a]]] as [TipoProveedor, TipoProveedor[]][]),
  ...TRIOS.flatMap((g) => g.map((x) => [x, g.filter((y) => y !== x)] as [TipoProveedor, TipoProveedor[]]))]);
export type ResultadoPrueba = { ok: boolean; resultado: string };
const PRUEBAS_POR_MINUTO = 6;
/* La llave que da nombre al grupo (la primera, en orden, de ella y sus compañeras): el par y el trío comparten tope. */
const grupoDe = (tipo: TipoProveedor): string => [tipo, ...(COMPANERA.get(tipo) ?? [])].sort()[0]!;

/* Cada proveedor toma SU llave del lector dentro de su propio archivo: aquí nunca pasa un valor. */
async function llamar(tipo: TipoProveedor): Promise<ResultadoPrueba> {
  switch (tipo) {
    case "stripe_secret_key": return (await import("./pagos/stripe")).probarStripe();
    // whconn · Las dos firmas de los avisos: su ENDPOINT en Stripe (existe, encendido, esta dirección, sus eventos exactos; Connect activado). La firma
    // misma, con el primer aviso (no hay lectura que use el secreto). lib/pagos/stripe-avisos.ts probarAvisos.
    case "stripe_webhook_secret": case "stripe_webhook_secret_connect": return (await import("./pagos/stripe-avisos")).probarAvisos(tipo);
    case "telnyx_api_key": return (await import("./compa/canales-proveedor")).probarTelnyx();
    case "whatsapp_token": case "whatsapp_waba_id": return (await import("./compa/canales-proveedor")).probarMeta();
    case "ses_access_key_id": case "ses_secret_access_key": return (await import("./correo/ses")).probarSes();
    case "anthropic_api_key": return (await import("./compa/modelo-claude")).probarClave();
    // Encargo s1 · El token y la zona juntos: una purga de una dirección que nunca existe (lib/borde.ts probarCloudflare).
    case "cloudflare_purga_token": case "cloudflare_zona_id": return (await import("./borde")).probarCloudflare();
    // 9dd-1 · Las tres juntas: GET de una entrega que no existe, firmado con el JWT (404 unknown_delivery_id = sirve; 401 = rechazada).
    case "doordash_developer_id": case "doordash_key_id": case "doordash_signing_secret": return (await import("./drive-proveedor")).probarDoordash();
    default: return { ok: false, resultado: "no_se_prueba" };
  }
}

export async function probarLlave(tipo: TipoProveedor, actor: string): Promise<ResultadoPrueba> {
  if (!SE_PRUEBA.has(tipo)) return { ok: false, resultado: "no_se_prueba" };
  const todos = await origenes(), o = todos.find((x) => x.tipo === tipo);
  if (!o?.origen || !o.huella) return { ok: false, resultado: "falta" };
  // 14 dic (Seguridad · S-19) · Tope compartido entre procesos: PRUEBAS_POR_MINUTO por proveedor (las que se prueban juntas cuentan como una), antes
  // de llamar y sin anotar nada. Cuida el límite de la cuenta de cada proveedor, que es el mismo que usan los cobros, los avisos y las entregas.
  if (!(await dentroDelTope("llave_probar", grupoDe(tipo), PRUEBAS_POR_MINUTO, 60))) return { ok: false, resultado: "demasiadas" };
  const r = await llamar(tipo);
  await anotarPrueba({ tipo, huella: o.huella, origen: o.origen, ok: r.ok, resultado: r.resultado, actor });
  // Las que se prueban JUNTAS (el token de WhatsApp con el ID de su cuenta; el par de SES) son una sola llamada: el resultado vale para las dos, y se
  // anota también en su compañera con SU huella. Sin esto «Lo que te toca» pedía pulsar «Probar» en cada una (visto servido el 23 nov).
  for (const par of COMPANERA.get(tipo) ?? []) {
    const oc = todos.find((x) => x.tipo === par);
    if (oc?.origen && oc.huella) await anotarPrueba({ tipo: par, huella: oc.huella, origen: oc.origen, ok: r.ok, resultado: r.resultado, actor });
  }
  // s1 · La llave de Cloudflare sirve: las direcciones que una llave mala dejó agotadas vuelven a la cola (lib/borde.ts revivirAgotadas, auditado).
  if (r.ok && (tipo === "cloudflare_purga_token" || tipo === "cloudflare_zona_id")) await (await import("./borde")).revivirAgotadas(actor, "probar");
  return r;
}
