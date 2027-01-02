"use client";
/* Marco de la app del vecino: SiteHeader (patrón 2e) + BottomNav (móvil). Desktop = header con tabs, sin barra inferior. */
import { conRed, esFallo } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import { useAncho as useAnchoComun } from "@/app/_ancho/Ancho";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { EsqueletoCliente, Pendiente } from "@/app/Pendiente";
import { useCallback, useEffect, useRef, useState, useTransition, type ComponentType, type ReactNode } from "react";
import { cambiarIdioma } from "./acciones";
import { CiudadNueva } from "./limpio/PuertaCiudad";
import { ProveedorBuscador, type BuscadorPagina } from "./BuscadorPagina";
import { Desplegable, type AnclaBuscar } from "./buscar/Desplegable";
import { abrirTeclado } from "./buscar/teclado";
import { useAvisosVivo } from "@/lib/avisos-vivo-cliente";
import { useAvisoFallo } from "./AvisoFallo";
import type { NegocioMenu } from "@/lib/panel";
import { BarraDeMiPagina, vueltaDe } from "@/app/_negocio/BarraNegocio";

// 27 dic · El menú del avatar (tus negocios, Mi cuenta y Cerrar sesión) solo se baja cuando quien tiene negocio lo toca.
const MenuCuenta = dynamic(() => import("./MenuCuenta").then((m) => m.MenuCuenta));
// 31 dic · El selector de ciudad, igual: se baja al tocar la ciudad, no en cada pantalla.
const CiudadSelector = dynamic(() => import("./CiudadSelector").then((m) => m.CiudadSelector));
// 30 dic (MF) · La cabecera y la barra nuevas (interruptor cliente.limpio), con su letra y su hoja: solo se bajan con él encendido.
const CabeceraNueva = dynamic(() => import("./limpio/Marco").then((m) => m.Cabecera)), BarraNueva = dynamic(() => import("./limpio/Marco").then((m) => m.Barra)), EsqueletoNuevo = dynamic(() => import("./limpio/Marco").then((m) => m.EsqueletoNuevo)), Pasos = dynamic(() => import("./limpio/Pasos").then((m) => m.Pasos));
// 31 dic · El código de las otras secciones, guardado de antemano (limpio/Adelanto.tsx); solo con la app nueva.
const Adelanto = dynamic(() => import("./limpio/Adelanto").then((m) => m.Adelanto));
const IdiomaNuevo = dynamic(() => import("./limpio/Menu").then((m) => m.IdiomaNuevo)), MenuNuevo = dynamic(() => import("./limpio/Menu").then((m) => m.MenuNuevo));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { SiteHeader, BottomNav } = UI as unknown as Record<"SiteHeader" | "BottomNav", ComponentType<any>>;

export type TextosShell = { searchIn: string; searchDesk: string; nav: readonly string[]; tabs: readonly string[]; login: string; publish: string };
export type YoShell = { iniciales: string; /* solo con la app nueva */ nombre?: string; avisos?: number; negocios?: NegocioMenu[] };
export type CiudadShell = { nombre: string; corto: string; abierta: boolean; radio: string; radioMovil: string };
// Pantallas que muestran «Pronto» cuando la ciudad que estás viendo todavía no abre (prototipo isPronto).
const CON_CIUDAD = /^\/($|negocios|c\/|buscar|abierto|mapa|eventos)/;

// 9c · sin salto al cargar: el ancho arranca con la estimación del servidor (app/_ancho/Ancho.tsx).
function useDesk() {
  return useAnchoComun() >= 1024;
}

// 1 ene (MT) · La cabecera, siempre a la vista en el teléfono (app nueva): compacta y fija en todas las pantallas; Inicio, Comunidad, Eventos y Yo ya la llevaban y siguen con la suya.
// Lo que se pega arriba va debajo de ella: una sola medida, --cab (packages/ui/src/limpio/cliente.css).
const CAB_PROPIA = /^\/(comunidad|eventos|cuenta)?$/;

const RUTAS: Record<string, string> = { home: "/", neg: "/negocios", com: "/comunidad", evt: "/eventos", me: "/cuenta" };
const ICONOS = ["home", "store", "users", "ticket", "wallet"]; // prototipo navIcons

export function AppShell(p: { lang: "es" | "en"; t: TextosShell; yo: YoShell | null; ciudad: CiudadShell; children: ReactNode; landing?: boolean; letra?: boolean; vuelta?: boolean; limpio?: boolean; adelanto?: string[] }) {
  // C-002 · Una página puede poner su propio buscador en el header (la categoría: «Buscar en Comida y Bebidas»).
  return <ProveedorBuscador>{(bp) => <Marco {...p} bp={bp} />}</ProveedorBuscador>;
}

