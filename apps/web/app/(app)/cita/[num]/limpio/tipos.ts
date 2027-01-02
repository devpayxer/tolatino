import type { ReactNode } from "react";
import type { CitaVista } from "@/lib/citas";
import type { CuentaCita } from "@/lib/cita-cuenta";
import type { UrgenciaVista } from "@/lib/urgencia-otra";
import type { Yo } from "../../../cuenta/Marco";
import type { PagoEst } from "../EstimadoCliente";

/* Lo que Estado.tsx le da a la vista nueva: textos ya calculados, permisos ya decididos y lo que hace cada botón. La vista solo pinta. */
export type DatosCita = {
  /* OA · « CST» detrás de la hora del negocio, o nada si los dos relojes marcan lo mismo. */
  enTz: string;
  es: boolean; c: CitaVista; cuenta: CuentaCita | null; pago: PagoEst; urg: UrgenciaVista | null;
  yo: Yo; dice: { pend: string; ok: string; done: string; alt: string; cancela: string }; calendario: () => void; /* lo que dice de dinero y plazos, aparte del título */
  franja: ReactNode; seguridad: ReactNode; flash: string | null; error: string | null; cambio: boolean; ocupado: boolean;
  t: string; line: string; foto: string | null; who1: string;
  rows: string[][]; plata: [string, string, string, string, string][]; verDinero: boolean; 
  ok: boolean; pend: boolean; alt: boolean; done: boolean; dead: boolean; aDom: boolean; bellDom: boolean; prof: CitaVista["pro"]; sal: CitaVista["salud"];
  aus: CitaVista["ausencia"]; nl: { puede: boolean; desde?: string } | null; Q: CitaVista["pregunta"]; qT: boolean; qNo: boolean;
  presu: { numero: string; hay: boolean } | null; dePlan: string | null; cxPlan: string | null; fijaTxt: string | null;
  acts: [string, string, () => void][]; vpFija: boolean; puedeCx: boolean; otra: string;
  verCalificar: boolean; verSegOpc: boolean;
  textos: { siFuiT: string; siFuiD: string; siFuiB: string; repuestaT: string; shT: string; shD: string; nlPreg: string; nlDesde: string; tardeT: string; chgT: string; altSigue: string; altCuando: string; altEnVez: string; calPreg: string; calD: string; alCal: string; elDia: string };
  hacer: (que: "sehizo" | "cancelar" | "nollego" | "aceptar" | "nogracias" | "tarde" | "recibi" | "sinseguro", ok: string, extra?: number, luego?: () => void) => void;
  aviso: (t: string) => void; setError: (t: string | null) => void; llamar: () => void; llegar: () => void; ir: (ruta: string) => void;
  abrir: (h: "nl" | "cx" | "hora" | "recibo") => void; hoja: ReactNode;
};
