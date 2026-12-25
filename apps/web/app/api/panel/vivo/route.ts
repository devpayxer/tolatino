import { yo } from "@/lib/cuenta";
import { accesoPanel, puedeParte } from "@/lib/panel";
import { escucharPanel, esperanRespuesta, panelEnVivo, PERMISO_PARTE, type ParteViva } from "@/lib/panel-vivo";
import { dentroDelTope } from "@/lib/topes";

/* A-2 · GET /api/panel/vivo?negocio=ID — el panel se entera (SSE propio, el patrón de /api/puerta/vivo). Sin sesión: 401. Con el interruptor panel.en_vivo apagado:
   404 (el panel queda como antes). Quien no es miembro activo de ese negocio (accesoPanel): 403. La vista del equipo en solo lectura tampoco se conecta: su acceso es solo
   de la página (guardián panelEquipoSoloLectura).
   Lo que manda NUNCA lleva datos, solo qué partes y cuántas cosas esperan respuesta; la pantalla vuelve a leer lo suyo por su camino de siempre:
   - «listo» {partes, esperan} al conectarse: las partes que esta persona puede ver y cuántas esperan en cada una.
   - «cambio» {partes, esperan}: las partes que cambiaron (solo las que puede ver), juntadas en 250 ms.
   Los dos pueden llevar además, solo como cuentas por parte, «calla» (lo que espera y no debe sonar) y «solos» (lo que entró ya aceptado): lib/panel-vivo.ts.
   - «cerrada» {} si perdió el acceso o cerró sesión, y «apagada» {} si se apagó el interruptor; después se corta.
   Antes de CADA envío se vuelve a comprobar el acceso y el permiso de cada parte (accesoPanel lee la sesión y el miembro otra vez). Además, cada 30 s aunque no
   haya cambios: sin cambios no sale nada, así que ese reloj solo cierra la conexión de quien ya no es del negocio; 30 s la deja abierta poco y cuesta dos consultas
   por minuto y panel. Latido con esa misma vuelta. A los 10 min se cierra y la pantalla se vuelve a conectar. Tope: 60 conexiones NUEVAS cada 10 min por persona
   (como /api/vivo y la campana). Guardián panelEnVivo. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const JUNTA_MS = 250, REVISA_MS = 30_000, DURA_MS = 10 * 60_000;
const NO = (status: number, h: Record<string, string> = {}) => new Response("", { status, headers: { "cache-control": "no-store", ...h } });

export async function GET(req: Request) {
  const u = await yo();
  if (!u) return NO(401);
  try { if (!(await panelEnVivo())) return NO(404); } catch { return NO(503); } // la base no contestó: la pantalla vuelve a intentarlo
  const negocio = new URL(req.url).searchParams.get("negocio") ?? "";
  if (!(await accesoPanel(negocio))) return NO(403);
  if (!(await dentroDelTope("panel_vivo", u.id, 60, 600))) return NO(429, { "retry-after": "20" });
  /* Qué partes puede ver AHORA esta persona: null = ya no entra. */
  let todas = "";
  const puede = async (): Promise<ParteViva[] | null> => {
    const a = await accesoPanel(negocio);
    if (!a || a.yo.id !== u.id) return null;
    todas = [...a.partes].sort().join(); // todas sus partes, no solo las que cuentan en vivo: perder Cobros o Mensajes también vuelve a pedir la pantalla
    return (Object.keys(PERMISO_PARTE) as ParteViva[]).filter((p) => puedeParte(a.partes, PERMISO_PARTE[p]));
  };
  const desde = Date.now(), enc = new TextEncoder(), cambiaron = new Set<ParteViva>();
  let parar = () => {}, revisa: ReturnType<typeof setInterval> | null = null, vence: ReturnType<typeof setTimeout> | null = null, junta: ReturnType<typeof setTimeout> | null = null;
  let cerrado = false, ocupado = false, listo = false, antes: string | null = null;
  const limpiar = () => { cerrado = true; parar(); if (revisa) clearInterval(revisa); if (vence) clearTimeout(vence); if (junta) clearTimeout(junta); };
  const stream = new ReadableStream({
    async start(ctl) {
      const fin = () => { if (cerrado) return; limpiar(); try { ctl.close(); } catch { /* ya cerrado */ } };
      const escribir = (t: string) => { if (!cerrado) try { ctl.enqueue(enc.encode(t)); } catch { fin(); } };
      const mandar = (ev: "listo" | "cambio" | "cerrada" | "apagada", data: object) => escribir(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
      /* La única puerta de salida: comprueba primero y solo entonces manda. */
      const vuelta = async (que: "listo" | "cambio" | "revisar") => {
        if (cerrado) return;
        ocupado = true;
        try {
          if (!(await panelEnVivo())) { mandar("apagada", {}); fin(); return; }
          const ve = await puede();
          if (!ve) { mandar("cerrada", {}); fin(); return; }
          // Le cambiaron el permiso con el panel abierto: se manda «listo» otra vez, y la pantalla olvida la cuenta y el sonido de lo que ya no puede ver.
          if (antes !== null && antes !== `${ve.join()}|${todas}`) que = "listo";
          antes = `${ve.join()}|${todas}`;
          if (que === "revisar") { escribir(": ping\n\n"); return; }
          const partes = que === "listo" ? ve : ve.filter((p) => cambiaron.has(p));
          cambiaron.clear();
          if (que === "cambio" && !partes.length) return;
          mandar(que, { partes, ...(await esperanRespuesta(negocio, ve, (Date.now() - desde) / 1000)) });
        } catch { fin(); /* la base no contestó: se corta sin decir nada y la pantalla se vuelve a conectar */ } finally { ocupado = false; if (cambiaron.size) pronto(); }
      };
      const pronto = () => { if (junta || cerrado || !listo) return; junta = setTimeout(() => { junta = null; if (ocupado) pronto(); else void vuelta("cambio"); }, JUNTA_MS); };
      req.signal.addEventListener("abort", fin);
      const e = escucharPanel(negocio, (p) => { for (const x of p ? [p] : Object.keys(PERMISO_PARTE) as ParteViva[]) cambiaron.add(x); pronto(); });
      parar = e.parar;
      if (req.signal.aborted) { fin(); return; }
      vence = setTimeout(fin, DURA_MS);
      await e.lista; // escuchando ANTES de contar: nada se pierde entre la cuenta y el primer aviso
      await vuelta("listo");
      listo = true;
      if (cerrado) return;
      if (cambiaron.size) pronto();
      revisa = setInterval(() => { if (!ocupado) void vuelta("revisar"); }, REVISA_MS);
    },
    cancel() { limpiar(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no", connection: "keep-alive" } });
}
