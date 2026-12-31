"use client";
/* USR-PRIVACIDAD (diseño «To'Latino Mi cuenta» · privV): lo que nunca cambia (tu teléfono solo lo ve el negocio de tu
   pedido o reservación, y solo mientras dura), tus sesiones abiertas (cerrar las otras), Descargar mis datos y Términos que aceptaste (9d) y
   borrar tu cuenta. */
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { aparatosSalidos, sesionesDe } from "@/lib/perfil";
import type { misLlaves } from "@/lib/llaves/llaves";
import { agregarLlave, llaveDisponible } from "@/lib/nativo/llave";
import { metodoLlave } from "@/app/entrar/HojaLlave";
import { aparatoOlvidar, llaveQuitar, saludOcultar, sesionCerrar } from "../../acciones-perfil";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../../Marco";
import { DEF_APPS } from "@/lib/app-nativa-comun";
import { vozGuardar } from "../../../buscar/acciones";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useAhora } from "@/lib/ahora";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { diaL, horaDe } from "../../fechas";
import { useLimpio, useRotulo } from "../../limpio/Interruptor";

type S = Awaited<ReturnType<typeof sesionesDe>>;
type K = Awaited<ReturnType<typeof misLlaves>>;
type A = Awaited<ReturnType<typeof aparatosSalidos>>;
const DE = 20; // de cuántos en cuántos salen las sesiones y los dispositivos
/* 9m · El rótulo de una sesión de una app (L1181): «iPhone · To'Latino 1.0 (12)» (la app, su versión y su build); «Este …» si es esta. */
const APPN: Record<string, string> = Object.fromEntries(DEF_APPS.map((a) => [a.key, a.nombre.es]));
const rotulo = (x: { ua: string | null; app: string; plat: string; ver: string | null; build: number | null; esta: boolean }, es: boolean) => {
  if (x.plat === "web") { const d = disp(x.ua, es); return x.esta ? `${es ? "Este navegador" : "This browser"} · ${d.t}` : d.t; }
  const eq = /iPad/.test(x.ua ?? "") ? "iPad" : x.plat === "ios" ? "iPhone" : es ? "teléfono Android" : "Android phone";
  const app = `${APPN[x.app] ?? "To'Latino"}${x.ver ? ` ${x.ver.replace(/^(\d+\.\d+)\.0$/, "$1")}${x.build != null ? ` (${x.build})` : ""}` : ""}`;
  return `${x.esta ? (es ? `Este ${eq}` : `This ${eq}`) : /^i/.test(eq) ? eq : eq.charAt(0).toUpperCase() + eq.slice(1)} · ${app}`;
};
const disp = (ua: string | null, es: boolean) => {
  const u = ua ?? "", nav = /Edg\//.test(u) ? "Edge" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : es ? "Navegador" : "Browser";
  const so = /iPhone|iPad/.test(u) ? "iPhone" : /Android/.test(u) ? "Android" : /Mac OS X/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : /Linux/.test(u) ? "Linux" : "";
  return { t: so ? `${nav} · ${so}` : nav, tel: /iPhone|Android/.test(u) };
};
export function Privacidad({ s, es, yo, llaves = [], agregar = false, voz = null, salud = null, salidos = [], drive = false }: { s: S; es: boolean; yo: Yo; llaves?: K; agregar?: boolean; voz?: boolean | null; drive?: boolean; salud?: boolean | null; salidos?: A }) {
  const [verS, setVerS] = useState(DE), [verA, setVerA] = useState(DE);
  const [vozOn, setVozOn] = useState<boolean>(voz === true), [oculto, setOculto] = useState(salud === true);
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio();
  const router = useRouter(), ui = useCuentaUi();
  /* 8d · Llaves de acceso: la lista (dispositivo y última vez) y «Quitar»; «Agregar» solo si aquí se ofrecen y este dispositivo guarda llaves. */
  const [puede, setPuede] = useState(false), [ocupado, setOcupado] = useState(false);
  useEffect(() => { if (agregar) void llaveDisponible().then((x) => setPuede(x.plataforma)); }, [agregar]);
  const m = metodoLlave(es), ahora = useAhora();
  const nueva = async () => {
    setOcupado(true);
    const r = await agregarLlave().catch(() => ({ ok: false } as { ok: boolean; cancelado?: boolean; mensaje?: { es: string; en: string } }));
    setOcupado(false);
    if (r.cancelado) return;
    if (r.ok) { ui.toast(E2(`Listo. La próxima vez entras con ${m.con}.`, `Done. Next time you sign in with ${m.con}.`)); return refrescar(router); }
    ui.toast(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo guardar la llave.", "The passkey couldn't be saved."));
  };
  const quitar = (id: string, nombre: string) => ui.setHoja({ title: E2(`¿Quitar la llave de ${nombre}?`, `Remove the passkey on ${nombre}?`), peligro: true,
    sub: E2("Ese dispositivo ya no entra con Face ID ni con la huella. Siempre puedes entrar con el código por texto.", "That device will no longer sign in with Face ID or fingerprint. You can always sign in with the text code."),
    yes: E2("Quitar", "Remove"), onYes: async () => { const r = await llaveQuitar(id).catch(() => null); ui.setHoja(null); ui.toast(r?.ok ? E2("Quitamos esa llave.", "That passkey was removed.") : r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo.", "Could not do it.")); refrescar(router); } });
  const visto = (iso: string) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: yo.tz, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\./g, "");
  const cerrar = async (id: string) => { const r = await sesionCerrar(id).catch(() => null); if (r?.ok) { ui.toast(E2("Cerramos esa sesión.", "That session was signed out.")); refrescar(router); } else ui.toast(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo.", "Could not do it.")); };
  const olvidar = (id: string, nombre: string) => ui.setHoja({ title: E2(`¿Olvidar ${nombre}?`, `Forget ${nombre}?`), peligro: true,
    sub: E2("Deja de contar como tuyo. Para volver a entrar ahí se pide el código como en un dispositivo nuevo. Si guardaste una llave de acceso ahí, quítala también, arriba.", "It no longer counts as yours. To sign in there again, the code is requested as on a new device. If you saved a passkey there, remove it too, above."),
    yes: E2("Olvidar", "Forget"), onYes: async () => { const r = await aparatoOlvidar(id).catch(() => null); ui.setHoja(null); ui.toast(r?.ok ? E2("Olvidamos ese dispositivo.", "That device was forgotten.") : r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo.", "Could not do it.")); refrescar(router); } });
  const mas = (key: string, quedan: number, on: () => void) => (quedan > 0 ? [{ key, ic: "plus", t: E2("Ver más", "See more"), s: E2(`QUEDAN ${quedan}`, `${quedan} LEFT`), chev: true, on }] : []);
  const B: (Bloque | null)[] = [
    { type: "sec", t: E2("Quién te ve", "Who sees you"), fs: "14px", mt: "0" },
    { type: "rows", rows: [
      { ic: "lock", t: E2("Tu teléfono solo lo ve el negocio de tu pedido o tu reservación", "Only the business of your order or booking sees your phone"), s: E2("Y SOLO MIENTRAS DURA · NO SE APAGA", "AND ONLY WHILE IT LASTS · ALWAYS ON") },
      ...(drive ? [{ ic: "car", t: E2("Si DoorDash hace la entrega, recibe tu nombre, teléfono y dirección para llevarla", "If DoorDash makes the delivery, it receives your name, phone and address to deliver it"), s: E2("SOLO EN ESA ENTREGA", "ONLY FOR THAT DELIVERY") }] : []),
      { ic: "users", t: E2("En tus reseñas sale tu nombre con la inicial del apellido", "Your reviews show your first name and last initial"), s: E2("NUNCA TU TELÉFONO NI TU DIRECCIÓN", "NEVER YOUR PHONE OR ADDRESS") },
    ] },
    { type: "sec", t: E2("Llaves de acceso", "Passkeys"), s: `${llaves.length}`, fs: "14px" },
    llaves.length ? { type: "rows", rows: llaves.map((k) => ({ key: `llave-${k.id}`, ic: "key", t: k.nombre, tag: k.sync ? [E2("SINCRONIZADA", "SYNCED"), "signal"] as [string, string] : null,
      s: k.usada ? `${E2("ÚLTIMA VEZ ", "LAST USED ")}${u(visto(k.usada))}` : `${E2("AGREGADA ", "ADDED ")}${u(visto(k.creada))} · ${E2("SIN USAR TODAVÍA", "NOT USED YET")}`,
      acts: [[E2("Quitar", "Remove"), "secondary", () => quitar(k.id, k.nombre)]] as [string, string, () => void][] })) }
      : { type: "note", tone: "info", ic: "key", s: E2("Con una llave de acceso entras con Face ID o tu huella, sin esperar el código. Tu cara o tu huella nunca salen de tu teléfono.", "With a passkey you sign in with Face ID or your fingerprint, no waiting for the code. Your face or fingerprint never leaves your phone.") },
    agregar && puede ? { type: "rows", rows: [{ key: "llave-nueva", ic: "plus", t: ocupado ? E2("Guardando…", "Saving…") : E2(`Agregar ${m.con} en este dispositivo`, `Add ${m.con} on this device`), s: E2("ENTRAS SIN ESPERAR EL CÓDIGO", "SIGN IN WITHOUT WAITING FOR THE CODE"), chev: true, on: () => { if (!ocupado) void nueva(); } }] } : null,
    // 24 dic (DO-3) · Un teléfono que usa más de una persona de la familia: la portada de Mi cuenta no nombra consultorios.
    salud === null ? null : { type: "sec", t: E2("Si alguien más usa tu teléfono", "If someone else uses your phone"), fs: "14px" },
    salud === null ? null : { type: "rows", rows: [{ key: "salud", ic: "lock", t: E2("Ocultar lo de Doctores en Mi cuenta", "Hide Doctors items in My account"), s: oculto ? E2("OCULTO EN LA PORTADA", "HIDDEN ON THE FRONT PAGE") : E2("SE VE EN LA PORTADA", "SHOWN ON THE FRONT PAGE"),
      x: E2("La portada de Mi cuenta no enseña tus citas, pedidos, eventos ni mensajes con consultorios. Siguen en Reservas, Pedidos, Boletos y Mensajes. Si algo espera tu respuesta, te lo decimos sin decir de quién.", "The front page of My account does not show your visits, orders, events or messages with health offices. They stay in Bookings, Orders, Tickets and Messages. If something needs your reply, we tell you without saying who it is from."),
      tog: oculto, onTog: () => { const n = !oculto; setOculto(n); void saludOcultar(n).catch(() => null).then((r) => { if (!r?.ok) { setOculto(!n); ui.toast(E2("No se pudo.", "Could not do it.")); } else ui.toast(n ? E2("Oculto en la portada.", "Hidden on the front page.") : E2("Se ve en la portada.", "Shown on the front page.")); }); } }] },
    // 9m · Buscar con la voz (L95): el aviso y su interruptor. Apagado, Buscar no muestra el micrófono.
    { type: "sec", t: E2("Buscar con la voz", "Search by voice"), fs: "14px" },
    { type: "rows", rows: [{ key: "voz", ic: "mic", t: E2("Buscar con la voz", "Search by voice"), s: vozOn ? E2("ENCENDIDO · EL MICRÓFONO SALE EN BUSCAR", "ON · THE MICROPHONE SHOWS IN SEARCH") : E2("APAGADO · SIN MICRÓFONO EN BUSCAR", "OFF · NO MICROPHONE IN SEARCH"),
      x: E2("Tu voz la convierte en texto el reconocimiento de tu teléfono o de tu navegador: Apple o Google la procesan en sus servidores, no To'Latino. A To'Latino solo llega el texto que buscas; nunca guardamos tu voz.", "Your phone's or browser's speech recognition turns your voice into text: Apple or Google process it on their servers, not To'Latino. To'Latino only gets the text you search; we never keep your voice."),
      tog: vozOn, onTog: () => { const n = !vozOn; setVozOn(n); void vozGuardar(n).then((r) => { if (!r.ok) { setVozOn(!n); ui.toast(E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.")); } else ui.toast(n ? E2("Buscar con la voz, encendido.", "Search by voice on.") : E2("Buscar con la voz, apagado.", "Search by voice off.")); }).catch(() => { setVozOn(!n); ui.toast(E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); }); } }] },
    { type: "sec", t: E2("Sesiones abiertas", "Open sessions"), s: `${s.length}`, fs: "14px" },
    { type: "rows", rows: [...s.slice(0, verS).map((x) => { const d = disp(x.ua, es); return { key: x.id, ic: d.tel || x.plat !== "web" ? "phone" : "globe", t: rotulo(x, es), tag: x.esta ? [E2("ESTA", "THIS ONE"), "signal"] as [string, string] : null,
      s: `${E2("ÚLTIMA VEZ ", "LAST SEEN ")}${u(visto(x.visto))}`, acts: x.esta ? undefined : [[E2("Cerrar", "Sign out"), "secondary", () => void cerrar(x.id)]] as [string, string, () => void][] }; }), ...mas("ses-mas", s.length - verS, () => setVerS(verS + DE))] },
    // S-94 · Donde ya saliste: siguen siendo conocidos (ahí el código llega aunque otros gasten los suyos) hasta que los olvidas.
    salidos.length ? { type: "sec", t: E2("Dispositivos donde ya saliste", "Devices you signed out of"), s: `${salidos.length}`, fs: "14px" } : null,
    salidos.length ? { type: "rows", rows: [...salidos.slice(0, verA).map((x) => { const t = rotulo({ ...x, esta: false }, es); return { key: `apa-${x.id}`, ic: disp(x.ua, es).tel || x.plat !== "web" ? "phone" : "globe", t, s: `${E2("SALISTE ", "SIGNED OUT ")}${u(visto(x.visto))}`,
      acts: [[E2("Olvidar", "Forget"), "secondary", () => olvidar(x.id, t)]] as [string, string, () => void][] }; }), ...mas("apa-mas", salidos.length - verA, () => setVerA(verA + DE))] } : null,
    salidos.length ? { type: "note", tone: "info", ic: "shield", s: E2("Recordamos estos dispositivos para que tu código te llegue aunque otra persona gaste intentos con tu número. Si uno ya no es tuyo, olvídalo.", "We remember these devices so your code still reaches you even if someone else uses up attempts with your number. If one is no longer yours, forget it.") } : null,
    { type: "sec", t: E2("Tus datos", "Your data"), fs: "14px" },
    { type: "rows", rows: [
      // 9d · Descargar mis datos (un ZIP con lo tuyo, 24 horas) y Términos que aceptaste (con su versión y su fecha).
      { ic: "folder", t: E2("Descargar mis datos", "Download my data"), s: E2("UN ARCHIVO CON LO TUYO · LO BAJAS 24 HORAS", "A FILE WITH YOUR DATA · DOWNLOAD IT FOR 24 HOURS"), chev: true, on: () => router.push("/cuenta/ajustes/privacidad/datos") },
      { ic: "check", t: E2("Términos que aceptaste", "Terms you accepted"), s: E2("CON SU VERSIÓN Y SU FECHA", "WITH VERSION AND DATE"), chev: true, on: () => router.push("/cuenta/ajustes/privacidad/terminos") },
      { ic: "trash", ibg: "rgba(192,57,43,.08)", ifg: "var(--tl-danger)", t: E2("Borrar mi cuenta", "Delete my account"), s: E2("TIENES 30 DÍAS PARA ARREPENTIRTE", "YOU HAVE 30 DAYS TO CHANGE YOUR MIND"), chev: true, on: () => router.push("/cuenta/ajustes/borrar") },
      // 7d · El Compa (la IA de la ayuda): qué ve, qué no, quién lee y cuánto se guarda.
      { ic: "chat", t: E2("El Compa", "El Compa"), s: E2("LA IA DE LA AYUDA · QUÉ VE Y QUIÉN LO LEE", "THE HELP AI · WHAT IT SEES AND WHO READS IT"), chev: true, on: () => router.push("/ayuda/privacidad-de-el-compa") },
      // 8i · Qué datos guarda To'Latino, para qué y cuánto (/privacidad, desde el inventario real; lo mismo que dicen las tiendas).
      { ic: "shield", t: E2("Cómo usa To'Latino tus datos", "How To'Latino uses your data"), s: E2("QUÉ GUARDAMOS, PARA QUÉ Y CUÁNTO TIEMPO", "WHAT WE KEEP, WHY AND FOR HOW LONG"), chev: true, on: () => router.push("/privacidad") }] },
    { type: "note", tone: "info", ic: "shield", s: E2("No vendemos tus datos, ni a negocios ni a nadie.", "We never sell your data, not to businesses, not to anyone.") },
  ];
  if (limpio) {
    const viejas = new Map(B.flatMap((b) => (b?.type === "rows" ? b.rows : [])).map((r) => [r.key, r])), der = (r?: Fila) => (r?.acts?.[0] ? [r.acts[0][0], r.acts[0][2]] as [string, () => void] : undefined), dias = (iso: string) => { const x = diaL(iso, yo.tz, es, ahora); return x === E2("Hoy", "Today") ? `${x}, ${horaDe(iso, yo.tz, es)}` : x; }, sinPuntos = (x: string) => x.replace(/ · /g, ", ");
    const fl = (ic: string, t: string, d: string, h: string): Fila => ({ key: h, ic, forma: "cir", t, lin: [d], chev: true, on: () => router.push(h) }), masF = (k: string): Fila[] => { const r = viejas.get(k); return r ? [{ key: k, ic: "plus", forma: "cir", t: r.t, on: r.on }] : []; };
    const vis = [E2("Tu teléfono solo lo ve el negocio de tu pedido o tu cita, y solo mientras dura.", "Only the business of your order or visit sees your phone, and only while it lasts."), ...(drive ? [E2("Si DoorDash hace la entrega, recibe tu nombre, teléfono y dirección para llevarla.", "If DoorDash makes the delivery, it receives your name, phone and address to deliver it.")] : []),
      E2("En tus reseñas sale tu nombre con la inicial del apellido.", "Your reviews show your first name and last initial."), E2("No vendemos tus datos, ni a negocios ni a nadie.", "We don't sell your data, to businesses or to anyone.")];
    const ll: Fila[] = [...llaves.map((k): Fila => ({ key: k.id, ic: "key", forma: "cir", t: sinPuntos(k.nombre), lin: [k.usada ? `${E2("Última vez", "Last used")}: ${dias(k.usada)}` : `${E2("Agregada", "Added")}: ${dias(k.creada)}`], der: der(viejas.get(`llave-${k.id}`)) })),
      ...(agregar && puede ? [{ key: "nueva", ic: "key", forma: "cir", t: E2(`Agregar ${m.con}`, `Add ${m.con}`), lin: [E2("Entras sin esperar el código", "Sign in without waiting for the code")], der: [ocupado ? E2("Guardando…", "Saving…") : E2("Agregar", "Add"), () => { if (!ocupado) void nueva(); }] } as Fila] : [])];
    const vs = viejas.get("salud"), vz = viejas.get("voz")!;
    return <Marco es={es} code="USR-PRIVACIDAD" back="/cuenta/ajustes" t={E2("Privacidad y seguridad", "Privacy and security")} s="" yo={yo} ui={ui} blocks={[
      { type: "sec", t: E2("Quién te ve", "Who sees you") }, { type: "pieza", el: <ul className="cl-hech">{vis.map((x) => <li key={x}><Ic n="ok" s={20} /><span>{x}</span></li>)}</ul> },
      { type: "sec", t: E2("Entrar más rápido", "Sign in faster") }, ll.length ? { type: "rows", rows: ll } : { type: "note", s: E2("En tu teléfono puedes entrar con Face ID o tu huella, sin esperar el código.", "On your phone you can sign in with Face ID or your fingerprint, without waiting for the code.") },
      { type: "sec", t: E2("Si alguien más usa tu teléfono", "If someone else uses your phone") }, { type: "rows", rows: [...(vs ? [{ key: "salud", t: E2("Ocultar lo de Doctores en Mi cuenta", "Hide Doctors items in My account"), tog: vs.tog, onTog: vs.onTog } as Fila] : []), { key: "voz", t: E2("Buscar hablando", "Search by speaking"), lin: [E2("El micrófono sale en Buscar", "The microphone shows in Search")], tog: vz.tog, onTog: vz.onTog }] },
      { type: "note", s: E2("Apple o Google convierten tu voz en texto. To'Latino solo recibe el texto.", "Apple or Google turn your voice into text. To'Latino only gets the text.") },
      { type: "sec", t: E2("Sesiones abiertas", "Open sessions") }, { type: "rows", rows: [...s.slice(0, verS).map((x): Fila => ({ key: x.id, ic: disp(x.ua, es).tel || x.plat !== "web" ? "phone" : "globe", forma: "cir", t: sinPuntos(rotulo({ ...x, esta: false }, es)), lin: [x.esta ? E2("Esta, ahora", "This one, now") : dias(x.visto)], der: der(viejas.get(x.id)) })), ...masF("ses-mas")] },
      ...(salidos.length ? [{ type: "sec", t: E2("Dispositivos donde ya saliste", "Devices you signed out of") } as Bloque, { type: "rows", rows: [...salidos.slice(0, verA).map((x): Fila => ({ key: x.id, ic: disp(x.ua, es).tel || x.plat !== "web" ? "phone" : "globe", forma: "cir", t: sinPuntos(rotulo({ ...x, esta: false }, es)), lin: [`${E2("Saliste", "Signed out")}: ${dias(x.visto)}`], der: der(viejas.get(`apa-${x.id}`)) })), ...masF("apa-mas")] } as Bloque] : []),
      { type: "sec", t: E2("Tus datos", "Your data") }, { type: "rows", rows: [fl("share", E2("Descargar mis datos", "Download my data"), E2("Un archivo con lo tuyo, por 24 horas", "A file with your data, for 24 hours"), "/cuenta/ajustes/privacidad/datos"), fl("dollar", E2("Términos que aceptaste", "Terms you accepted"), E2("Con su versión y su fecha", "With version and date"), "/cuenta/ajustes/privacidad/terminos"),
        fl("help", "El Compa", E2("Qué ve la ayuda y quién lo lee", "What the help sees and who reads it"), "/ayuda/privacidad-de-el-compa"), fl("shield", E2("Cómo usamos tus datos", "How we use your data"), E2("Qué guardamos y cuánto tiempo", "What we keep and for how long"), "/privacidad")] },
      { type: "pieza", el: <button type="button" className="cl-enlace" onClick={() => router.push("/cuenta/ajustes/borrar")}>{E2("Borrar mi cuenta", "Delete my account")}</button> }]} />;
  }
  return <Marco es={es} code="USR-PRIVACIDAD" back="/cuenta/ajustes" t={E2("Privacidad y seguridad", "Privacy and security")} s={E2("QUIÉN TE VE · LLAVES · SESIONES", "WHO SEES YOU · PASSKEYS · SESSIONS")} blocks={B} yo={yo} ui={ui} />;
}
