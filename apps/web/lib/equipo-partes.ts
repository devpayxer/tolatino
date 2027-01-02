/* Equipo E-2 (docs/diseno/plan/carril-equipo.md) · «Qué puede hacer»: las partes del panel que se dan a una persona, dichas como las ve quien las da, y los puestos que las
   traen marcadas. Lo usan la pantalla (Equipo), la invitación y el Super Admin; quién puede dar qué lo decide el servidor (lib/equipo-permisos.ts). Comparado con Square (puestos
   con permisos que se ajustan uno por uno) y Fresha (niveles de permiso por persona).
   - Lista CERRADA: «all» no se da a nadie (es de la dueña); «Encargado» son partes sueltas.
   - El puesto no se guarda: se guardan las partes. Si se cambia una, deja de ser ese puesto y dice «A tu manera».
   - Cobros y Equipo van aparte, con su aviso: ningún puesto los trae.
   - «Clientes» (cli; 1524) se da a mano: ningún puesto la trae y «Hoy y pedidos» no la incluye. Se ofrece solo en Comida, con comida.clientes prendido en su ciudad. */
type EF = (es: string, en: string) => string; // el E2 de la pantalla: así cada texto sale en el editor de textos del Super Admin
export type Parte = "ord" | "cli" | "own" | "pac" | "msg" | "cat" | "page" | "dlv" | "evt" | "pay" | "team";
export type ParteDicha = { k: Parte; icon: string; l: string; ve: string; aparte?: true };
export const partesPanel = (E2: EF): ParteDicha[] => [
  { k: "ord", icon: "bag", l: E2("Hoy y pedidos", "Today and orders"), ve: E2("Abre Hoy y Clientes: los pedidos, citas y reservaciones de todo el negocio, con el nombre del cliente y el monto. Confirma, mueve y cancela.", "Opens Today and Clients: orders, appointments and reservations for the whole business, with the client’s name and amount. Confirms, moves and cancels.") },
  { k: "cli", icon: "users", l: E2("Clientes", "Clients"), ve: E2("Ve quién ha pedido, cuánto y cada cuánto, y escribe una nota sobre cada cliente.", "Sees who has ordered, how much and how often, and writes a note about each client.") },
  { k: "own", icon: "calendar", l: E2("Mis citas", "My bookings"), ve: E2("Ve solo las citas que atiende: hora, servicio y cliente. Sin precios. Marca que el cliente llegó y, a domicilio, cada paso y si no había nadie. No acepta, mueve ni cancela.", "Sees only the bookings they take: time, service and client. No prices. Marks that the client is here and, for home visits, each step and if nobody was home. Cannot accept, move or cancel.") },
  { k: "msg", icon: "chat", l: E2("Mensajes", "Messages"), ve: E2("Lee y contesta lo que escriben los clientes.", "Reads and answers what clients write.") },
  { k: "cat", icon: "grid", l: E2("Lo que vendes", "What you sell"), ve: E2("Cambia menú, servicios, precios y existencias.", "Edits menu, services, prices and stock.") },
  { k: "page", icon: "store", l: E2("Tu página", "Your page"), ve: E2("Cambia fotos, horario, novedades y cupones, y contesta reseñas.", "Edits photos, hours, posts and coupons, and answers reviews.") },
  { k: "dlv", icon: "truck", l: E2("Entrega", "Delivery"), ve: E2("Maneja los envíos y a los repartidores.", "Runs deliveries and drivers.") },
  { k: "evt", icon: "ticket", l: E2("Eventos", "Events"), ve: E2("Publica eventos, ve los boletos vendidos y lleva la puerta.", "Publishes events, sees tickets sold and runs the door.") },
  { k: "pac", icon: "lock", l: E2("Ver motivo y nota del paciente", "See the patient’s reason and note"), ve: E2("Se suma a «Hoy y pedidos»: lee por qué viene cada paciente y lo que escribió. Queda anotado quién lo leyó. Quien atiende no lo necesita para sus citas.", "Adds to “Today and orders”: reads why each patient is coming and what they wrote. Who read it is recorded. Whoever takes the booking does not need it for their own."), aparte: true },
  { k: "pay", icon: "card", l: E2("Cobros y plan", "Payouts and plan"), ve: E2("Ve cuánto entra y a qué banco llega, y puede cambiar el plan. La cuenta del banco la cambia solo el dueño.", "Sees what comes in and which bank gets it, and can change the plan. Only the owner changes the bank account."), aparte: true },
  { k: "team", icon: "users", l: E2("Equipo", "Team"), ve: E2("Invita, quita y dice qué puede hacer cada persona, sin pasar de lo que ella misma puede.", "Invites, removes and sets what each person can do, never beyond what they can do themselves."), aparte: true },
];
const TODAS: readonly Parte[] = ["ord", "cli", "own", "pac", "msg", "cat", "page", "dlv", "evt", "pay", "team"];
/* E-3 · «Lo que te avisamos»: cada grupo de avisos y la parte del panel que lo abre (la misma de notif_templates.biz_parte). */
export const GRUPOS_AVISO = { pedidos: "ord", citas: "ord", reservas: "ord", eventos: "evt", resenas: "page", mensajes: "msg", inventario: "cat", equipo: "team" } as const;
/* E-6 · «Mis citas» (own) es una parte de «Hoy y pedidos» (ord): quien tiene ord ya ve todas, así que nunca se guardan juntas, y quien tiene ord puede dar own. */
export const sinRepetir = (partes: readonly Parte[]): Parte[] => (partes.includes("ord") ? partes.filter((k) => k !== "own") : partes.filter((k) => k !== "pac")); // «pac» se suma a ord: sola no se guarda
/* S-118 · Quien renta un espacio trabaja por su cuenta: de ese negocio abre sus citas y nada más. «Lo que vendes» trae el depósito y la cuenta de cada silla, y «Tu página», el
   equipo y sus teléfonos: tampoco. Lo impone la base (equipo_hoy, 1353); esto es lo que se ofrece y lo que se guarda. */
