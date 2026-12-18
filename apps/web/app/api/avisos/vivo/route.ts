import { noLeidos } from "@/lib/avisos";
import { escucharAvisos } from "@/lib/avisos-vivo";
import { yo } from "@/lib/cuenta";
import { dentroDelTope } from "@/lib/topes";

/* 18 dic · GET /api/avisos/vivo — la campana en vivo (SSE propio, el patrón de /api/vivo). Solo con sesión y solo lo de la PROPIA persona: cada vez que le
   llega un aviso o cambia lo leído o visto, el servidor vuelve a contar (noLeidos: con bloqueos y lo oculto fuera) y manda «n» con el número; NUNCA el
   texto ni de quién es. Los avisos se juntan 400 ms (marcar todo leído = una cuenta). Al conectarse manda el número de ese momento. Latido cada 20 s; a
   los 10 min se cierra y la campana se vuelve a conectar. Tope: 60 conexiones NUEVAS cada 10 min por persona (como /api/vivo). Sin sesión: 404. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO = () => new Response("", { status: 404, headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const u = await yo();
  if (!u) return NO();
  if (!(await dentroDelTope("avisos_vivo", u.id, 60, 600))) return new Response("", { status: 429, headers: { "cache-control": "no-store", "retry-after": "20" } });
  const enc = new TextEncoder();
  let parar: (() => void) | null = null, latido: ReturnType<typeof setInterval> | null = null, vence: ReturnType<typeof setTimeout> | null = null, junta: ReturnType<typeof setTimeout> | null = null, cerrado = false;
  const stream = new ReadableStream({
    start(ctl) {
      const fin = () => { if (cerrado) return; cerrado = true; parar?.(); if (latido) clearInterval(latido); if (vence) clearTimeout(vence); if (junta) clearTimeout(junta); try { ctl.close(); } catch { /* ya cerrado */ } };
      const contar = async () => {
        junta = null;
        if (cerrado) return;
        const n = await noLeidos(u.id).catch(() => null);
        if (n == null || cerrado) return;
        try { ctl.enqueue(enc.encode(`event: n\ndata: ${JSON.stringify({ n })}\n\n`)); } catch { fin(); }
      };
      parar = escucharAvisos(u.id, () => { if (!junta && !cerrado) junta = setTimeout(() => void contar(), 400); });
      void contar();
      latido = setInterval(() => { if (!cerrado) try { ctl.enqueue(enc.encode(": ping\n\n")); } catch { fin(); } }, 20000);
      vence = setTimeout(fin, 10 * 60 * 1000);
      req.signal.addEventListener("abort", fin);
    },
    cancel() { cerrado = true; parar?.(); if (latido) clearInterval(latido); if (vence) clearTimeout(vence); if (junta) clearTimeout(junta); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no", connection: "keep-alive" } });
}