function Marco({ lang, t, yo, ciudad, children, landing = false, letra = false, vuelta = false, limpio = false, adelanto, bp }: { lang: "es" | "en"; t: TextosShell; yo: YoShell | null; ciudad: CiudadShell; children: ReactNode; landing?: boolean; letra?: boolean; vuelta?: boolean; limpio?: boolean; adelanto?: string[]; bp: BuscadorPagina }) {
  const desk = useDesk();
  const router = useRouter();
  const ruta = usePathname();
  const sp = useSearchParams();
  const [, pasar] = useTransition();
  // 18 dic · La campana con su número en vivo (como Facebook e Instagram): arranca con el del servidor y cambia sin recargar (/api/avisos/vivo).
  const [avisos, setAvisos] = useState(yo?.avisos ?? 0);
  const [fallo, decir] = useAvisoFallo();
  useEffect(() => { setAvisos(yo?.avisos ?? 0); }, [yo?.avisos]);
  useAvisosVivo(setAvisos, !yo);
  // APP-CIUDAD: hoja en el teléfono, ventana bajo el botón de ciudad en escritorio. /ciudad y ?ciudad la abren.
  const [sel, setSel] = useState<{ pedir: boolean } | null>(null);
  const [ancla, setAncla] = useState<{ left: number; top: number } | null>(null);
  const clic = useRef<DOMRect | null>(null);
  // 9t · En escritorio el buscador del encabezado abre el desplegable sobre la página (diseño Buscar mode="drop"); en el teléfono, Buscar.
  const [drop, setDrop] = useState<AnclaBuscar | null | false>(false);
  const clicBuscar = useRef<DOMRect | null>(null);
  const cerrarDrop = useCallback(() => setDrop(false), []);
  useEffect(() => { setDrop(false); }, [ruta]);
  // 9b-1 · Solo «?ciudad» (vacío) y «?ciudad=pedir» son del selector (los manda /ciudad). Un id de ciudad es de la página: «Recomienda un
  // negocio de Allentown» abre /recomendar?ciudad=alw (CiudadPronto) y el selector se lo comía (abría la ventana y la recomendación caía en
  // la ciudad de siempre). Guardián parametroCiudadDelSelector.
  useEffect(() => { const v = sp.get("ciudad"); if (v === "" || v === "pedir") { setSel({ pedir: v === "pedir" }); const q = new URLSearchParams(sp.toString()); q.delete("ciudad"); router.replace(q.size ? `${ruta}?${q}` : ruta, { scroll: false }); } }, [sp, ruta, router]);
  const abrir = () => {
    const r = clic.current;
    if (r) setAncla({ left: Math.max(16, Math.min(r.left - 1, window.innerWidth - 780 - 16)), top: r.bottom + 8 });
    setSel({ pedir: false });
  };
  const cerrar = useCallback(() => setSel(null), []);
  // 27 dic · Quien tiene negocio entra a su panel desde arriba: el botón «Mi negocio» (computadora) y el avatar (teléfono y computadora), que abre su menú.
  const negocios = yo?.negocios ?? [], mio = negocios.find((n) => n.dueno), miPagina = vuelta ? negocios.find((n) => ruta === `/n/${n.id}`) : undefined, [menu, setMenu] = useState(false), [idi, setIdi] = useState(false);
  const cerrarMenu = useCallback(() => setMenu(false), []);
  useEffect(() => { setMenu(false); setIdi(false); }, [ruta]);
  const aplicada = (abierta: boolean) => {
    setSel(null);
    if (!abierta && !CON_CIUDAD.test(ruta)) router.push("/");
    else refrescar(router);
  };
  const activo = ruta === "/" ? "home" : ruta.startsWith("/negocios") || ruta.startsWith("/c/") || ruta.startsWith("/camiones") || ruta.startsWith("/n/") ? "neg" : ruta.startsWith("/comunidad") ? "com" : ruta.startsWith("/eventos") ? "evt" : "";
  // Buscar en el teléfono es pantalla completa: sin encabezado ni barra inferior (prototipo showMHeader / showNav).
  const pantallaCompleta = !desk && (ruta.startsWith("/buscar") || (limpio && /^\/(c\/|mapa|comunidad\/|eventos\/|cuenta\/boletos)/.test(ruta)) /* las nuevas llevan su propia barra con volver y título */ || /^\/n\/[^/]+\/licencia/.test(ruta)); // Licencia: su propia barra (showMHeader false)
  // Pantallas de detalle (prototipo showMBrand): encabezado compacto y sin barra inferior en el teléfono.
  // C-002 · En el teléfono, la página de categoría lleva su buscador sobre la portada: el header va sin buscador (sigue la barra de abajo).
  const sinBuscador = !desk && ruta.startsWith("/c/");
  // La app nueva, en el teléfono: Negocios lleva su buscador en la pantalla (la cabecera va compacta), y Comunidad, Eventos y Yo, sin buscador (como el modelo).
  const sinTecho = limpio && !desk && ruta === "/negocios", sinBusca = !desk && /^\/(cuenta|comunidad|eventos)$/.test(ruta);
  const compacto = !desk && /^\/(mapa|n\/|pedido\/|reserva\/|cita\/|pre\/|plan\/|renta\/|apartado\/|mercado\/|fiesta\/|viaje\/|noche\/|insc\/|vis\/|privado\/|pastel\/|semana\/|solicitud\/|emergencia|cuenta\/|comunidad\/|recomendar|publica|recuperar|eventos\/|soporte|compa\/|aviso\/|venta\/|camiones)/.test(ruta);
  const cabFija = limpio && !desk && !CAB_PROPIA.test(ruta), sinCab = (pantallaCompleta || sinTecho) && !cabFija;
  const rutas: Record<string, string> = { ...RUTAS, me: yo ? "/cuenta" : "/entrar", buscar: "/buscar", campana: yo ? "/avisos" : "/entrar?volver=%2Favisos", vuelta: miPagina ? vueltaDe(miPagina.id) : "/" };
  const ir = (id: string) => router.push(rutas[id] ?? "/");
  const irBuscar = () => { abrirTeclado(bp?.ph ?? t.searchIn); router.push(bp?.href ?? "/buscar"); };
  const cambiaIdioma = () => pasar(async () => { const r = await conRed(async () => { await cambiarIdioma(lang === "es" ? "en" : "es"); return { ok: true as const }; }); if (esFallo(r)) decir(r.msg[lang]); else refrescar(router); });
  const publicar = () => (miPagina ? router.push(vueltaDe(miPagina.id)) : mio ? router.push(`/panel/${mio.id}`) : router.push("/publica"));
  const publicarL = miPagina ? (lang === "es" ? "Volver al panel" : "Back to dashboard") : mio ? (lang === "es" ? "Mi negocio" : "My business") : t.publish;
  const alAvatar = () => (negocios.length ? setMenu(true) : router.push("/cuenta")), aLaCampana = () => router.push(rutas.campana!), sinLeer = yo && ruta !== "/avisos" ? avisos : 0;
  // 9h · Con el interruptor growth.landing (producción en acceso anticipado, 9t), «/» es la landing: trae su propio encabezado y su pie.
  if (landing && ruta === "/") return <>{children}</>;
  return (
    // 9t · «Letra más grande» (Mi cuenta › Ajustes): toda la app un poco más grande (globals.css [data-letra]); el servidor lo decide por persona.
    <div className="min-h-dvh bg-white" data-letra={letra ? "grande" : undefined} data-cab-fija={cabFija ? "" : limpio && !desk && ruta !== "/" ? "suya" : undefined}>
      {/* 27 dic · En su propia página, quien puede abrir ese panel tiene el camino de vuelta arriba (sus clientes no lo ven): en el teléfono, la barra; en la computadora,
          el botón negro de la cabecera, que no se va al bajar («Ver mi página» abre la página ya en el menú). */}
      {miPagina && !desk ? <BarraDeMiPagina es={lang === "es"} negocio={miPagina.id} /> : null}
      <div data-encabezado-app className={`sticky top-0 z-40 ${sinCab ? "hidden" : ""}`}
        onClickCapture={(e) => { let el = e.target as HTMLElement | null; while (el && !(el.tagName === "SPAN" && el.style.padding === "7px 11px")) el = el.parentElement; clic.current = el ? el.getBoundingClientRect() : null;
          // 9t · El campo de búsqueda del encabezado (escritorio): el desplegable se pone encima, con su mismo borde izquierdo.
          let f = e.target as HTMLElement | null; while (f && f.style?.padding !== "12px 14px 12px 16px") f = f.parentElement; clicBuscar.current = f ? f.getBoundingClientRect() : null; }}>
        {limpio ? <CabeceraNueva es={lang === "es"} desk={desk} compacto={compacto || sinBusca || cabFija} activo={activo} ciudad={ciudad.nombre} corto={ciudad.corto} radio={ciudad.radio} ph={desk ? t.searchDesk : t.searchIn} entrar={t.login} vuelta={miPagina ? publicarL : null} tabs={t.tabs} iniciales={yo?.iniciales} miembro={!!yo} avisos={sinLeer} rutas={rutas} onIdioma={() => setIdi(true)} onAvatar={() => setMenu(true)}
          onCiudad={(r) => { clic.current = r; abrir(); }}
          onBuscar={() => abrirTeclado(t.searchIn)} /> : <SiteHeader
          variant={desk ? "desktop" : "mobile"}
          compact={compacto || sinBuscador}
          city={ciudad.nombre}
          cityShort={ciudad.corto}
          radius={desk ? ciudad.radio : ciudad.radioMovil}
          lang={lang.toUpperCase()}
          member={!!yo}
          initials={yo?.iniciales}
          searchPlaceholder={desk ? bp?.ph ?? t.searchDesk : t.searchIn}
          loginLabel={t.login}
          publishLabel={publicarL}
          // 15 dic · Cada sección con su ícono ilustrado (IconoSeccion: Creattie estilo W con los colores de To'Latino).
          tabs={t.tabs.map((label, i) => { const id = (["home", "neg", "com", "evt"] as const)[i] ?? "home"; return { id, label, art: <UI.IconoSeccion id={id} size={30} /> }; })}
          activeTab={activo}
          onTab={ir}
          onHome={() => router.push("/")}
          onSearch={() => {
            if (!desk || ruta.startsWith("/buscar")) { irBuscar(); return; }
            const r = clicBuscar.current;
            setDrop(r ? { left: Math.max(16, Math.min(r.left, window.innerWidth - 780 - 16)), top: Math.max(8, r.top + r.height / 2 - 27), width: Math.max(r.width, 780) } : null);
          }}
          onCity={abrir}
          onLang={cambiaIdioma}
          onLogin={() => router.push("/entrar")}
          onAvatar={alAvatar}
          unread={sinLeer}
          onBell={aLaCampana}
          onPublish={publicar}
          assetBase="/assets/"
        />}
      </div>
      <div className={desk || pantallaCompleta || compacto ? "" : "pb-[96px]"}><EsqueletoCliente.Provider value={limpio ? EsqueletoNuevo : null}><Pendiente>{children}</Pendiente></EsqueletoCliente.Provider></div>
      {drop !== false && desk && !limpio ? <Desplegable lang={lang} ancla={drop} ciudad={ciudad.nombre} lugar={`${ciudad.nombre} · ${ciudad.radio}`} ph={bp?.ph ?? t.searchDesk} phTodo={t.searchDesk} cat={bp?.cat ?? null} onClose={cerrarDrop}
        onCiudad={(r) => { setDrop(false); setAncla({ left: Math.max(16, Math.min(r.left - 1, window.innerWidth - 780 - 16)), top: r.bottom + 8 }); setSel({ pedir: false }); }} /> : null}
      {sel ? (limpio ? <CiudadNueva lang={lang} modo={desk ? "pop" : "sheet"} pedir={sel.pedir} onClose={cerrar} onAplicada={aplicada} onFallo={decir} /> :
        <CiudadSelector lang={lang} modo={desk ? "pop" : "sheet"} ancla={ancla} pedir={sel.pedir} onClose={cerrar} onAplicada={aplicada} onFallo={decir} />) : null}
      {limpio ? <Pasos /> : null}
      {limpio && adelanto?.length ? <Adelanto archivos={adelanto} /> : null}
      {limpio && idi ? <IdiomaNuevo es={lang === "es"} onCambia={cambiaIdioma} onClose={() => setIdi(false)} /> : null}
      {limpio && menu && yo ? <MenuNuevo es={lang === "es"} nombre={yo.nombre ?? ""} negocios={negocios} onIdioma={() => { setMenu(false); setIdi(true); }} onClose={cerrarMenu} /> : null}
      {!limpio && menu && negocios.length ? <MenuCuenta es={lang === "es"} desk={desk} negocios={negocios} onClose={cerrarMenu} /> : null}
      {fallo}
      {!desk && !pantallaCompleta && !compacto && (limpio ? <BarraNueva es={lang === "es"} items={t.nav} activo={activo || (ruta === "/cuenta" ? "me" : "")} rutas={rutas} /> :
        <div className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]">
          <BottomNav items={t.nav.map((label, i) => ({ id: ["home", "neg", "com", "evt", "me"][i], label, icon: ICONOS[i] }))} active={activo} onChange={ir} homeIndicator={false} />
        </div>
      )}
    </div>
  );
}