export const DE_RENTA: ReadonlySet<string> = new Set(["own"]);
export const partesDeRenta = (partes: readonly Parte[]): Parte[] => [...new Set(partes.map((k) => (k === "ord" ? "own" : k)))].filter((k) => DE_RENTA.has(k)).sort();
/* «Ver motivo y nota del paciente» (pac): solo en Doctores, se suma a «Hoy y pedidos» y va apagado. ¿Estas partes leen el motivo y la nota de CUALQUIER cita del consultorio? Quien
   atiende lee los de las suyas sin él: eso, la lectura y su registro los pone la cita (Doctores). Las partes, siempre las de HOY (equipo_hoy o accesoPanel). */
export const CON_PACIENTE = "NEG-SALUD";
/* Falso hasta que la ficha de la cita lo use (lib/citas-panel.ts pregunta leePaciente y anota quién leyó): mientras tanto no se ofrece, para no prometer lo que no pasa. */
export const PACIENTE_LISTO: boolean = false;
export const leePaciente = (partes: readonly string[]) => partes.includes("all") || (partes.includes("ord") && partes.includes("pac"));
export const cubre = (yo: readonly string[], k: string) => yo.includes("all") || yo.includes(k) || (k === "own" && yo.includes("ord"));
/* Los grupos de «Lo que te avisamos» de quien tiene estas partes: los de citas, también con «Mis citas». */
export const abreGrupo = (partes: readonly string[], g: keyof typeof GRUPOS_AVISO) => partes.includes("all") || partes.includes(GRUPOS_AVISO[g]) || (g === "citas" && partes.includes("own"));
/* ¿Quien mira el panel abre esta parte? (Para mostrar u ocultar; decide el servidor.) */
export const abre = (d: { kind: string; partes: readonly string[] }, p: string) => d.kind === "owner" || d.partes.includes("all") || d.partes.includes(p);
export const esParte = (x: unknown): x is Parte => typeof x === "string" && (TODAS as readonly string[]).includes(x);

const COMIDA = ["NEG-FOOD", "NEG-MERC", "NEG-TIENDA"];
/* Las categorías que dan citas con una persona (las mismas de lib/citas-flujo.ts › CON_CITA). */
export const DA_CITAS = ["NEG-BELL", "NEG-AUTO", "NEG-HOGAR", "NEG-SALUD", "NEG-PRO"];
/* JT · Solo «Hoy y pedidos» abre las citas de todo el negocio. Donde eso cuenta la salud, un caso legal o lo de un niño, no se da así: para quien atiende está «Mis citas» (E-6). */
/* Las especialidades de abogado de Servicios Profesionales (0602): inmigración, general, familia, divorcio, penal, tránsito y DUI, accidentes, laboral, bancarrota, bienes raíces y testamentos.
   Un negocio de Servicios Profesionales que no ha dicho su especialidad cuenta como reservado hasta que la diga, y una especialidad que el equipo agregue después (de la 61 en adelante), hasta que se mire aquí. */
