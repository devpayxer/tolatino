import type { Metadata } from "next";
import { DibujoCliente, type DibujoClienteId } from "@tolatino/ui/limpio-dibujos";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misCasas, misVehiculos, oficiosPublico } from "@/lib/oficios-publico";
import { misDirecciones } from "@/lib/direcciones";
import { MOTOR_EM, candidatosEm, paraLlamarEm, urgenciaAbierta, pideEm, rubroEm } from "@/lib/solicitudes";
import { Emergencia, type OpcionEm } from "./Emergencia";
import { EmergenciaAuto } from "./EmergenciaAuto";
import { vehiculoTexto } from "@/lib/catalogo-auto-comun";

/* El dibujo de cada tipo (cliente.limpio), pintado por el servidor. */
const DIBUJO: Record<string, DibujoClienteId> = { "e:fuga": "i-hc-plom", "e:calef": "i-hc-electro", "e:luz": "i-hc-elec", "e:tapado": "i-hc-limp", "e:tormenta": "i-hc-techo", "u:grua": "i-ac-urgencia", "u:ponch": "i-ac-llantas", "u:gas": "i-ac-rapido", "u:corr": "i-hc-electro" };
const dibujosDe = (L: string[]) => Object.fromEntries(L.map((ek) => [ek, DIBUJO[ek] ? <DibujoCliente key={ek} k={DIBUJO[ek]} n={42} /> : <IconoCliente key={ek} k="casas" n={42} />]));

export const dynamic = "force-dynamic";
/* El título sigue al rubro: Auto («?r=auto» o un tipo «u:») es «Auxilio en carretera»; Hogar conserva «Emergencia en casa». */
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ ek?: string; r?: string }> }): Promise<Metadata> {
  const sp = await searchParams;
  const es = (await idioma()) === "es", auto = sp.r === "auto" || rubroEm(sp.ek) === "auto";
  return { title: `${auto ? (es ? "Auxilio en carretera" : "Roadside help") : es ? "Emergencia en casa" : "Home emergency"} · To'Latino` };
}

/* APP-NEG-HOGAR-EMERGENCIA: desde la ficha de un negocio con emergencias 24/7 (?b=negocio&ek=tipo) o sola. Ver no pide
   cuenta; mandar sí. Para cada tipo: cuántos negocios Pro 24/7 llegan a tu casa y el rango de sus salidas;
   si no llega ninguno, a quién llamar (paraLlamarEm). El servidor decide. */
export default async function Page({ searchParams }: { searchParams: Promise<{ b?: string; ek?: string; r?: string }> }) {
  const [sp, lang, u] = await Promise.all([searchParams, idioma(), yo()]);
  // Auto C1 · El mismo motor con el rubro por parámetro: ?r=auto (o un tipo «u:») da los tipos de Auto y su línea del 911. En Auto los candidatos
  // dependen del punto donde está el carro: sin él, la cuenta sale en cero y la pantalla pide el lugar primero.
  const rubro = sp.r === "auto" || rubroEm(sp.ek) === "auto" ? "auto" : "hogar", M = MOTOR_EM[rubro];
  const b = typeof sp.b === "string" && /^[a-z0-9-]{1,80}$/.test(sp.b) ? sp.b : null;
  const limpio = await clienteLimpio();
  const op = b ? await oficiosPublico(b, u?.id ?? null) : null;
  const abierta = limpio ? await urgenciaAbierta(u?.id ?? null) : null;
  if (rubro === "auto") {
    // Auto: el lugar va primero y de él salen los que llegan (acción alcanceEmergencia); la página entrega los tipos, la línea del 911, las direcciones y los vehículos.
    const [dirs, vehs] = u ? await Promise.all([misDirecciones(u.id), misVehiculos(u.id)]) : [[], []];
    const tipos = Object.entries(M.tipos).map(([ek, [es, en]]) => ({ ek, t: { es, en } }));
    return <EmergenciaAuto tipos={tipos} es={lang === "es"} yo={!!u} desde={op?.rubro === "auto" ? b : null} ek0={typeof sp.ek === "string" && M.tipos[sp.ek] ? sp.ek : null} linea911={M.linea} telefono={op?.rubro === "auto" ? op.negocio.telefono : null}
      dirs={dirs.map((d) => ({ id: d.id, label: d.label, street: d.street, apt: d.apt, zip: d.zip, conPunto: d.lat != null }))} vehiculos={vehs.map((x) => ({ id: x.id, t: vehiculoTexto(x.year, x.make, x.model), def: x.def }))} abierta={abierta} dibujos={limpio ? dibujosDe(Object.keys(M.tipos)) : null} />;
  }
  const casa = u ? (await misCasas(u.id, op?.rubro === "hogar" ? b : null))[0] ?? null : null;
  const opciones: OpcionEm[] = await Promise.all(Object.entries(M.tipos).map(async ([ek, [es, en]]) => {
    const L = await candidatosEm(u?.id ?? null, ek), P = L.map((x) => x.salida);
    return { ek, t: { es, en }, n: L.length, lo: P.length ? Math.min(...P) : 0, hi: P.length ? Math.max(...P) : 0, llamar: L.length ? [] : await paraLlamarEm(u?.id ?? null, ek), pide: await pideEm(ek) };
  }));
  const ek0 = typeof sp.ek === "string" && M.tipos[sp.ek] ? sp.ek : null;
  return <Emergencia opciones={opciones} casa={casa} es={lang === "es"} yo={!!u} desde={op?.rubro === "hogar" ? b : null} ek0={ek0} linea911={M.linea} op={op?.rubro === "hogar" ? op : null} abierta={abierta} dibujos={limpio ? dibujosDe(Object.keys(M.tipos)) : null} />;
}
