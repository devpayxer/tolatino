"use client";
/* 31 dic (MJ) · El menú de Mi cuenta a la izquierda, en la computadora, como en el modelo. Vive aparte para que lo usen también Mis boletos, Ayuda, El Compa y Pasar mi negocio:
   <div className="cl-cug"><MenuCuenta es={es} code="USR-BOLETOS" /><div className="cl-cuc">…</div></div>, dentro de una pantalla con data-lc. En el teléfono y la tableta no pinta nada. */
import * as UI from "@tolatino/ui";
import { Ico, type TrazoLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { tec } from "@/lib/tec";
import "./cuenta.css";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as { Icon: ComponentType<any> };
const ICONOS: Record<string, TrazoLf> = {
  bag: "bolsa", calendar: "cal", ticket: "bol", heart: "cor", star: "estr", brief: "mal", chat: "msj", smile: "gente", users: "gente", me: "yo", pin: "pin", home: "casa", car: "carro",
  insurance: "escu", clock: "hora", bell: "camp", shield: "escu", share: "comp", help: "ayu", dollar: "reci", grid: "yo", store: "tienda", warning: "ale", image: "img",
  close: "x", right: "sig", plus: "mas", check: "ok", phone: "tel", card: "tarj", truck: "moto", emergency: "ale", sliders: "filtro",
};
export function Ik({ n, s = 22 }: { n: string; s?: number }) {
  const t = ICONOS[n];
  return t ? <Ico n={t} s={s} /> : <Icon name={n} size={s} />;
}

/* El menú de la computadora, el del dibujo. Perfil, Avisos, Invita vecinos y Cerrar sesión siguen en la portada de Mi cuenta. */
const DENTRO: Record<string, string> = { "USR-AVISOS": "USR-AJUSTES", "USR-PRIVACIDAD": "USR-AJUSTES", "USR-MODERACION": "USR-AJUSTES", "USR-CIUDAD": "USR-AJUSTES" };
const MENU = (es: unknown): [string, string, string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [
  ["USR-HOME", E2("Mi cuenta", "My account"), "me", "/cuenta"], ["USR-PEDIDOS", E2("Pedidos", "Orders"), "bag", "/cuenta/pedidos"], ["USR-CITAS", E2("Citas y reservas", "Bookings"), "calendar", "/cuenta/citas"],
  ["USR-BOLETOS", E2("Boletos", "Tickets"), "ticket", "/cuenta/boletos"], ["USR-FAVORITOS", E2("Guardados", "Saved"), "heart", "/cuenta/guardados"], ["USR-RESENAS", E2("Reseñas", "Reviews"), "star", "/cuenta/resenas"],
  ["USR-MENSAJES", E2("Mensajes", "Messages"), "chat", "/cuenta/mensajes"], ["USR-EMPLEOS", E2("Empleos", "Jobs"), "brief", "/cuenta/empleos"], ["USR-COTIZACIONES", E2("Cotizaciones", "Quotes"), "dollar", "/cuenta/cotizaciones"],
  ["USR-PAGOS", E2("Pagos", "Payments"), "card", "/cuenta/pagos"], ["USR-DIRECCIONES", E2("Direcciones", "Addresses"), "pin", "/cuenta/direcciones"],
  ["USR-CASAS", E2("Mi casa", "My home"), "home", "/cuenta/casas"], ["USR-VEHICULOS", E2("Mis vehículos", "My vehicles"), "car", "/cuenta/vehiculos"], ["USR-SEGUROS", E2("Mis seguros", "My insurance"), "insurance", "/cuenta/seguros"],
  ["USR-TURNOS", E2("Mis turnos", "My turns"), "clock", "/cuenta/turnos"], ["USR-VECINOS", E2("Vecinos", "Neighbors"), "smile", "/cuenta/vecinos"],
  ["USR-AJUSTES", E2("Ajustes", "Settings"), "sliders", "/cuenta/ajustes"], ["USR-AYUDA", E2("Ayuda", "Help"), "help", "/ayuda"],
]; };

/* code: la pantalla de ahora, para marcarla en el menú (USR-BOLETOS, USR-AYUDA…). */
export function MenuCuenta({ es, code }: { es: boolean; code: string }) {
  const router = useRouter(), ir = (h: string) => router.push(h);
  if (useAncho() < 1024) return null;
  return (
    <nav data-screen-label="Mi cuenta · navegación" aria-label={dosIdiomas(es, "Mi cuenta", "My account")} className="cl-menu">
      {MENU(es).map(([c, a, ic, href]) => <div key={c} role="link" aria-current={(DENTRO[code] ?? code) === c ? "page" : undefined} onClick={() => ir(href)} {...tec(() => ir(href))}><Ik n={ic} s={21} />{a}</div>)}
    </nav>);
}