const ABOGADOS = ["NEG-PRO-01", "NEG-PRO-04", "NEG-PRO-05", "NEG-PRO-06", "NEG-PRO-07", "NEG-PRO-08", "NEG-PRO-09", "NEG-PRO-10", "NEG-PRO-11", "NEG-PRO-12", "NEG-PRO-13"];
export const clienteReservado = (cat: string, subs: readonly string[] | null) => cat === "NEG-SALUD" || cat === "NEG-NINOS" || (cat === "NEG-PRO" && !subs?.length) || !!subs?.some((s) => ABOGADOS.includes(s) || (s.startsWith("NEG-PRO-") && !(Number(s.slice(8)) <= 60)));
/* Entrega, Eventos y Clientes no lo hacen otro puesto: sumarlas a «Hoy y pedidos» no salta la espera; el permiso del motivo, tampoco. */
export const soloProfesional = (partes: readonly string[]) => partes.includes("ord") && partes.every((k) => k === "ord" || k === "pac" || k === "dlv" || k === "evt" || k === "cli");
export type Negocio2 = { cat: string; evt: boolean; dlv: boolean; reservado: boolean; cli: boolean }; // cli: «Clientes» existe hoy en este negocio (Comida, con su interruptor)
/* Las partes que este negocio tiene: Entrega solo si reparte pedidos; Eventos si su categoría los admite (lo mismo que mira la barra del panel). */
const hayParte = (n: Negocio2) => (k: Parte) => (k !== "dlv" || n.dlv) && (k !== "evt" || n.evt) && (k !== "cli" || n.cli) && (k !== "own" || DA_CITAS.includes(n.cat)) && (k !== "pac" || (PACIENTE_LISTO && n.cat === CON_PACIENTE));
/* Lo que se enseña de lo guardado: «Clientes» sigue guardada aunque hoy no exista ahí, pero no se dice. */
export const sinClientes = (partes: readonly string[], cli: boolean) => (cli ? [...partes] : partes.filter((k) => k !== "cli"));
/* Donde existe «Clientes» (las fichas), la sección de «Hoy y pedidos» se llama «Solicitudes». */
export const partesDelNegocio = (n: Negocio2, E2: EF) => partesPanel(E2).filter((p) => hayParte(n)(p.k)).map((p) => (p.k === "ord" && n.cli ? { ...p, ve: E2("Abre Hoy y las solicitudes: los pedidos, citas y reservaciones de todo el negocio, con el nombre del cliente y el monto. Confirma, mueve y cancela.", "Opens Today and Requests: orders, appointments and reservations for the whole business, with the client’s name and amount. Confirms, moves and cancels.") } : p));

export type Puesto = { k: string; l: string; partes: Parte[]; nota?: string };
/* Los puestos, en el orden en que más se usan en esa clase de negocio. */
export function puestos(n: Negocio2, E2: EF): Puesto[] {
  const hay = new Set(TODAS.filter(hayParte(n))), comida = COMIDA.includes(n.cat);
  const L: Puesto[] = [
    { k: "recepcion", l: E2("Recepción", "Front desk"), partes: ["ord", "msg"] },
    comida ? { k: "cajero", l: E2("Cajero", "Cashier"), partes: n.dlv ? ["ord", "dlv"] : ["ord"] } : { k: "profesional", l: E2("Profesional", "Professional"), partes: DA_CITAS.includes(n.cat) ? ["own"] : ["ord"] },
    { k: "portero", l: E2("Portero", "Door staff"), partes: ["evt"], nota: E2("Si solo va a escanear boletos, no necesita el panel: dale el código de la puerta en Eventos.", "If they will only scan tickets they do not need the dashboard: give them the door code in Events.") },
    { k: "encargado", l: E2("Encargado", "Manager"), partes: ["ord", "msg", "cat", "page", "dlv", "evt"] },
    { k: "ninguno", l: E2("Sin panel", "No dashboard"), partes: [], nota: E2("Sale en tu página, pero no entra al panel ni ve a tus clientes.", "Shows on your page, but cannot open the dashboard or see your clients.") },
  ];
  return L.filter((p) => (p.k !== "portero" || hay.has("evt")) && (p.k !== "profesional" || !n.reservado || !p.partes.includes("ord"))).map((p) => ({ ...p, partes: p.partes.filter((x) => hay.has(x)) }));
}
/* ¿Qué puesto es esto? El que tiene justo esas partes; si ninguno, null («A tu manera»). */
export function puestoDe(partes: readonly string[], n: Negocio2, E2: EF): Puesto | null {
  const a = [...new Set(partes)].sort().join();
  return puestos(n, E2).find((p) => [...p.partes].sort().join() === a) ?? null;
}
/* «Hoy y pedidos · Mensajes», en el orden de la lista. */
export const dichas = (partes: readonly string[], E2: EF) => partesPanel(E2).filter((p) => partes.includes("all") || partes.includes(p.k)).map((p) => p.l).join(" · ");
