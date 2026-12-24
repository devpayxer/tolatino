"use client";
/* 9j · Super Admin › Sistema › Salud (prototipo secSys «health»: kpis + filas por servicio + mantenimiento; lib/sistema/salud.ts). Lee el sandbox en
   el sandbox. Mantenimiento programado: se programa con su aviso ES/EN y se cancela con motivo (nunca se edita). Compuesto con PanelBloques. */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { DatosSalud, Servicio } from "@/lib/sistema/salud";
import { mantenimientoCancelar, mantenimientoProgramar } from "./acciones-sistema";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { PestanasSistema } from "./sistema/Pestanas";
import { cuandoL, par, selectorIdioma, type L } from "./TextosComun";

export function SistemaSalud({ d, l, editar }: { d: DatosSalud; l: L; editar: boolean }) {
  const { E2 } = par(l), cuando = cuandoL(l), router = useRouter(), w = useAncho(), desk = w >= 1024;
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const [desde, setDesde] = useState(""), [hasta, setHasta] = useState(""), [es, setEs] = useState("Estamos haciendo un cambio. Volvemos en unos minutos."), [en, setEn] = useState("We are making a change. Back in a few minutes.");
  const est = useRef({ desde, hasta, es, en }); est.current = { desde, hasta, es, en };
  const SERV: Record<Servicio, [string, string]> = {
    base: [E2("Base de datos", "Database"), "folder"], barrido: [E2("Trabajos del barrido (cada minuto)", "Sweep jobs (every minute)"), "clock"], push: [E2("Cola de los avisos push", "Push notification queue"), "bell"],
    disco: [E2("Disco del servidor", "Server disk"), "grid"], errores: [E2("Errores (web, apps y servidor)", "Errors (web, apps and server)"), "warning"],
  };
  const hecho = (m: string) => { setToast(m); setConf(null); refrescar(router); };
  const res = (r: { ok: boolean; msg: { es: string; en: string } }) => (r.ok ? { ok: true as const, mensaje: E2(r.msg.es, r.msg.en) } : { ok: false as const, mensaje: E2(r.msg.es, r.msg.en) });
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} />
      <Toast t={toast} desk={desk} />
    </div>);

  const malos = d.servicios.filter((s) => s.ok === false).length;
  const B: Bloque[] = [
    { type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("DISPONIBILIDAD", "UPTIME"), v: d.disponibilidad == null ? "—" : `${d.disponibilidad} %`, s: E2("la base, últimos 30 días", "the database, last 30 days"), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
      { k: "P95", v: d.p95 == null ? "—" : `${Math.round(d.p95)} ms`, s: E2("la base, 24 h", "the database, 24 h") },
      { k: E2("ERRORES 24 H", "ERRORS 24 H"), v: String(d.errores.web + d.errores.apps + d.errores.servidor), s: E2(`${d.errores.servidor} del servidor · ${d.errores.web} web · ${d.errores.apps} apps`, `${d.errores.servidor} server · ${d.errores.web} web · ${d.errores.apps} apps`) },
      { k: E2("TRABAJOS CON ERROR", "JOBS WITH ERRORS"), v: String(d.trabajosConError.length), s: E2("del barrido", "of the sweep") },
    ] },
  ];
  if (malos) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(`${malos} ${malos === 1 ? "servicio para revisar" : "servicios para revisar"}.`, `${malos} ${malos === 1 ? "service to check" : "services to check"}.`) });
  B.push({ type: "rows", k: E2("SERVICIOS · LO ÚLTIMO QUE MIDIÓ EL BARRIDO (CADA 5 MIN)", "SERVICES · LATEST SWEEP MEASUREMENT (EVERY 5 MIN)"), cols: desk ? "repeat(auto-fill,minmax(320px,1fr))" : undefined, items: d.servicios.map((s) => ({
    key: s.service, icon: s.ok === false ? "warning" : s.ok ? "check" : "clock", ibg: s.ok === false ? "rgba(138,90,0,.12)" : "rgba(0,168,143,.12)", t: SERV[s.service][0],
    s: s.at ? `${s.detail ?? ""} · ${cuando(s.at)}${s.caidas24 ? ` · ${s.caidas24} ${E2("fallos en 24 h", "failures in 24 h")}` : ""}` : E2("Todavía sin medir: el barrido lo mide cada 5 minutos.", "Not measured yet: the sweep measures it every 5 minutes."),
    tag: s.ok == null ? E2("SIN DATOS", "NO DATA") : s.ok ? E2("BIEN", "HEALTHY") : E2("REVISAR", "CHECK"), tone: s.ok == null ? "neutral" : s.ok ? "signal" : "danger" })) });
  // 22 nov · La escucha de los cambios de este proceso (NOTIFY tl_config y ciudades; una por proceso, lib/cambios-config.ts). Viva: lo que se cambia en el
  // Super Admin se ve al momento. Caída: tarda hasta que vence la copia (15 s; 60 s las ciudades) mientras se reconecta cada 5 s.
  const ce = d.escucha;
  B.push({ type: "rows", k: E2("CAMBIOS AL INSTANTE · ESTE PROCESO", "INSTANT CHANGES · THIS PROCESS"), items: [{ key: "escucha", icon: ce.viva ? "check" : "warning",
    ibg: ce.viva ? "rgba(0,168,143,.12)" : "rgba(138,90,0,.12)", t: E2("Escucha de los cambios de Configuración", "Settings change listener"),
    s: ce.viva && ce.desde
      ? `${E2("Viva desde", "Live since")} ${cuando(ce.desde)} · ${ce.ultimoAviso ? `${E2("último aviso", "last notice")} ${cuando(ce.ultimoAviso)} · ${ce.avisos} ${E2("avisos", "notices")}` : E2("sin avisos todavía", "no notices yet")}${ce.caidas ? ` · ${ce.caidas} ${E2("caídas", "drops")}` : ""}`
      : E2("Sin escucha: un cambio tarda hasta 15 s en verse (60 s las ciudades). Se vuelve a conectar cada 5 s.", "Not listening: a change takes up to 15 s to show (60 s for cities). It reconnects every 5 s."),
    tag: ce.viva ? E2("VIVA", "LIVE") : E2("REVISAR", "CHECK"), tone: ce.viva ? "signal" : "danger" }] });
  // 23 nov · Las subidas de fotos de este proceso (lib/subida.ts conFotoSubida; el tope se cambia en Configuración › Apps). REVISAR si se rechazó alguna
  // (sin lugar o sin turno a tiempo) en los últimos 10 minutos: alguien vio «Prueba en un momento.»; si se repite, subir el tope o mirar la carga.
  const su = d.subidas, rechSu = su.rechazos10 > 0;
  B.push({ type: "rows", k: E2("SUBIDAS DE FOTOS · ESTE PROCESO", "PHOTO UPLOADS · THIS PROCESS"), items: [{ key: "subidas", icon: rechSu ? "warning" : "check",
    ibg: rechSu ? "rgba(138,90,0,.12)" : "rgba(0,168,143,.12)", t: E2(`Fotos que se suben · ${su.enCurso} preparándose · ${su.enEspera} en espera`, `Photo uploads · ${su.enCurso} processing · ${su.enEspera} waiting`),
    s: `${su.llegando ? `${su.llegando} ${E2("llegando", "arriving")} · ` : ""}${E2(`Tope: ${su.tope.aLaVez} a la vez, ${su.tope.dentro} de lugar, espera ${su.tope.esperaS} s`, `Cap: ${su.tope.aLaVez} at once, room for ${su.tope.dentro}, ${su.tope.esperaS} s wait`)}${su.tope.deConfig ? "" : E2(" (de fábrica: Configuración no respondió)", " (default: Settings did not respond)")} · ${E2(`${su.rechazos10} rechazadas en 10 min · ${su.rechazosHora} en la última hora`, `${su.rechazos10} rejected in 10 min · ${su.rechazosHora} in the last hour`)}${su.ultimoRechazo ? ` · ${E2("la última", "last one")} ${cuando(su.ultimoRechazo)}` : ""} · ${E2("Revisar si hubo rechazos en los últimos 10 minutos. Solo este proceso del servidor.", "Check if any were rejected in the last 10 minutes. This server process only.")}`,
    tag: rechSu ? E2("REVISAR", "CHECK") : E2("BIEN", "HEALTHY"), tone: rechSu ? "danger" : "signal", onClick: () => router.push("/admin/sistema/configuracion"), chev: true }] });
  // 29 nov (0250) · El barrido de huérfanas del almacén de fotos (lib/almacen-huerfanas.ts): lo que sacó (archivos de fotos borradas o purgadas que
  // quedaron en el almacén), lo que ninguna fila explica (no se borra; se avisó a los Admins una vez por pasada) y la última vuelta. Solo cifras y llaves
  // del almacén (un uuid): nunca una persona. El tope y la edad mínima, en Configuración › Retención.
  const hu = d.huerfanas, sinEx = hu.sinExplicar > 0, loc = l === "en" ? "en-US" : "es-US";
  const mb = (b: number) => (b < 1048576 ? `${Math.round(b / 1024).toLocaleString(loc)} KB` : `${(b / 1048576).toLocaleString(loc, { maximumFractionDigits: 1 })} MB`);
  const nRev = (n: number) => E2(`${n} ${n === 1 ? "revisado" : "revisados"}`, `${n} checked`), nSac = (n: number) => E2(`${n} ${n === 1 ? "sacado" : "sacados"}`, `${n} removed`);
  const MOT_H: Record<string, string> = { sin_fila: E2("ninguna fila con su nombre", "no row with its name"), otra_llave: E2("su fila vive pero apunta a otro archivo", "its row is live but points to another file"),
    no_es_foto: E2("el nombre no es el de una foto", "the name is not a photo’s"),
    oculta_sin_copia: E2("una foto oculta por la revisión sigue en lo público y no está su copia privada", "a photo hidden by review is still public and its private copy is missing"),
    revision_sin_maestra: E2("la copia de revisión de una foto publicada cuyo archivo falta o no está entero: es la única que queda", "the review copy of a published photo whose file is missing or incomplete: it is the only one left"),
    revision_sin_publicar: E2("la copia de revisión de una foto que nadie ve ahora (quitada por su dueño o por el equipo): se guarda por si se restaura", "the review copy of a photo nobody sees now (removed by its owner or the team): kept in case it is restored") };
  const pc = hu.pasadaCompleta, ul = hu.ultima;
  B.push({ type: "rows", k: E2("ALMACÉN DE FOTOS · ARCHIVOS SIN SU FOTO", "PHOTO STORAGE · FILES WITHOUT THEIR PHOTO"), cols: desk ? "repeat(auto-fill,minmax(320px,1fr))" : undefined, items: [
    { key: "huerf-sacados", icon: "trash", ibg: hu.porSacar ? "rgba(138,90,0,.12)" : "rgba(0,168,143,.12)", t: E2(`Sacados: ${hu.sacados}`, `Removed: ${hu.sacados}`),
      s: `${E2(`Archivos de fotos borradas o purgadas, y copias de revisión de fotos ya publicadas, que quedaron en el almacén (${mb(hu.sacadosBytes)}): el barrido los sacó.`, `Files of deleted or purged photos, and review copies of photos already published, left in storage (${mb(hu.sacadosBytes)}): the sweep removed them.`)}${pc ? ` ${E2(`Última pasada completa: ${cuando(pc.fin)}, ${nRev(pc.vistos)}, ${nSac(pc.sacados)}.`, `Last full pass: ${cuando(pc.fin)}, ${nRev(pc.vistos)}, ${nSac(pc.sacados)}.`)}` : ""}${hu.porSacar ? ` ${E2(`${hu.porSacar} el almacén no los dejó sacar: se reintentan al volver a verlos.`, `${hu.porSacar} storage would not let go: retried when seen again.`)}` : ""}`,
      tag: hu.porSacar ? E2("REVISAR", "CHECK") : E2("BIEN", "HEALTHY"), tone: hu.porSacar ? "danger" : "signal" },
    // Seguridad · S-47 · Los videos de presentación: lo que espera ponerse o salir, y los archivos sin fila (nunca se borran; se avisa).
    { key: "videos", icon: "image", ibg: d.videos.sinExplicar || d.videos.pendientes ? "rgba(138,90,0,.12)" : "rgba(0,168,143,.12)", t: E2(`Videos: ${d.videos.sinExplicar} sin explicar · ${d.videos.pendientes} en espera`, `Videos: ${d.videos.sinExplicar} unexplained · ${d.videos.pendientes} waiting`),
      s: E2("Un video está en su dirección pública mientras se ve en la página. Lo que no tiene fila no se borra; lo que espera se reintenta solo.", "A video is at its public address while it shows on the page. Files with no row are not deleted; what is waiting is retried on its own."),
      tag: d.videos.sinExplicar || d.videos.pendientes ? E2("REVISAR", "CHECK") : E2("BIEN", "HEALTHY"), tone: d.videos.sinExplicar || d.videos.pendientes ? "danger" : "signal" },
    { key: "huerf-sin", icon: sinEx ? "warning" : "check", ibg: sinEx ? "rgba(138,90,0,.12)" : "rgba(0,168,143,.12)", t: E2(`Sin explicar: ${hu.sinExplicar}`, `Unexplained: ${hu.sinExplicar}`),
      s: (sinEx ? E2("Ninguna fila los explica: no se borran (borrar lo desconocido no tiene vuelta atrás). Se avisa a los Admins una vez por pasada.", "No row explains them: they are not deleted (deleting the unknown can’t be undone). The Admins are alerted once per pass.")
        : E2("Cada archivo revisado tiene su fila: su foto vive, o se borró y el archivo salió.", "Every file checked has its row: its photo is live, or it was deleted and the file went."))
        // 30 nov (revisión de Fable de 377d59e, 4) · Las copias de revisión guardadas por si se restaura su foto: un estado normal, no cuenta ni avisa.
        + (hu.guardadas ? ` ${hu.guardadas === 1 ? E2("1 copia de revisión de una foto que nadie ve ahora se guarda por si se restaura (no cuenta aquí).", "1 review copy of a photo nobody sees now is kept in case it is restored (not counted here).")
          : E2(`${hu.guardadas} copias de revisión de fotos que nadie ve ahora se guardan por si se restauran (no cuentan aquí).`, `${hu.guardadas} review copies of photos nobody sees now are kept in case they are restored (not counted here).`)}` : ""),
      tag: sinEx ? E2("REVISAR", "CHECK") : E2("BIEN", "HEALTHY"), tone: sinEx ? "danger" : "signal" },
    { key: "huerf-vuelta", icon: "clock", t: ul ? E2(`Última vuelta: ${cuando(ul.at)}`, `Last run: ${cuando(ul.at)}`) : E2("Todavía sin vueltas", "No runs yet"),
      s: ul ? `${E2(`Revisó ${ul.vistos} ${ul.vistos === 1 ? "archivo" : "archivos"}, sacó ${ul.sacados} y ${ul.sinExplicar} ${ul.sinExplicar === 1 ? "nuevo" : "nuevos"} sin explicar, en ${ul.ms} ms.`, `Checked ${ul.vistos} ${ul.vistos === 1 ? "file" : "files"}, removed ${ul.sacados} and ${ul.sinExplicar} new unexplained, in ${ul.ms} ms.`)} ${hu.proxima ? E2(`Pasada terminada: ${nRev(ul.vistosPasada)}. La siguiente empieza ${cuando(hu.proxima)}.`, `Pass finished: ${nRev(ul.vistosPasada)}. The next one starts ${cuando(hu.proxima)}.`) : E2(`Pasada desde ${cuando(ul.desde)}: ${nRev(ul.vistosPasada)}, va por ${ul.prefijo}.`, `Pass since ${cuando(ul.desde)}: ${nRev(ul.vistosPasada)}, now at ${ul.prefijo}.`)} ${E2("El tope por vuelta y la edad mínima, en Configuración › Retención.", "The cap per run and the minimum age are in Settings › Retention.")}`
        : E2("El barrido lee el almacén cada minuto, por partes. El tope por vuelta y la edad mínima, en Configuración › Retención.", "The sweep reads storage every minute, in parts. The cap per run and the minimum age are in Settings › Retention."),
      tag: ul ? E2("BIEN", "HEALTHY") : E2("SIN DATOS", "NO DATA"), tone: ul ? "signal" : "neutral", onClick: () => router.push("/admin/sistema/configuracion"), chev: true },
  ] });
  if (hu.ultimas.length) B.push({ type: "rows", k: E2("SIN EXPLICAR · LOS ÚLTIMOS (NO SE BORRAN)", "UNEXPLAINED · THE LATEST (NOT DELETED)"), cols: desk ? "repeat(auto-fill,minmax(320px,1fr))" : undefined,
    items: hu.ultimas.map((x) => ({ key: `huerf-${x.key}`, icon: "warning", ibg: "rgba(138,90,0,.12)", t: x.key, s: `${MOT_H[x.reason] ?? x.reason} · ${E2("visto", "seen")} ${cuando(x.at)}${x.bytes != null ? ` · ${Math.max(1, Math.round(x.bytes / 1024))} KB` : ""}`,
      tag: E2("SIN EXPLICAR", "UNEXPLAINED"), tone: "danger" })) });
  // s1 (0311) · El borde de Cloudflare (lib/borde.ts): las direcciones de fotos que salieron del almacén y todavía hay que pedirle a Cloudflare que suelte
  // (sin la llave de Cloudflare esperan aquí: no se pierden), las que se agotaron (se avisó a los Admins) y las que salieron en 24 h. Solo cifras.
  // Sin la llave no está «bien» aunque la cola esté vacía: lo que se borre desde ahora no saldrá del borde hasta que esté (revisión de 41f2c1c0, punto 4).
  const bo = d.borde, boMal = bo.agotadas > 0 || !bo.conLlave, boEspera = bo.pendientes > 0;
  const nDir = (n: number) => E2(`${n} ${n === 1 ? "dirección" : "direcciones"}`, `${n} ${n === 1 ? "address" : "addresses"}`);
  B.push({ type: "rows", k: E2("BORDE DE CLOUDFLARE · FOTOS BORRADAS QUE HAY QUE SOLTAR", "CLOUDFLARE EDGE · DELETED PHOTOS TO RELEASE"), cols: desk ? "repeat(auto-fill,minmax(320px,1fr))" : undefined, items: [
    { key: "borde-espera", icon: boMal ? "warning" : boEspera ? "clock" : "check", ibg: boMal ? "rgba(138,90,0,.12)" : "rgba(0,168,143,.12)", t: E2(`Por soltar: ${bo.pendientes}`, `To release: ${bo.pendientes}`),
      s: !bo.conLlave
        ? (bo.pendientes
          ? E2(`Sin configurar: falta la llave de Cloudflare (el token y el ID de la zona, en Integraciones › Proveedores). ${nDir(bo.pendientes)} de fotos borradas u ocultas esperan aquí y no se pierden; salen solas en cuanto esté.`, `Not set up: the Cloudflare key is missing (the token and the zone ID, in Integrations › Providers). ${nDir(bo.pendientes)} of deleted or hidden photos wait here and are not lost; they go out on their own once it is set.`)
          : E2("Sin configurar: falta la llave de Cloudflare (el token y el ID de la zona, en Integraciones › Proveedores). Hoy no hay nada en la cola, pero lo que se borre no saldrá del borde hasta que esté.", "Not set up: the Cloudflare key is missing (the token and the zone ID, in Integrations › Providers). The queue is empty today, but whatever is deleted will not leave the edge until it is set."))
        : boEspera ? E2(`${nDir(bo.pendientes)} de fotos borradas u ocultas esperan su próximo intento (cada minuto el barrido las pide otra vez)${bo.masVieja ? `, la más vieja desde ${cuando(bo.masVieja)}` : ""}${bo.ultimoError ? `. Último error: ${bo.ultimoError}` : ""}.`, `${nDir(bo.pendientes)} of deleted or hidden photos await their next attempt (the sweep asks again every minute)${bo.masVieja ? `, the oldest since ${cuando(bo.masVieja)}` : ""}${bo.ultimoError ? `. Last error: ${bo.ultimoError}` : ""}.`)
        : E2("Nada en la cola. Cuando una foto sale del almacén (una cuenta borrada, una foto oculta por reportes o pasada a privada), en el mismo paso se le pide a Cloudflare que deje de servirla. Una copia que alguien ya guardó en su navegador no se puede retirar.", "Nothing in the queue. When a photo leaves storage (a deleted account, a photo hidden by reports or made private), Cloudflare is asked in the same step to stop serving it. A copy someone already saved in their browser cannot be withdrawn."),
      tag: !bo.conLlave ? E2("SIN CONFIGURAR", "NOT SET UP") : boMal ? E2("REVISAR", "CHECK") : boEspera ? E2("EN CURSO", "IN PROGRESS") : E2("BIEN", "HEALTHY"), tone: boMal ? "danger" : boEspera ? "neutral" : "signal", onClick: () => router.push("/admin/sistema/integraciones?tab=proveedores"), chev: true },
    { key: "borde-agotadas", icon: bo.agotadas ? "warning" : "check", ibg: bo.agotadas ? "rgba(138,90,0,.12)" : "rgba(0,168,143,.12)", t: E2(`Agotadas: ${bo.agotadas}`, `Exhausted: ${bo.agotadas}`),
      s: bo.agotadas ? E2(`Cloudflare no las soltó después de todos los intentos: quien tenga la dirección todavía puede verlas. Se avisó a los Admins${bo.agotadasSinAviso ? ` (${bo.agotadasSinAviso === 1 ? "falta 1" : `faltan ${bo.agotadasSinAviso}`} por avisar)` : ""}. Revisa la llave de Cloudflare.`, `Cloudflare did not release them after every attempt: anyone with the address can still see them. The Admins were alerted${bo.agotadasSinAviso ? ` (${bo.agotadasSinAviso} still to alert)` : ""}. Check the Cloudflare key.`)
        : E2("Ninguna dirección se quedó en el borde después de todos los intentos.", "No address stayed on the edge after every attempt."),
      tag: bo.agotadas ? E2("REVISAR", "CHECK") : E2("BIEN", "HEALTHY"), tone: bo.agotadas ? "danger" : "signal" },
    { key: "borde-hechas", icon: "check", t: E2(`Soltadas en 24 h: ${bo.hechas24h}`, `Released in 24 h: ${bo.hechas24h}`),
      s: `${bo.ultimaHecha ? E2(`La última ${cuando(bo.ultimaHecha)}.`, `The last one ${cuando(bo.ultimaHecha)}.`) : E2("Ninguna en los últimos 30 días.", "None in the last 30 days.")} ${bo.servidores.length ? E2(`Se piden en ${bo.servidores.join(" y ")}.`, `Requested on ${bo.servidores.join(" and ")}.`) : ""}`.trim(),
      tag: bo.conLlave ? E2("BIEN", "HEALTHY") : E2("SIN CONFIGURAR", "NOT SET UP"), tone: bo.conLlave ? "signal" : "neutral" },
  ] });
  // 23 nov · Las llaves de cada proveedor: cuántas están, de dónde las toma el servidor (el llavero de Integraciones › Llaves o el entorno) y la última
  // prueba de la que se usa hoy. Nunca un valor. El detalle y «Probar», en Integraciones › Llaves.
  const NOM_PROV: Record<string, string> = { stripe: "Stripe", telnyx: E2("Telnyx (SMS)", "Telnyx (SMS)"), whatsapp: "WhatsApp (Meta)", ses: E2("Amazon SES (correo)", "Amazon SES (email)"), anthropic: E2("Anthropic (El Compa)", "Anthropic (El Compa)"), cloudflare: E2("Cloudflare (el borde)", "Cloudflare (the edge)"), doordash: E2("DoorDash Drive (entregas de respaldo)", "DoorDash Drive (backup deliveries)") };
  B.push({ type: "rows", k: E2("PROVEEDORES · SUS LLAVES (SIN VALORES)", "PROVIDERS · THEIR KEYS (NO VALUES)"), cols: desk ? "repeat(auto-fill,minmax(320px,1fr))" : undefined, items: d.proveedores.map((p) => {
    // whconn · Stripe está completo solo con las DOS firmas de los avisos (la de la plataforma y la de «Connected accounts») y distintas.
    const f = p.firmas, tiene = p.total - p.faltan.length, completo = !p.faltan.length && !f?.iguales;
    const de = [p.llavero ? E2(`${p.llavero} del llavero`, `${p.llavero} from the keychain`) : null, p.entorno ? E2(`${p.entorno} del entorno`, `${p.entorno} from the environment`) : null].filter(Boolean).join(" · ");
    const pr = p.prueba ? (p.prueba.ok ? E2(`probada ${cuando(p.prueba.at)}`, `tested ${cuando(p.prueba.at)}`) : E2(`la prueba falló (${p.prueba.resultado})`, `the test failed (${p.prueba.resultado})`)) : null;
    return { key: `prov-${p.prov}`, icon: completo ? "key" : "lock", t: NOM_PROV[p.prov] ?? p.prov,
      s: [E2(`${tiene} de ${p.total} llaves`, `${tiene} of ${p.total} keys`), de || null, p.sombra ? E2("el entorno manda sobre el llavero", "the environment overrides the keychain") : null, pr,
        f?.sinConnect ? E2("falta la firma de las cuentas conectadas: sus avisos se rechazan", "the connected accounts signing secret is missing: their notices are rejected") : null,
        f?.iguales ? E2("las dos firmas de los avisos son la misma: se rechazan todos", "both webhook signing secrets are the same: all notices are rejected") : null,
        f && f.endpoints.length === 2 && f.endpoints.every((x) => x.ok) ? E2("los dos endpoints de los avisos, comprobados", "both notice endpoints checked") : null,
        ...(f?.endpoints ?? []).filter((x) => !x.ok).map((x) => (x.tipo === "stripe_webhook_secret_connect" ? E2(`el endpoint de las cuentas conectadas falló (${x.resultado})`, `the connected accounts endpoint failed (${x.resultado})`) : E2(`el endpoint de la cuenta falló (${x.resultado})`, `the account endpoint failed (${x.resultado})`))),
        f?.cruzados ? E2(`${f.cruzados} avisos con la firma cruzada en 7 días`, `${f.cruzados} notices with a crossed signature in 7 days`) : null].filter(Boolean).join(" · "),
      tag: f?.iguales || f?.cruzados || f?.endpoints.some((x) => !x.ok) ? E2("REVISAR", "CHECK") : completo ? (p.prueba && !p.prueba.ok ? E2("REVISAR", "CHECK") : E2("COMPLETO", "COMPLETE")) : tiene ? E2("INCOMPLETO", "INCOMPLETE") : E2("SIN LLAVES", "NO KEYS"),
      tone: f?.iguales || f?.cruzados || f?.endpoints.some((x) => !x.ok) ? "danger" : completo ? (p.prueba && !p.prueba.ok ? "danger" : "signal") : "neutral", onClick: () => router.push("/admin/sistema/integraciones?tab=proveedores"), chev: true };
  }) });
  // 9j-2 · Web Vitals de teléfonos reales (RUM): por pantalla y perfil, % de mediciones buenas de LCP, INP y CLS en 7 días. Bien si ≥ 75 % buenas
  // (el criterio de Google); revisar si más de 25 % malas. Sin personas: solo cifras por ruta y día (web_vitals_dia).
  if (d.vitales) {
    const pc = (x: { n: number; buenos: number } | null) => (x && x.n ? Math.round((100 * x.buenos) / x.n) : null);
    const est = (f: NonNullable<typeof d.vitales>[number]) => { const ms = (["lcp", "inp", "cls"] as const).map((k) => f.m[k]).filter((x): x is { n: number; buenos: number; malos: number } => !!x && x.n > 0);
      return ms.some((x) => x.malos / x.n > 0.25) ? "mal" : ms.every((x) => x.buenos / x.n >= 0.75) ? "bien" : "medio"; };
    B.push({ type: "rows", k: E2("VELOCIDAD EN TELÉFONOS REALES · 7 DÍAS (LCP · INP · CLS, % BUENAS)", "SPEED ON REAL PHONES · 7 DAYS (LCP · INP · CLS, % GOOD)"), cols: desk ? "repeat(auto-fill,minmax(320px,1fr))" : undefined,
      items: d.vitales.length ? d.vitales.map((f) => { const e = est(f); return { key: `${f.familia}|${f.perfil}`, icon: f.perfil === "telefono" ? "phone" : "grid", t: f.familia,
        s: `${f.perfil === "telefono" ? E2("Teléfono", "Phone") : E2("Escritorio", "Desktop")} · LCP ${pc(f.m.lcp) ?? "—"} % · INP ${pc(f.m.inp) ?? "—"} % · CLS ${pc(f.m.cls) ?? "—"} % · ${f.total} ${E2("visitas", "visits")}`,
        tag: e === "bien" ? E2("BIEN", "GOOD") : e === "mal" ? E2("REVISAR", "CHECK") : E2("POR MEJORAR", "NEEDS WORK"), tone: e === "bien" ? "signal" : e === "mal" ? "danger" : "neutral" }; })
        : [{ key: "nada", icon: "clock", t: E2("Todavía sin mediciones", "No measurements yet"), s: E2("Cada página manda sus cifras al cerrarse; salen aquí en cuanto alguien la usa.", "Each page sends its numbers when it closes; they show here as soon as someone uses it."), tag: E2("SIN DATOS", "NO DATA"), tone: "neutral" }] });
  }
  if (d.trabajosConError.length) B.push({ type: "rows", k: E2("TAREAS DEL BARRIDO CON ERROR", "SWEEP TASKS WITH ERRORS"), items: d.trabajosConError.map((j) => ({ key: j.name, icon: "warning", t: j.name, s: `${j.error}${j.at ? ` · ${cuando(j.at)}` : ""}`, tag: E2("REVISAR", "CHECK"), tone: "danger" })) });
  B.push({ type: "rows", k: E2("LLAVES Y CERTIFICADOS QUE VENCEN", "KEYS AND CERTIFICATES THAT EXPIRE"), items: d.llaves.length ? d.llaves.map((k) => ({ key: `${k.kind}${k.version}`, icon: "key", t: `${k.kind} · v${k.version}`,
    s: k.dias < 0 ? E2(`Venció el ${k.vence}`, `Expired on ${k.vence}`) : E2(`Vence el ${k.vence} (en ${k.dias} días)`, `Expires on ${k.vence} (in ${k.dias} days)`),
    tag: k.dias < 0 ? E2("VENCIDA", "EXPIRED") : k.dias <= 30 ? E2("RENOVAR", "RENEW") : E2("BIEN", "OK"), tone: k.dias <= 30 ? "danger" : "signal", onClick: k.servidor ? undefined : () => router.push("/admin/sistema/integraciones"), chev: !k.servidor }))
    : [{ key: "sin", icon: "key", t: E2("Ninguna llave del llavero tiene fecha de vencimiento", "No keychain key has an expiry date"), s: E2("Al subir una llave que vence (certificados, tokens), su fecha se avisa a los Admins 30 días antes.", "When a key that expires is uploaded (certificates, tokens), Admins are warned 30 days before.") }] });
  // 9o · Los últimos despliegues (deploy_releases) con su resultado; el detalle, las vueltas atrás y los incidentes en Sistema › Despliegues.
  const RES = { ok: [E2("SIRVIÓ", "SERVED"), "signal"], vuelta_atras: [E2("VOLVIÓ ATRÁS", "ROLLED BACK"), "danger"], fallo: [E2("NO SALIÓ", "DID NOT GO OUT"), "action"] } as const;
  B.push({ type: "rows", k: E2("DESPLIEGUES Y VUELTAS ATRÁS", "DEPLOYS AND ROLLBACKS"), items: d.despliegues?.length ? d.despliegues.map((x) => ({ key: `dep${x.id}`, icon: x.result === "ok" ? "check" : "warning",
    t: `${x.commit.slice(0, 8)} · ${cuando(x.fin)}`, s: x.motivo ?? E2("sana después de la puerta de salud", "healthy after the health gate"), tag: RES[x.result][0], tone: RES[x.result][1], onClick: () => router.push("/admin/sistema/despliegues"), chev: true }))
    : [{ key: "dep", icon: "works", t: E2("Todavía no hay despliegues anotados", "No logged deploys yet"), s: E2("Cada despliegue del servidor se anota al terminar; el detalle está en Sistema › Despliegues.", "Every server deploy is logged when it finishes; details are in System › Deploys."),
      onClick: () => router.push("/admin/sistema/despliegues"), chev: true }] });
  // 9o · Las máquinas de producción según Prometheus (la réplica). En el sandbox no hay Prometheus: la fila no sale.
  if (d.maquinas?.length) B.push({ type: "rows", k: E2("MÁQUINAS · PROMETHEUS", "MACHINES · PROMETHEUS"), cols: desk ? "repeat(auto-fill,minmax(320px,1fr))" : undefined, items: d.maquinas.map((m) => {
    const malo = (m.disco ?? 0) >= 85 || (m.memoria ?? 0) >= 90 || (m.cpu ?? 0) >= 90;
    return { key: `maq${m.nombre}`, icon: malo ? "warning" : "check", t: m.nombre, s: `CPU ${m.cpu ?? "—"} % · ${E2("memoria", "memory")} ${m.memoria ?? "—"} % · ${E2("disco", "disk")} ${m.disco ?? "—"} %`,
      tag: malo ? E2("REVISAR", "CHECK") : E2("BIEN", "HEALTHY"), tone: malo ? "danger" : "signal" };
  }) });
  const proximo = d.mantenimiento.find((m) => m.estado === "programado" || m.estado === "en_curso");
  B.push({ type: "note", tone: proximo ? "warn" : "info", icon: "clock", t: proximo ? E2(`Mantenimiento ${proximo.estado === "en_curso" ? "en curso" : "programado"}: ${cuando(proximo.desde)} → ${cuando(proximo.hasta)}. «${proximo.es}»`, `Maintenance ${proximo.estado === "en_curso" ? "in progress" : "scheduled"}: ${cuando(proximo.desde)} → ${cuando(proximo.hasta)}. «${proximo.en}»`) : E2("Sin mantenimiento programado.", "No maintenance scheduled.") });
  if (d.mantenimiento.length) B.push({ type: "rows", k: E2("MANTENIMIENTOS", "MAINTENANCE"), items: d.mantenimiento.map((m) => ({ key: m.id, icon: "clock", t: `${cuando(m.desde)} → ${cuando(m.hasta)}`, s: `${E2(m.es, m.en)} · ${m.motivo}${m.por ? ` · ${m.por}` : ""}`,
    tag: { programado: E2("PROGRAMADO", "SCHEDULED"), en_curso: E2("EN CURSO", "IN PROGRESS"), pasado: E2("PASÓ", "PAST"), cancelado: E2("CANCELADO", "CANCELLED") }[m.estado], tone: m.estado === "programado" || m.estado === "en_curso" ? "action" : "neutral",
    acts: editar && (m.estado === "programado" || m.estado === "en_curso") ? [{ l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => setConf({ titulo: E2("Cancelar el mantenimiento", "Cancel the maintenance"), peligro: true, cta: E2("Cancelar", "Cancel"),
      sub: E2("No se borra: queda cancelado con tu motivo.", "It is not deleted: it stays cancelled with your reason."), plantillas: [E2("Ya no hace falta.", "No longer needed."), E2("Se cambia de hora.", "Moved to another time.")], nota: "interna", hacer: async (mm) => res(await mantenimientoCancelar(m.id, mm)) }) }] : undefined })) });
  const prog: Bloque[] = editar ? [
    { type: "group", k: E2("PROGRAMAR UN MANTENIMIENTO", "SCHEDULE MAINTENANCE") },
    { type: "field", k: E2("DESDE (AAAA-MM-DD HH:MM, HORA DE HAZLETON)", "FROM (YYYY-MM-DD HH:MM, HAZLETON TIME)"), val: desde, onChange: setDesde, ph: "2026-11-20 02:00", max: 16 },
    { type: "field", k: E2("HASTA (6 HORAS COMO MÁXIMO)", "UNTIL (6 HOURS AT MOST)"), val: hasta, onChange: setHasta, ph: "2026-11-20 03:00", max: 16 },
    { type: "field", k: E2("AVISO EN ESPAÑOL", "NOTICE IN SPANISH"), val: es, onChange: setEs, max: 200, count: `${es.length}/200` },
    { type: "field", k: E2("AVISO EN INGLÉS", "NOTICE IN ENGLISH"), val: en, onChange: setEn, max: 200, count: `${en.length}/200` },
    { type: "acts", items: [{ l: E2("Programar", "Schedule"), v: "action", off: !(desde.trim() && hasta.trim() && es.trim() && en.trim()), onClick: () => setConf({ titulo: E2("Programar el mantenimiento", "Schedule the maintenance"), cta: E2("Programar", "Schedule"),
      sub: E2("Queda en el calendario y en la auditoría. Antes (Configuración › Despliegues) sale un anuncio en el Inicio de cada ciudad; durante la ventana, en producción, el servidor web muestra la página de mantenimiento (el Super Admin y las rutas de la API siguen).", "It goes in the calendar and the audit log. Beforehand (Settings › Deploys) an announcement shows on each city Home; during the window, in production, the web server shows the maintenance page (the Super Admin and API routes keep working)."), plantillas: [E2("Cambio de la base.", "Database change."), E2("Cambio del servidor.", "Server change.")],
      nota: "interna", hacer: async (m) => { const r = await mantenimientoProgramar(est.current.desde, est.current.hasta, est.current.es, est.current.en, m); if (r.ok) { setDesde(""); setHasta(""); } return res(r); } }) }] },
  ] : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }} data-salud-entorno={d.entorno}>
      <PanelBloques bloques={[{ type: "head", eye: E2("SUPER ADMIN · SISTEMA", "SUPER ADMIN · SYSTEM"), t: E2("Salud", "Health"), h1: desk ? 26 : 22,
        s: E2("Cómo está la plataforma ahora: servicios, errores, trabajos, llaves que vencen y el mantenimiento programado.", "How the platform is doing now: services, errors, jobs, keys that expire and scheduled maintenance.") }, selectorIdioma(l, router)]} h1={desk ? 26 : 22} />
      <PestanasSistema on="salud" l={l} />
      <PanelBloques bloques={B} />
      {prog.length ? <PanelBloques bloques={prog} /> : null}
      <Toast t={toast} desk={desk} />
    </div>);
}
