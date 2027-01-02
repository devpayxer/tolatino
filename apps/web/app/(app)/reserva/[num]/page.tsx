import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { MomentoAvisos } from "@/app/_cascara/HojaPermiso";
import { idioma } from "@/lib/idioma";
import { esperaDeMesa, type EsperaVista } from "@/lib/mesa-espera";
import { otrosConMesa, rsvDe, rsvHoras, type OtroConMesa } from "@/lib/reservas";
import { ubicacion } from "@/lib/ubicacion";
import { Estado } from "./Estado";
import { zonasDeOperacion } from "@/lib/zona-servidor";
import { conSiglas } from "@/lib/zona";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaReserva } from "@/lib/puede-cancelar";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { db } from "@/lib/db";
import { CARA_NEG } from "@/lib/foto-se-ve";
import { yoMarco } from "../../cuenta/yo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu reservación · To'Latino", "Your reservation · To'Latino");

/* APP-NEG-RESERVA-ESTADO (prototipo rsvStVals): la reservación de la persona. Solo la ve quien la hizo. Si no se pudo,
   las horas con mesa de ese día para elegir otra; 9t: «Otros restaurantes con mesa» de su ciudad a esa hora y «Avísame si se libera a esa hora»
   (la lista de espera, lib/mesa-espera.ts). Todo lo decide el servidor. */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u, limpio] = await Promise.all([params, idioma(), yo(), clienteLimpio()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/reserva/${num}`)}`);
  const r = await rsvDe(u.id, num);
  if (!r) notFound();
  const lost = (r.st === "no" || r.st === "exp" || !!r.cxNeg) && r.dia >= 0; // C-11a: si la canceló el restaurante, también salen otras mesas
  let otras: number[] = [], espera: EsperaVista = { st: "no" }, otros: OtroConMesa[] = [];
  if (lost) {
    const loc = await ubicacion(u);
    [otras, espera, otros] = await Promise.all([
      // «No pudo»: esa hora la negó el restaurante (no se vuelve a ofrecer). «Sin respuesta»: nadie dijo que no; si esa hora tiene mesa, sale.
      // C-11a · Si la canceló porque ese día no abren, no se ofrece otra hora de ese día.
      r.cxCierre ? Promise.resolve([] as number[]) : rsvHoras(r.negocio.id, r.dia, r.p, "").then((x) => x.grupos.flatMap((g) => g.sl).filter((s) => s.free && (r.st === "exp" || s.h !== r.h)).slice(0, 6).map((s) => s.h)),
      esperaDeMesa(u.id, num),
      otrosConMesa(r.negocio.id, r.ymd, r.h, r.p, { lat: loc.lat, lng: loc.lng, ciudad: loc.ciudad }, lang),
    ]);
  }
  // 8c · El momento útil para ofrecer los avisos en este teléfono (una vez; nunca al abrir la app por primera vez).
  const [yoM, cara] = limpio ? await Promise.all([yoMarco(u, lang === "es"), db().query<{ f: string | null }>(`select ${CARA_NEG("b")} as f from businesses b where b.id = $1`, [r.negocio.id]).then((x) => x.rows[0]?.f ?? null)]) : [null, null];
  const z = await zonasDeOperacion(num, u.id); // OA · los plazos salen con su sigla
  return <><Estado z={z} limpio={limpio} yoM={yoM} cara={cara} franja={<FranjaSeFue persona={u.id} numero={num} cancela={cancelaReserva(r)} es={lang === "es"} limpio={limpio} />} r={conSiglas(r, z.tz, z.yo)} otras={otras} espera={espera} otros={otros} telefono={u.phone} es={lang === "es"} /><MomentoAvisos es={lang === "es"} /></>;
}
