import { yo } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { db } from "@/lib/db";
import { accesoPuerta, resumenFecha } from "@/lib/puerta";
import { aparatoDeAhora, estadoAparato } from "@/lib/puerta-aparatos";
import { escuchar } from "@/lib/puerta-vivo";
import { escucharPanel } from "@/lib/panel-vivo";

/* 6g · GET /api/puerta/vivo — en vivo (SSE) la cabecera de la puerta: adentro, faltan, rechazados, repetidos y aforo. Lo dispara el NOTIFY
   'puerta' del trigger de ticket_scans (sin servicio nuevo). Dos formas de entrar: ?sesion= (la puerta: accesoPuerta en CADA cambio; si
   se pierde el acceso, manda «cerrada» y termina) o ?negocio=&fecha= (el Monitor del panel: miembro con «evt» y la fecha de SU evento).
   S-90 · El acceso (equipo_hoy, el mismo de todo el panel) se vuelve a mirar en cada cambio, en cuanto cambia el equipo del negocio (canal «panel», 1245) y cada 20 s.
   Respaldo del cliente: si esto se cae, la pantalla pregunta cada 5 s. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const u = await yo();
  if (!u) return new Response("", { status: 401 });
  const q = new URL(req.url).searchParams, sesion = q.get("sesion"), negocio = q.get("negocio"), fParam = q.get("fecha");
  let fecha: string | null = null, sigue: () => Promise<boolean>, equipo: string | null = null;
  if (sesion) {
    const ap = await aparatoDeAhora(), ctx = await accesoPuerta(u.id, sesion, ap);
    if (!ctx) return new Response("", { status: 403 });
    fecha = ctx.fecha; equipo = (await db().query<{ n: string }>(`select e.business_id as n from event_dates d join events e on e.id = d.event_id where d.id = $1::bigint`, [ctx.fecha])).rows[0]?.n ?? null;
    sigue = async () => !!(await accesoPuerta(u.id, sesion, ap));
  } else if (negocio && fParam && /^\d{1,18}$/.test(fParam)) {
    const a = await accesoPanel(negocio, "evt");
    if (!a || !(await db().query(`select 1 from event_dates d join events e on e.id = d.event_id where d.id = $1::bigint and e.business_id = $2`, [fParam, a.negocio.id])).rowCount) return new Response("", { status: 403 });
    // S-67 · El Monitor es de la puerta: desde un teléfono que está fuera, tampoco.
    const ap = await aparatoDeAhora();
    if ((await estadoAparato(a.negocio.id, u.id, ap)) !== "ok") return new Response("", { status: 403 });
    fecha = fParam;
    sigue = async () => (await db().query<{ si: boolean }>(`select equipo_hoy_puede($1, $2::uuid, '{evt}') and cuenta_entra($2::uuid) as si`, [a.negocio.id, u.id])).rows[0]?.si === true && (await estadoAparato(a.negocio.id, u.id, ap)) === "ok";
    equipo = a.negocio.id;
  } else return new Response("", { status: 400 });
  const f = fecha, neg = equipo;
  const enc = new TextEncoder();
  let parar = () => {}, latido: ReturnType<typeof setInterval> | null = null, t: ReturnType<typeof setTimeout> | null = null, cerrado = false;
  const stream = new ReadableStream({
    async start(ctl) {
      const mandar = (ev: string, data: unknown) => { if (!cerrado) try { ctl.enqueue(enc.encode(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`)); } catch { cerrado = true; } };
      const fin = () => { if (cerrado) return; cerrado = true; parar(); if (latido) clearInterval(latido); if (t) clearTimeout(t); try { ctl.close(); } catch { /* ya cerrado */ } };
      /* «cerrada» solo con un no de verdad. Si la base no contestó, se corta sin decir nada: la pantalla se vuelve a conectar y mientras pregunta cada 5 s. */
      const mira = async (): Promise<boolean> => {
        if (cerrado) return false;
        let si: boolean;
        try { si = await sigue(); } catch { fin(); return false; }
        if (!si) { mandar("cerrada", {}); fin(); }
        return si && !cerrado;
      };
      const enviar = async () => {
        t = null;
        if (!(await mira())) return;
        try { mandar("resumen", await resumenFecha(f)); } catch { fin(); }
      };
      req.signal.addEventListener("abort", fin);
      mandar("resumen", await resumenFecha(f));
      // Varios escaneos seguidos = un solo envío (250 ms).
      const pronto = () => { if (!t && !cerrado) t = setTimeout(() => void enviar(), 250); };
      const deja = escuchar(f, pronto), delEquipo = neg ? escucharPanel(neg, (parte) => { if (parte === null) pronto(); }).parar : () => {};
      parar = () => { deja(); delEquipo(); };
      if (cerrado || req.signal.aborted) { fin(); parar(); return; }
      latido = setInterval(() => void (async () => { if (await mira()) try { ctl.enqueue(enc.encode(": ping\n\n")); } catch { fin(); } })(), 20000);
    },
    cancel() { cerrado = true; parar(); if (latido) clearInterval(latido); if (t) clearTimeout(t); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no", connection: "keep-alive" } });
}
