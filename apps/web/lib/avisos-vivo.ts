import "server-only";
import { AsyncResource } from "node:async_hooks";
import { Client } from "pg";

/* 18 dic · La campana en vivo (SSE propio, el mismo patrón que lib/mensajes-vivo.ts): UNA conexión por proceso hace LISTEN 'avisos' (el disparador
   notifications_vivo de 0483 avisa con lo MÍNIMO: el id de la persona a la que le llegó un aviso o le cambió lo leído o visto; nunca el texto) y reparte
   a los SSE abiertos (/api/avisos/vivo) de esa persona, que vuelven a contar en el servidor. Si la conexión se cae, se vuelve a conectar sola. */
type Cb = () => void;
const subs = new Map<string, Set<Cb>>();
let cliente: Client | null = null, conectando: Promise<void> | null = null, espera = 1000;
const ID = /^[0-9a-f-]{36}$/;

async function conectar(): Promise<void> {
  if (cliente || conectando || process.env.NEXT_PHASE === "phase-production-build") return conectando ?? undefined;
  conectando = (async () => {
    try {
      const c = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000, keepAlive: true });
      c.on("notification", (m) => {
        if (m.channel !== "avisos" || !ID.test(m.payload ?? "")) return;
        for (const f of subs.get(m.payload!) ?? []) { try { f(); } catch { /* una campana cerrada no rompe a las demás */ } }
      });
      const caer = () => { if (cliente !== c) return; cliente = null; c.end().catch(() => undefined); if (subs.size) setTimeout(() => void conectar(), espera = Math.min(espera * 2, 30000)); };
      c.on("error", caer); c.on("end", caer);
      await c.connect();
      await c.query("listen avisos");
      cliente = c; espera = 1000;
      (c as unknown as { connection?: { stream?: { unref?: () => void } } }).connection?.stream?.unref?.();
    } catch {
      if (subs.size) setTimeout(() => void conectar(), espera = Math.min(espera * 2, 30000));
    } finally { conectando = null; }
  })();
  return conectando;
}

/* Escuchar los avisos de una persona; devuelve cómo dejar de escuchar. */
export function escucharAvisos(userId: string, cb: Cb): () => void {
  const f: Cb = AsyncResource.bind(cb); // S-28 · en el contexto de la petición que escucha
  let s = subs.get(userId);
  if (!s) subs.set(userId, (s = new Set()));
  s.add(f);
  void conectar();
  return () => { const x = subs.get(userId); if (!x) return; x.delete(f); if (!x.size) subs.delete(userId); };
}
