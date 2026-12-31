import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { accesoPanel } from "@/lib/panel";
import { casoVecino, datosSoporte, horario } from "@/lib/soporte";
import { estadoVecino } from "@/lib/compa/hoja";
import { TEMAS_NEGOCIO, TEMAS_VECINO, type Tema } from "@/lib/soporte-comun";
import { zonaDeNegocio, zonaDePersona } from "@/lib/zona-servidor";
import { Soporte } from "./Soporte";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { audienciasDe, listaAyuda, temasAyuda } from "@/lib/compa/ayuda-indice";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { PREGUNTAN } from "../ayuda/limpio/preguntan";
import { SinAccesoNuevo, SoporteNuevo } from "./limpio/Puerta";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Soporte · To'Latino", "Support · To'Latino");

/* 7b · APP-SOPORTE (`To'Latino Soporte.dc.html` tal cual): Escríbenos, TO'LATINO ESTÁ REVISANDO (las ayudas escaladas), TUS CASOS, CASO NUEVO
   y el caso con su hilo. ?caso=TK-… abre un caso · ?nuevo=1&tema=…&op=…&otro=TK-… abre el formulario (con «Abrir otro caso» enlazado) ·
   ?negocio={id} = el mismo Soporte con el negocio como contexto (Panel › Más › Ayuda y Soporte; hueco #8). Sin sesión se puede escribir:
   «Entrar y enviar» guarda el borrador en el teléfono y vuelve aquí. Un caso ajeno no existe (el servidor lo busca con la sesión). */
export default async function Page({ searchParams }: { searchParams: Promise<{ caso?: string; nuevo?: string; tema?: string; op?: string; otro?: string; negocio?: string }> }) {
  const [sp, lang, u] = await Promise.all([searchParams, idioma(), yo().catch(() => null)]);
  const es = lang === "es";
  let negocio: { id: string; name: string } | null = null;
  if (sp.negocio) {
    const a = u ? await accesoPanel(String(sp.negocio)) : null;
    if (!a) {
      if (await clienteLimpio()) return <SinAccesoNuevo es={es} />;
      return (
        <main className="mx-auto flex min-h-[60dvh] max-w-[480px] flex-col justify-center gap-2 px-5">
          <span className="font-mono text-[10px] font-extrabold tracking-[0.12em] text-text-muted">{es ? "SIN ACCESO" : "NO ACCESS"}</span>
          <h1 className="font-display text-[24px] font-extrabold tracking-[-0.04em]">{es ? "Sin acceso a este negocio" : "No access to this business"}</h1>
          <p className="text-[13.5px] text-text-2">{es ? "El Soporte de un negocio lo abre quien es parte de su equipo." : "A business's Support is for its team."}</p>
        </main>
      );
    }
    negocio = { id: a.negocio.id, name: a.negocio.name };
  }
  const q = { userId: u?.id ?? "", negocio: negocio?.id ?? null };
  const [datos, caso, h, compa, tz] = await Promise.all([
    u ? datosSoporte(q) : Promise.resolve(null),
    u && sp.caso ? casoVecino(q, String(sp.caso)) : Promise.resolve(null),
    horario(),
    // 7d · «El Compa te ayuda al instante» → «Pregúntale al Compa» (vecinos; el panel no). Apagado o si falla: «Escríbenos» como siempre.
    negocio ? Promise.resolve(false) : estadoVecino(u?.id ?? null).then((e) => e.encendido).catch(() => false),
    negocio ? zonaDeNegocio(negocio.id) : zonaDePersona(u?.id),
  ]);
  const temas: Tema[] = negocio ? TEMAS_NEGOCIO : TEMAS_VECINO;
  const pre = sp.nuevo ? { tema: temas.includes(sp.tema as Tema) ? (sp.tema as Tema) : null, op: sp.op ? String(sp.op).slice(0, 20) : null, otro: sp.otro ? String(sp.otro).slice(0, 20) : null } : null;
  if (await clienteLimpio()) {
    const caras = u && !negocio ? await import("@/lib/mi-cuenta").then((M) => M.carasDeOps(u.id, (datos?.ops ?? []).slice(0, 4).map((o) => o.num))).catch(() => ({})) : {};
    const aud = negocio ? [] : await audienciasDe(u?.id ?? null).catch(() => []), [ayuda, lista] = aud.length ? await Promise.all([temasAyuda(aud).catch(() => []), listaAyuda(aud, lang, null).catch(() => [])]) : [[], []];
    return <SoporteNuevo es={es} conSesion={!!u} negocio={negocio} temas={temas} casos={datos?.casos ?? []} ops={datos?.ops ?? []} revs={datos?.revs ?? []} horario={h}
      caso={caso} casoPedido={sp.caso ? String(sp.caso).slice(0, 20) : null} pre={pre} compa={compa} tz={tz}
      extra={{ caras, preguntan: PREGUNTAN.slice(0, 4).filter((z) => lista.some((x) => x.slug === z.slug)), temasAyuda: ayuda.map((x) => ({ key: x.key, label: x.label, icon: x.icon, n: x.n })), dib: { compa: compa ? <DibujoCliente k="k-compa" n={72} /> : <IconoCliente k="k-msj" n={72} />, vacio: <IconoCliente k="k-gente" n={120} /> } }} />;
  }
  return <Soporte es={es} conSesion={!!u} negocio={negocio} temas={temas} casos={datos?.casos ?? []} ops={datos?.ops ?? []} revs={datos?.revs ?? []} horario={h}
    caso={caso} casoPedido={sp.caso ? String(sp.caso).slice(0, 20) : null} pre={pre} compa={compa} tz={tz} />;
}
