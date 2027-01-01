/* C-7a (P1 a P5; 1501) · La propina: al recoger solo con tarjeta y donde esté encendida; después, una por pedido, sin comisión ni cargo, la que la persona vio, solo en su pedido hecho y pagado en la
   app. Y la llave del cobro sale del toque: repetirlo no cobra dos veces. Al revés: pruebas/alreves/alrevesPropinaUnaVez.cjs. */
const G = "propinaUnaVez";
export const NOMBRE = G;
const PE = "apps/web/lib/pedir.ts", PD = "apps/web/lib/propina-despues.ts", BA = "apps/web/lib/barrido.ts", AC = "apps/web/lib/admin-comida.ts";
export function propinaUnaVez({ existsSync, falla, sinComent, ultimaFn }) {
  for (const f of [PE, PD, BA, AC]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), pe = sinComent(PE), pd = sinComent(PD), base = ultimaFn("payments_propina_despues");
  if (!pe.includes(`(modo === "delivery" ? D?.tip : b.tip_pick && conTarjeta)`)) no(PE, "al recoger, la propina solo va con tarjeta y donde el negocio y la ciudad la tienen encendida");
  if (!pe.includes(`flag_en_ciudad('comida.propina_recoger', b.city_id) as tip_pick`)) no(PE, "la propina al recoger ya no mira el interruptor de SU ciudad");
  const deja = pd.slice(pd.indexOf("export async function dejarPropina"), pd.indexOf("export async function cobrarPropina"));
  const orden = ["pg_advisory_xact_lock(hashtextextended('propina:'", "f.monto != null", "!f.puede", "if (!vio.vale)", "pasarela.retener(", "insert into payments", "dinero.guardar()"].map((t) => deja.indexOf(t));
  if (orden.some((n, i) => n < 0 || (i && n < orden[i - 1]))) no(PD, "antes de retener van, en orden: el candado del pedido, si ya dejó, si se puede y el monto que vio");
  if (!/comision: 0,/.test(deja) || !/pasarela\.cobrar\(p\.pi, p\.n, 0\)/.test(pd)) no(PD, "la propina va sin comisión, al retener y al cobrar");
  if (!deja.includes("idem: `prop-${x.clave}-${x.pm.slice(-24)}`")) no(PD, "la llave del cobro sale del toque: con otra, repetirlo cobra dos veces");
  if (!/where o\.user_id = \$1::uuid and o\.number = \$2 and o\.kind = 'order'`/.test(pd)) no(PD, "solo se ve y se deja en un pedido suyo");
  if (!pd.includes("and not operacion_de_dueno_anterior(o.business_id, o.id)")) no(PD, "si el negocio cambió de dueño, en un pedido del anterior ya no se deja propina");
  if (!pd.includes("idem: `prd-${x.id}`")) no(PD, "lo que vuelve con el pedido devuelto entero va con una sola llave por propina");
  if (!sinComent(BA).includes(`["propinas",`)) no(BA, "el barrido ya no termina las propinas que quedaron retenidas");
  // La propina de después no es «el cobro» del pedido: ni Soporte ni Colas la eligen para devolver, ni cambia si el pedido está pagado.
  const SO = "apps/web/lib/soporte-equipo.ts", AQ = "apps/web/lib/admin-colas.ts", CQ = "apps/web/app/admin/acciones-colas.ts", CO = "apps/web/lib/cobros.ts", SE = "apps/web/lib/stripe-eventos.ts";
  for (const [f, re, n] of [[SO, /p\.kind <> 'tip'/g, 2], [AQ, /p\.kind <> 'tip' and p\.status in/g, 2], [CQ, /p\.kind <> 'tip' and p\.status in/g, 1], [CO, /not exists \(select 1 from payments t where t\.id = \$3::bigint and t\.kind = 'tip'\)/g, 2], [SE, /returning case when (?:p\.)?kind <> 'tip' then/g, 2], [SE, /if \(p && p\.kind !== "tip"\) await c\.query\(`update operations set pay_status/g, 1]])
    if ((sinComent(f).match(re) ?? []).length < n) no(f, "la propina de después no es el cobro del pedido: no se elige para devolver ni cambia pay_status");
  const ac = sinComent(AC), eq = ac.slice(ac.indexOf("export async function devolverPropinaEquipo")), pasos = [`!s.puede("tx", "aprobar")`, "p.kind = 'tip'", "esSuPersona(", "esSuNegocio(", "if (p.disputa) return no(", "devolverPago({ paymentId: p.id"].map((t) => eq.indexOf(t));
  if (pasos.some((n, i) => n < 0 || (i && n < pasos[i - 1])) || !eq.includes("cardinality($2::text[]) = 0 or o.city_id = any($2::text[])") || !eq.includes("idem: `adm-${x.clave}`") || !eq.includes("(c, y) => auditar(c,")) no(AC, "el equipo devuelve una propina con permiso de dinero, en su ciudad, sin ser suya ni de su negocio, sin disputa, una vez por toque y con auditoría");
  if (!base) return no(PD, "la base ya no tiene payments_propina_despues");
  const pasa = [...String(base).matchAll(/return new;/g)].length, fuera = /if o\.kind = 'private_event' and exists \(select 1 from pg_trigger t where t\.tgrelid = 'public\.payments'::regclass and t\.tgname = 'payments_propina_catering' and t\.tgenabled in \('O', 'A'\)\) then\s+if catering_de\(o\.id\) then return new; end if;\s+end if;/.test(String(base));
  if (pasa !== 3 || !fuera) no("packages/db/migrations", "payments_propina_despues solo deja pasar sin mirar la propina de un catering, y solo si sus reglas (payments_propina_catering) están puestas y encendidas");
  for (const [t, m] of [["o.user_id <> new.user_id", "que el pedido sea suyo"], ["new.fee_cents <> 0", "que vaya sin comisión"], ["o.status <> 'done' or o.pay_mode <> 'app'", "que esté hecho y pagado en la app"], ["cfg_int('propina_despues_dias')", "el plazo"], ["not between 100 and 10000", "el monto"]])
    if (!String(base).includes(t)) no("packages/db/migrations", `payments_propina_despues ya no exige ${m}`);
}
