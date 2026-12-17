import { yo } from "@/lib/cuenta";
import { enComunidad } from "@/lib/comunidad";
import { accesoVivo, alReconectarComunidad, escucharComunidad, type AvisoCom } from "@/lib/comunidad-vivo";
import { dentroDelTope } from "@/lib/topes";
import { ubicacion } from "@/lib/ubicacion";

/* 16 dic (mandato «Comunidad») · GET /api/comunidad/vivo?ciudad=ID&post=ID — la Comunidad en vivo (SSE propio, como /api/vivo; guardián
   comunidadEnVivo). Pide lo mismo que ver la Comunidad: sesión y la bienvenida hecha (18 años o más); el invitado ve solo el resumen, así que
   el canal no le da nada (404, igual para todos).
   - ?ciudad: el muro, solo el de la ciudad que el servidor dice que la persona está viendo (la cookie de lib/ubicacion.ts); otra: 404.
   - ?post: el hilo, con la misma regla de acceso que el hilo (accesoVivo); si no la puede ver: 404.
   Cada aviso dice solo QUÉ cambió («com» con k = pub | cm | voto: ids, el tipo, qué pasó y las cifras públicas de votos); NUNCA el texto ni quién:
   la pantalla trae lo nuevo por su camino de siempre, que vuelve a revisar el acceso. Lo de personas con bloqueo o silencio no se reparte.
   17 dic · El muro (?ciudad) también recibe, SOLO de publicaciones de esa ciudad: «voto» de la publicación (nunca de un comentario) y «n» (la
   cantidad de comentarios: publicación y cifra, nunca el comentario). No le llega si quien publicó o quien comentó tiene un bloqueo o silencio con
   la persona, ni de una publicación que marcó «ya no lo ves».
   Latido cada 20 s; a los 10 min se cierra y la pantalla se vuelve a conectar. Tope: 60 conexiones NUEVAS cada
   10 min por persona, en el tope compartido; como cada una dura como mucho 10 min, nunca hay más de 12 abiertas a la vez. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO = () => new Response("", { status: 404, headers: { "cache-control": "no-store" } });
const CIUDAD = /^[a-z0-9-]{1,40}$/, POST = /^\d{1,18}$/;

/* Lo que sale al navegador: una lista cerrada de campos por tipo (nunca el autor). */
function publico(x: AvisoCom) {
  if (x.k === "pub") return { k: x.k, p: x.p, t: x.t };
  if (x.k === "cm") return { k: x.k, p: x.p, c: x.c, r: x.r, e: x.e };
  if (x.k === "n") return { k: x.k, p: x.p, n: x.n };
  return { k: x.k, p: x.p, c: x.c, u: x.u, d: x.d, s: x.s };
}

export async function GET(req: Request) {
  const u = await yo();
  if (!u) return NO();
  if (!(await enComunidad(u.id)).ok) return NO();
  if (!(await dentroDelTope("com_vivo", u.id, 60, 600))) return new Response("", { status: 429, headers: { "cache-control": "no-store", "retry-after": "20" } });
  const q = new URL(req.url).searchParams, ciudad = q.get("ciudad"), post = q.get("post");
  if ((!ciudad && !post) || (ciudad && !CIUDAD.test(ciudad)) || (post && !POST.test(post))) return NO();
  if (ciudad && ciudad !== (await ubicacion(u)).c.id) return NO();
  const acc = await accesoVivo(u.id, post);
  if (!acc) return NO();
  const enc = new TextEncoder();
  let paradas: (() => void)[] = [], latido: ReturnType<typeof setInterval> | null = null, vence: ReturnType<typeof setTimeout> | null = null, cerrado = false;
  const parar = () => { for (const p of paradas) p(); paradas = []; if (latido) clearInterval(latido); if (vence) clearTimeout(vence); };
  const stream = new ReadableStream({
    start(ctl) {
      const fin = () => { if (cerrado) return; cerrado = true; parar(); try { ctl.close(); } catch { /* ya cerrado */ } };
      const mandar = (x: AvisoCom) => {
        if (cerrado || (x.a && acc.ocultos.has(x.a)) || ((x.k === "cm" || x.k === "n") && x.pa && acc.ocultos.has(x.pa)) || acc.ocultosPub.has(x.p)
          || ((x.k === "cm" || x.k === "voto") && x.c && acc.ocultosCm.has(x.c)) || (x.k === "cm" && x.r && acc.ocultosCm.has(x.r))) return;
        try { ctl.enqueue(enc.encode(`event: com\ndata: ${JSON.stringify(publico(x))}\n\n`)); } catch { fin(); }
      };
      // El muro: solo lo de su ciudad; de lo que ya está en pantalla, los votos de la publicación y la cantidad de comentarios.
      if (ciudad) paradas.push(escucharComunidad(`c:${ciudad}`, (x) => { if (x.ci === ciudad && (x.k === "pub" || x.k === "n" || (x.k === "voto" && x.c === null))) mandar(x); }));
      if (post) paradas.push(escucharComunidad(`p:${post}`, (x) => { if ((x.k === "cm" || x.k === "voto") && x.p === post) mandar(x); }));
      ctl.enqueue(enc.encode(`event: listo\ndata: {}\n\n`));
      paradas.push(alReconectarComunidad(() => { if (!cerrado) try { ctl.enqueue(enc.encode(`event: listo\ndata: {}\n\n`)); } catch { fin(); } }));
      latido = setInterval(() => { if (!cerrado) try { ctl.enqueue(enc.encode(": ping\n\n")); } catch { fin(); } }, 20000);
      vence = setTimeout(fin, 10 * 60 * 1000);
      req.signal.addEventListener("abort", fin);
    },
    cancel() { cerrado = true; parar(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no", connection: "keep-alive" } });
}
