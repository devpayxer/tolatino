import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { misDirecciones, numeroVecino } from "@/lib/direcciones";
import { idioma } from "@/lib/idioma";
import { resumen } from "@/lib/mi-cuenta";
import { motivoBi, sinPunto } from "@/lib/motivos-plantilla";
import { negociosMenu } from "@/lib/panel";
import { misPuestos } from "@/lib/puestos";
import { estadoVecino } from "@/lib/compa/hoja";
import { casosAbiertos, horario } from "@/lib/soporte";
import { horarioCorto } from "@/lib/soporte-comun";
import { altaEncendida } from "@/lib/repartidor-papeles";
import { misTurnos } from "@/lib/turnos";
import { ubicacion } from "@/lib/ubicacion";
import { Inicio } from "./Inicio";
import { yoMarco } from "./yo";
import { titulo } from "@/lib/titulo";
import { FOTO_NEG } from "@/lib/foto-se-ve";
import { misTarjetas } from "@/lib/cobros";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { DibujoCliente, type DibujoClienteId } from "@tolatino/ui/limpio-dibujos";
import { zonaDePersona } from "@/lib/zona-servidor";

/* USR-HOME · Mi cuenta (diseño homeV): tu tarjeta de vecino, completa tu cuenta, tu semana, lo que espera de ti, accesos,
   tu apoyo al barrio y tu cuenta. Todo del servidor; lo que todavía no existe (Wallet) no se muestra; los boletos (6c) están en Accesos y en Mi cuenta › Boletos. La tarjeta de vecino
   lleva el rango y las monedas (5g; sin valor en dinero) como el prototipo, y las reseñas en lugar del Wallet. */
export const generateMetadata = titulo("Mi cuenta · To'Latino", "My account · To'Latino");
export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await yo();
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta")}`);
  const lang = await idioma(), es = lang === "es";
  const [sanciones, dirs, me, r, nv, negs, del, com, sopN, sopH, compa, repartir, puesto, turnos] = await Promise.all([
    db().query<{ kind: string; reason: string; ends_at: string | null }>(
      `select kind, reason, ends_at from sanctions where target_kind = 'user' and target_id = $1::text and kind in ('adv', 'mute7', 'nopub')
          and lifted_at is null and (ends_at is null or ends_at > now()) order by starts_at desc limit 3`, [u.id]),
    misDirecciones(u.id), yoMarco(u, es), resumen(u.id), numeroVecino(u.id), negociosMenu(u.id),
    db().query<{ d: string | null }>(`select to_char(delete_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as d from users where id = $1`, [u.id]),
    db().query<{ en: boolean; rango: number; nombre: { es: string; en: string } | null; monedas: number }>(
      `select coalesce(cp.welcome_at is not null and cp.adult is true, false) as en, coalesce(cp.rank_level, 1) as rango, r.name as nombre, coalesce(cp.coins, 0) as monedas
         from users u left join community_profiles cp on cp.user_id = u.id left join ranks r on r.level = coalesce(cp.rank_level, 1) where u.id = $1`, [u.id]),
    casosAbiertos(u.id), horario(),
    // 7d · «EL COMPA · IA AL INSTANTE» en Ayuda y soporte solo si está encendido para esta persona (si falla, la fila de siempre).
    estadoVecino(u.id).then((e) => e.encendido).catch(() => false),
    // 9w-10 · «Reparte con To'Latino» (entrada al alta del independiente): solo si el interruptor reparto.independientes de su ciudad está encendido (la base decide).
    ubicacion(u).then((l) => altaEncendida(l.c.id)).catch(() => false),
    // P-3 · «Mi puesto»: quien lleva uno, o la entrada del código donde los puestos están encendidos.
    Promise.all([misPuestos(u.id), ubicacion(u).then((l) => db().query<{ on: boolean }>(`select flag_en_ciudad('mercados.puestos', $1) as on`, [l.c.id])).then((x) => !!x.rows[0]?.on)])
      .then(([L, on]) => (L.length || on ? { n: L.length, pendientes: L.reduce((a, p) => a + p.pendientes, 0) } : null)).catch(() => null),
    // Ig-6 · «Mis turnos» sale solo a quien tiene algo que ver ahí.
    misTurnos(u.id).then((m) => m.turnos.length + m.volver.length > 0).catch(() => false),
  ]);
  const c0 = com.rows[0];
  const d = (k: DibujoClienteId) => <DibujoCliente k={k} n={46} />;
  const dib = (await clienteLimpio()) ? { pedidos: d("k-pedidos"), citas: d("k-citas"), boletos: d("k-qr"), guardados: d("k-cora"), resenas: d("k-estr"), empleos: <IconoCliente k="prof" n={46} />, mensajes: d("k-msj"), cotizaciones: d("k-recibo"), apoyo: <IconoCliente k="k-pagina" n={76} />, moto: <DibujoCliente k="z-moto" n={60} />, taller: <IconoCliente k="autos" n={60} /> } : undefined;
  // La foto y el nombre de los negocios de «Te espera» y «Tu semana», y cuántas tarjetas hay (solo el dibujo nuevo).
  const ids = [...new Set([...r.agenda, ...r.pend].map((x) => x.biz).filter(Boolean))];
  const [fotos, tars] = dib ? await Promise.all([ids.length ? db().query<{ id: string; n: string; f: string | null }>(`select b.id, b.name as n, ${FOTO_NEG("b")} as f from businesses b where b.id = any($1)`, [ids]).then((x) => x.rows) : [], misTarjetas(u.id).then((x) => x.length).catch(() => null)]) : [[], null];
  return <Inicio dib={dib} tz={await zonaDePersona(u.id)} es={es} yo={me} r={r} dirs={dirs.length} ciudad={nv?.ciudad ? `${nv.ciudad}, ${nv.estado}` : null} nick={u.nick} borrar={del.rows[0]?.d ?? null}
    nombre={[u.first_name, u.last_name].filter(Boolean).join(" ")} negocios={negs}
    sanciones={sanciones.rows.map((x) => ({ kind: x.kind, reason: sinPunto(motivoBi(x.reason)[es ? "es" : "en"]), hasta: x.ends_at }))}
    com={c0?.en ? { rango: c0.rango, nombre: c0.nombre ?? { es: "Recluta", en: "Recruit" }, monedas: c0.monedas } : null}
    soporte={{ abiertos: sopN, horario: horarioCorto(sopH, es), compa }} repartir={repartir} puesto={puesto} turnos={turnos} negs={Object.fromEntries(fotos.map((x) => [x.id, { n: x.n, f: x.f }]))} tarjetas={tars} />;
}
