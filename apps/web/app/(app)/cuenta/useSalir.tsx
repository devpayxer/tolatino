"use client";
/* 23 dic · «Cerrar sesión»: la ÚNICA forma de salir de la cuenta desde una pantalla (Cuenta, Ajustes y el menú). Guardián sinConexionSinDatosAjenos.
   - Sin señal no se borra nada ni se finge que saliste: se dice, y la sesión sigue.
   - Salir borra lo guardado en el teléfono (boletos, listas de puertas, entregas), y ahí puede haber trabajo sin enviar: los escaneos de una puerta hechos sin señal
     (hasta que suben, el mismo boleto vuelve a salir válido) y los pasos de una entrega. Antes se suben los escaneos; si queda algo, se dice cuánto y se pide otra
     confirmación. Lo que queda no se pierde: olvidarTodo deja esa cola y se envía cuando la misma persona vuelve a entrar en este teléfono.
   - Si el servidor contesta mal o no contesta (wifi sin internet), la sesión sigue, se dice y NO se borra nada: solo se borra cuando de verdad saliste, y antes de
     cambiar de pantalla. */
import { useRouter } from "next/navigation";
import { olvidarSinConexion } from "@/lib/boletos-sin-conexion";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { PUERTA, REPARTIDOR } from "@/lib/nativo/almacen";
import { sinRed } from "@/lib/nativo/senal";
import type { useCuentaUi } from "./Marco";

const escaneos = async () => PUERTA().todos<{ s: string }>("cola").catch(() => [] as { s: string }[]);
/* Sube lo que se pueda y cuenta lo de ESTA cuenta que queda sin enviar (lo de otra que ya salió de este teléfono no se cuenta). */
async function loQueQueda(): Promise<{ escaneos: number; pasos: number }> {
  const S = [...new Set((await escaneos()).map((x) => x.s))], ajenas = new Set<string>();
  if (S.length) { const { soltarSesion } = await import("@/app/(puerta)/puerta/sin-conexion/usePuertaLocal"); for (const s of S) if ((await soltarSesion(s)) === "ajena") ajenas.add(s); }
  return { escaneos: S.length ? (await escaneos()).filter((x) => !ajenas.has(x.s)).length : 0, pasos: (await REPARTIDOR().todos<{ dejada?: boolean }>("cola").catch(() => [])).filter((x) => !x.dejada).length };
}

export function useSalir(es: boolean, ui: Pick<ReturnType<typeof useCuentaUi>, "toast" | "setHoja">, volver: string | null = null) {
  const router = useRouter(), E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const noSalio = () => ui.toast(E2("No se pudo cerrar tu sesión. Revisa tu conexión y prueba otra vez.", "We couldn't sign you out. Check your connection and try again."));
  const salir = async (seguro = false): Promise<void> => {
    if (sinRed()) return noSalio();
    const q = seguro ? null : await loQueQueda();
    if (q && q.escaneos + q.pasos > 0) {
      const e = q.escaneos === 1 ? E2("1 escaneo de la puerta", "1 door scan") : E2(`${q.escaneos} escaneos de la puerta`, `${q.escaneos} door scans`);
      const p = q.pasos === 1 ? E2("1 paso de una entrega", "1 delivery step") : E2(`${q.pasos} pasos de tus entregas`, `${q.pasos} delivery steps`);
      const que = q.escaneos && q.pasos ? E2(`${e} y ${p}`, `${e} and ${p}`) : q.escaneos ? e : p;
      return ui.setHoja({
        title: E2("Te queda trabajo sin enviar", "You have work that was not sent"),
        sub: q.escaneos ? E2(`Sin enviar: ${que}. Hasta que se envíe, esos boletos pueden volver a salir válidos en otra puerta. Si cierras sesión, queda guardado en este teléfono y se envía si vuelves a entrar aquí pronto: después de unos días ya no se puede enviar.`, `Not sent: ${que}. Until it is sent, those tickets can show as valid again at another door. If you sign out, it stays saved on this phone and is sent if you sign in here again soon: after a few days it can no longer be sent.`)
          : E2(`Sin enviar: ${que}. Si cierras sesión, queda guardado en este teléfono y se envía cuando vuelvas a entrar aquí.`, `Not sent: ${que}. If you sign out, it stays saved on this phone and is sent when you sign in here again.`),
        yes: E2("Cerrar sesión de todos modos", "Sign out anyway"), onYes: () => void salir(true),
      });
    }
    try { await fetch("/api/cuenta/salir", { method: "POST" }).then((r) => { if (!r.ok) throw new Error("salir"); }); } catch { return noSalio(); }
    await olvidarSinConexion();
    router.replace(volver ? `/entrar?volver=${encodeURIComponent(volver)}` : "/entrar");
  };
  return () => salir();
}
