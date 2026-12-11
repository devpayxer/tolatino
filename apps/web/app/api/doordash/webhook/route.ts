import { NextResponse, type NextRequest } from "next/server";
import { leerTexto } from "@/lib/cuerpo-con-tope";
import { db } from "@/lib/db";
import { autorizacionDrive, leerWebhookDrive } from "@/lib/drive-proveedor";

/* 9dd-3 (plan docs/diseno/plan/doordash-drive.md §3) · Los avisos de DoorDash Drive. DoorDash no firma el cuerpo: manda en «Authorization» el texto que se
   escribió en su portal (Basic Auth). Orden (guardián driveWebhookConLlave):
   1. el cuerpo con tope POR PARTES (413 si pasa); 2. la llave, entera y en tiempo constante, ANTES de leer el JSON (401 sin ella o distinta; sin clave
   puesta, nada entra); 3. el aviso en su lista blanca (400 si no se lee: un estado o evento inventado no entra); 4. la entrega tiene que ser NUESTRA
   (una desconocida: 200 y nada); 5. una vez por aviso: DoorDash lo manda hasta 3 veces y sin id, así que su llave es sha256(id|evento|hora)
   (drive_events.idem_key única; el repetido no hace nada); 6. el aviso NUNCA mueve el estado: despierta la lectura de la entrega por la API
   (sincronizarDrive), que solo avanza. Del cuerpo no se guarda nada más que el evento, el id y el motivo de cancelación. */
export const dynamic = "force-dynamic";
const MAX = 64 * 1024;

export async function POST(req: NextRequest) {
  const cuerpo = await leerTexto(req, MAX);
  if (cuerpo === null) return new NextResponse("grande", { status: 413 });
  if (!(await autorizacionDrive(req.headers.get("authorization")))) return new NextResponse("llave", { status: 401 });
  let crudo: unknown;
  try { crudo = JSON.parse(cuerpo); } catch { return new NextResponse("evento", { status: 400 }); }
  const a = leerWebhookDrive(crudo);
  if (!a) return new NextResponse("evento", { status: 400 });
  const d = (await db().query<{ id: string }>(`select id::text from drive_deliveries where external_delivery_id = $1`, [a.idEntrega])).rows[0];
  if (!d) return NextResponse.json({ ok: true, desconocida: true });
  const nuevo = (await db().query(
    `insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source, body) values ('', $1::bigint, '', $2, $3, 'webhook', $4::jsonb)
     on conflict (idem_key) do nothing returning id`, [d.id, a.evento, a.llave, JSON.stringify(a.motivoCancelacion ? { cancellation_reason: a.motivoCancelacion } : {})])).rowCount;
  if (!nuevo) return NextResponse.json({ ok: true, repetido: true });
  // Un evento que no está en la lista (DoorDash suma otros): se anota y no se lee nada.
  if (a.conocido) {
    try { await (await import("@/lib/drive-despacho")).sincronizarDrive(d.id, "webhook"); } catch { /* el barrido la vuelve a leer en 5 min: el aviso ya quedó */ }
  }
  return NextResponse.json({ ok: true });
}
