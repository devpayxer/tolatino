import "server-only";
import { db } from "./db";
import { qAcceso } from "@/lib/acceso-db";

/* Barrido central (LAUNCH-CHECKLIST 7 nov · decisión AB): cada minuto, aunque nadie abra una página, se vence lo que venció y
   se libera lo retenido de lo que no siguió (citas, mesas, pedidos, mercado, apartados, layaway, planes, rentas, fiestas,
   viajes, pre-estimados, emergencias, totales por escrito, ayudas que escalan), se mandan los recordatorios y se reintenta lo
   que quedó a medias con dinero. Los barridos ya existían (corrían al abrir una página); aquí solo se llaman todos.
   - Un solo barrido a la vez en todo el sistema (candado de sesión en Postgres): si el anterior sigue, este no corre.
   - Cada tarea va aparte: si una falla, las demás siguen, y queda en system_jobs (última corrida, ms, error).
   - Las que piden negocio (reparar/renovar dinero) corren solo para negocios con dinero retenido o a medias. */
type Tarea = [string, () => Promise<unknown>];
const LOCK = 913_337_001; // pg_try_advisory_lock: un número fijo solo para el barrido central

export async function negociosConRetenido(): Promise<string[]> {
  // 9t9 · Con su orden (antes sin orden: con más de 2000, los de fuera de la tajada nunca se reparaban): primero el que tiene lo retenido más viejo.
  const L = (await qAcceso<{ b: string }>({ sistema: "barrido" }, 
    `select b from (select business_id as b, min(held_at) as t from payments where status = 'held' and business_id is not null group by business_id
                    union all select business_id, min(updated_at) from payments where status = 'released' and failure_code = 'soltar' and business_id is not null group by business_id
                    union all select o.business_id, min(o.updated_at) from operations o where o.status = 'confirmed' and o.kind in ('appointment', 'market_order', 'hold', 'plan') and o.updated_at > now() - interval '30 days' group by o.business_id
                    union all select o.business_id, min(o.done_at) from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.status = 'released'
                               where o.kind = 'hold' and o.status = 'done' and o.pay_mode = 'app' and o.details->>'como' = 'pagado' and p.released_at > now() - interval '2 days' group by o.business_id) x
      group by b order by min(t) nulls first, b limit 2000`)).rows.map((x) => x.b);
  // A-1 · Y el que solo tiene un pedido del mercado cancelado y cobrado sin su devolución (la misma consulta que repararMercado), aparte de la tajada de arriba.
  // 25 dic · Y el que solo tiene una cuota de un apartado que no se dejó cobrar y se quedó sin su alerta (la misma consulta que repararPlanes).
  return [...new Set([...L, ...(await (await import("./mercado")).negociosPorDevolver()), ...(await (await import("./layaway")).negociosConCuotaSinAlerta())])];
}

export type ResultadoBarrido = { corrio: boolean; ms: number; tareas: { name: string; ok: boolean; ms: number; error?: string }[] };
export async function barridoCentral(): Promise<ResultadoBarrido> {
  const t0 = Date.now(), c = await db().connect();
  try {
    const ok = (await c.query<{ ok: boolean }>(`select pg_try_advisory_lock($1) as ok`, [LOCK])).rows[0]?.ok;
    if (!ok) return { corrio: false, ms: Date.now() - t0, tareas: [] };
    try {
      const [citas, mesas, pedidos, mercado, apartados, layaway, planes, rentas, fiestas, viajes, solicitudes, totales, ayuda, cobros, estimados, noche, nocheR, edu, ninos, ninosP, dep, insc, fe, inm, autos, lic, vis, com, mod, hoy, tab, inv, cup, av, rsvp, bol, desp, espera] = await Promise.all([
        import("./citas-flujo"), import("./reservas"), import("./pedidos"), import("./mercado"), import("./apartados"), import("./layaway"), import("./planes"), import("./rentas"),
        import("./fiestas-reservas"), import("./viajes"), import("./solicitudes"), import("./total-escrito"), import("./ayuda"), import("./cobros"), import("./estimados"), import("./noche"), import("./noche-reservas"), import("./edu"), import("./ninos"), import("./ninos-privado"), import("./deporte"), import("./inscripciones"), import("./fe"), import("./inmuebles"), import("./autos"), import("./licencias"), import("./visitas-inm"), import("./comunidad-hilo"), import("./moderacion"), import("./hoy"), import("./tabla"), import("./invitar"), import("./cupones"), import("./avisos"), import("./rsvp"), import("./boletos"), import("./boletos-despues"), import("./espera")]);
      const [cxs, liq, ser, pta, paq, evp, eav] = await Promise.all([import("./evt-cambios"), import("./evt-liquidacion"), import("./evt-series"), import("./puerta"), import("./puerta-paquete"), import("./evento-privado"), import("./evt-avisos")]);
      const T: Tarea[] = [
        ["citas", () => citas.vencerCitas({})], ["saludVolver", async () => (await import("./salud-proxima")).barrerProximas()], ["saludFila", async () => (await import("./salud-fila")).barrerFila()], ["saludEspera", async () => (await import("./salud-espera")).barrerEsperas()], ["saludParada", async () => (await import("./salud-parada")).barrerParadas()], ["saludMensajes", async () => (await import("./salud-mensajes")).barrerMensajesSalud()], ["citasSalidas", async () => (await import("./citas-salidas")).barrerSalidas(citas.AVISOS)], ["mesas", () => mesas.vencerMesas({})], ["pedidos", () => pedidos.vencer({})], ["mercado", () => mercado.vencerMercado({})], ["mayoreo", async () => (await import("./mayoreo")).vencerMayoreo()], ["puestos", async () => (await import("./puestos")).barrerPuestos()],
        ["apartados", () => apartados.barrerApartados({})], ["layaway", () => layaway.barrerPlanes({})], ["planes", () => planes.barrerPlanes({})], ["rentas", () => rentas.barrerRentas({})],
        ["fiestas", () => fiestas.barrerFiestas({})], ["viajes", () => viajes.barrerViajes({})], ["viajesSalidas", async () => (await import("./viajes-salidas")).barrerSalidasViaje(viajes.AVISOS_VIAJE)], ["viajesCambios", async () => (await import("./viajes-cambios")).barrerCambiosViaje()], ["solicitudes", () => solicitudes.vencerSolicitudes({})], ["emergencias", () => solicitudes.vencerEmergencias({})], ["urgencias", async () => (await import("./urgencia-otra")).barrerUrgencias()],
        ["totales", () => totales.vencerTotales()], ["ayudas", () => ayuda.escalarVencidas()], ["reclamos", async () => (await import("./ayuda-reclamo")).barrerReclamos()], ["recoger", async () => (await import("./pasar-a-recoger")).barrerRecoger()],
        // 24 dic · Derechos de autor: avisa cuando se puede volver a mostrar y antes del último día; ese día, sin demanda avisada, vuelve a mostrarse; y cierra lo que nadie contestó.
        ["derechos", async () => (await import("./derechos")).barrerDerechos()],
        // 23 dic (H-1b, regla 8) · Al abrir: un aviso al negocio con lo que le pidieron mientras no contaba (lib/citas-aviso-abrir.ts).
        ["citasAlAbrir", async () => (await import("./citas-aviso-abrir")).avisarAlAbrir()],
        ["citasPlazo", async () => (await import("./cierre-citas")).avisarPlazos()], // CIT-3 · el plazo que se alargó porque el negocio cambió su horario
        ["citasDecisiones", async () => (await import("./cierre-citas")).barrerDecisiones()], // Belleza, pieza A · lo decidido que se cortó a la mitad, y la baja de quien ya no tiene citas
        // 22 dic (Citas · salidas) · «No me atendieron» sin respuesta del negocio a tiempo: la cita se cancela y vuelve lo pagado. Y la rebaja acordada a media cita que no se terminó de aplicar.
        ["citasNoAtendidas", async () => (await import("./citas-no-atendida")).barrerNoAtendidas()], ["citasSiFui", async () => (await import("./cita-no-llego")).barrerSiFui()], ["citasNoEntro", async () => (await import("./cita-no-llego")).barrerNoEntro()], ["ayudaRebajas", async () => (await import("./ayuda-acuerdo")).barrerRebajas()],
        ["cuentasDeCobro", async () => (await import("./cobro-queda-alertas")).revisarCuentas()], // Seguridad · S-95
        ["relevos", async () => (await import("./citas-relevo")).barrerRelevos()], // E-4 · la cita de quien se fue del equipo: su devolución y el aviso
        ["misCitas", async () => (await import("./citas-quien")).avisarMisCitas()], // E-6 · a quien atiende: cita nueva, cambió la hora, salió de su agenda
        ["duenoNuevo", async () => (await import("./equipo-cambio-dueno")).avisarCambioDeDueno()], // S-71 · a cada persona cuyo panel quedó vacío
        ["invitacionesDeNoche", async () => (await import("./avisos")).barrerInvitacionesDeNoche()], // E-2 · la invitación al equipo mandada de noche sale a las 7 AM
        ["depositoSobra", async () => (await import("./deposito-sobra")).barrerSobras()],
        ["depositoTope", async () => (await import("./deposito-tope")).barrerTopes()], // Hogar (0835) · el depósito que pasó del tope del estado al aprobar
        // 23 dic (decisiones DE y EB, subida 2) · Lo que nadie aceptó de quien ya no sigue se cancela y su dinero vuelve; y la visita pagada de un plan que nadie marcó. Antes del aviso «negociosIdos».
        // 24 dic (S-46, decisión IY) · Lo que falte de un negocio frenado por seguridad: cancelar lo no recibido, devolverlo y avisar. Antes de «partesCierre».
        ["frenados", async () => (await import("./frenar-negocio")).barrerFrenados()],
        ["partesCierre", async () => (await import("./partes-cierre")).barrerCierres()],
        ["planesSinDar", async () => (await import("./planes")).barrerVisitasSinDar()],
        // 23 dic (H-1b, P2) · El negocio que dejó de dar servicio: la renta que nadie recogió se cierra y cada cliente con algo vivo recibe un aviso, uno por negocio.
        ["viviendaTextos", async () => (await import("./vivienda-textos")).barrerTextosVivienda()],
        ["rentasNoRecogidas", () => rentas.barrerNoRecogidas()],
        // Br-2 · Vivienda justa: cada texto que cambió en un negocio de Bienes Raíces, o un cuarto que se ofrece en Comunidad, se revisa; y todo, con cada frase nueva.
        ["negociosIdos", async () => (await import("./negocio-se-fue")).barrerNegociosIdos()],
        ["velorios", async () => (await import("./velorio")).barrerVelorios()],
        // Fiestas: «Libre este sábado» (filtro y tarjeta) cambia solo cuando cambia el día en la ciudad.
        // Fiestas, el día (FI-1a): el «no llegó» y el «no estaba» que nadie cerró, y la devolución que se cortó a medias.
        ["fiestasElDia", async () => (await import("./fiestas-dia")).barrerDia()],
        ["fiestasDia", async () => (await import("./fiestas")).barrerDiaFiestas()],
        // Noche (4na): la tarjeta y los filtros cambian cuando cambia la noche (6 AM) o la fila deja de ser «ahora».
        ["noche", () => noche.barrerNoche()],
        // Noche (4nc): mesas sin respuesta, otra hora sin respuesta y «pasó la noche» a las 6 AM.
        ["nocheReservas", () => nocheR.vencerNoche({})],
        // Educación (4ea): la tarjeta y los filtros cambian cuando cambia el día (un grupo que empezó ya no es «el próximo»).
        ["edu", () => edu.barrerEdu()],
        // Niños (4eb): la tarjeta y los filtros del día, y borrar los datos de los niños 30 días después de terminar.
        ["ninos", () => ninos.barrerNinos()], ["ninosPurga", () => ninosP.purgarNinos()], ["ninosCitas", () => ninosP.cifrarCitasDeNinos()],
        // Ni-1 · «¿Sigue viniendo?»: la inscripción de un niño sin fecha de fin; sin respuesta, termina sola.
        ["ninosSigue", async () => (await import("./ninos-sigue")).barrerSigue()],
        // S-2 · Profesionales: «Consulta hoy · 4 PM» de la tarjeta sale de su agenda; sin hora libre, no sale.
        ["proximaHora", async () => (await import("./proxima-hora")).barrerProximaHora()],
        // Hogar H-3: el seguro o la licencia que venció no escribe nada; su filtro se quita aquí (la página ya no lo dice desde ese día).
        ["filtrosHogar", async () => (await import("./confianza")).refrescarFiltrosHogar()],
        // Hogar H-3: la visita confirmada de un servicio con permiso cuya licencia venció: se marca, se avisa una vez y el cliente puede cancelar sin costo.
        ["citasLicencia", async () => (await import("./cita-licencia")).barrerCitasLicencia()],
        // Hogar H-3: «No me siento seguro» sin nadie que tome el caso: suena a la siguiente persona de guardia.
        ["guardia", async () => (await import("./guardia")).llamarGuardia()],
        // Deporte (4ec): la tarjeta y los filtros del día (la fecha límite de la liga, la temporada que empezó).
        ["deporte", () => dep.barrerDeporte()],
        // Iglesias (4ia): la tarjeta y los filtros del día («Se acabó por hoy» se apaga solo al cambiar el día en la ciudad).
        ["fe", () => fe.barrerFe()],
        // Iglesias, Ig-6: los turnos de la ayuda. Lo que se borra a los 7 días, el conteo del día, lo que el lugar soltó y los dos avisos.
        ["turnos", async () => (await import("./turnos")).barrerTurnos()],
        // Bienes Raíces (4ib): las horas de visita 14 días adelante, las que ya pasaron se cierran, la tarjeta y los filtros del día.
        ["inmuebles", () => inm.barrerInm()],
        // Venta de Autos (4ic): el recálculo por lotes si cambió el tope o el impuesto, y los totales, la tarjeta y los filtros del día.
        ["autos", () => autos.barrerAutos()],
        // Inscripciones (4ee): sin respuesta a tiempo, empieza, recordatorio, terminó, baja de membresía a las 72 h y ofertas de la lista.
        ["inscripciones", () => insc.vencerInsc({})],
        // Visitas y pruebas de manejo (4ie): sin respuesta a las 4 h hábiles (nunca después de la hora − 1 h), «Pasó» a las 24 h si nadie marca
        // (abre la reseña), recordatorio 2 h antes, avisos de «ya no está disponible», horas de prueba 14 días adelante y la purga a los 30 días.
        ["visitas", () => vis.barrerVisitas({})],
        ["visitasLicencia", () => vis.avisarSinLicencia()], // S-58 · la prueba de manejo confirmada de un dealer cuya licencia dejó de valer
        // Licencias (4ig; todas las categorías desde 9n-7): la verificada cuya revisión vence en 14 días o ya venció vuelve a la cola «Licencias».
        ["licencias", () => lic.barrerLicencias()],
        // Licencia de licor (9al-1): avisos a 30/7/1 días, la vencida a la cola con prioridad alta y el derivado alcohol_ok (la venta se apaga sola por fecha).
        ["licenciasFecha", () => lic.barrerLicenciasFecha()], // CA-7a · la licencia con fecha avisa a 30, 7 y 1 día y al vencer
        ["especialidades", async () => (await import("./especialidad-servicio")).barrerEspecialidades()], // S-91 · el plazo y el aviso de los servicios sin especialidad
        ["licenciasAlcohol", () => lic.barrerLicenciasAlcohol()],
        // 9al-6 · La vuelta sin ID de un pedido con alcohol que se cerró como devuelto y cuyo dinero no terminó (mercado sin cobrar, comida sin su devolución).
        ["alcoholVueltas", async () => (await import("./alcohol-entrega")).barrerVueltasAlcohol()],
        // Comunidad (5b): las encuestas que vencieron se cierran y el resultado se avisa una vez a quien la publicó y a quienes votaron.
        ["cerrarEncuestas", () => com.barrerEncuestas()],
        // Moderación (5d): reseñas en ráfaga sin transacción (respaldo de la revisión al guardar) y redes de cuentas (votos y seguidores
        // desde un mismo dispositivo) → caso en «Reportes de usuario».
        ["moderacion", () => mod.barrerModeracion()],
        // Hoy en el barrio y la cuenta oficial (5e): quien sigue a un negocio recibe una vez «Hoy en un negocio que sigues» cuando una
        // novedad entra a Hoy (también la programada al salir), y si una oficial programada y fijada ya salió, queda una sola fijada.
        // 9n-11 · Novedades que se repiten: la que dejó de verse vuelve a salir el siguiente día que toca (se salta los días que cierra).
        ["novedadesRepetir", async () => (await import("./novedades")).repetirNovedades()],
        ["hoyGuardados", () => hoy.avisarHoyGuardados()], ["fijadaUna", async () => (await db().query<{ n: number }>(`select com_fijada_una() as n`)).rows[0]?.n ?? 0],
        // Tabla del Barrio (5f): el mes que terminó queda congelado (desde ahí, 72 h para excluir) y el día 3 se cierra solo si nadie lo
        // cerró (posiciones, insignia del mes, plazas de General y el aviso a los 3 primeros). Los invitados que ya participan cuentan
        // para Capitán.
        ["tablaCongelar", () => tab.congelarMeses()], ["tablaCerrar", () => tab.cerrarPendientes()], ["referidos", () => inv.referidosActivos()],
        // Cupones por monedas (5g): los códigos que vencieron sin usarse pasan a vencidos y sus monedas vuelven (asiento inverso), con aviso.
        ["vencerCupones", () => cup.vencerCupones()], ["resumenComunidad", () => av.resumenComunidad()],
        // Eventos (6b): el RSVP guarda el lugar hasta las puertas + rsvp_guarda_min (después vence y el lugar se libera); al abrir puertas,
        // el aviso de hasta cuándo se guarda; el día antes, el recordatorio a quien va y a quien guardó el evento (una vez por fecha).
        ["rsvpVencer", () => rsvp.vencerRsvp()], ["evtRecordatorios", () => rsvp.barrerRecordatoriosEvt()],
        // Boletos (6c): el apartado vence a evt_apartado_min (la existencia vuelve y la autorización sin orden se libera); una compra
        // cortada entre la orden y la captura se captura o se anula (nada se cobra sin boleto).
        ["evtApartados", () => bol.vencerApartados()], ["boletosReparar", () => bol.repararBoletos()],
        // C-7c · El pastel a la medida: el pedido de precio sin respuesta en 24 h y el precio que venció se cierran con aviso; lo personal de los que no se pagaron se vacía a su plazo.
        ["medidas", async () => (await import("./medida")).barrerMedidas()], ["medidasVaciar", async () => (await import("./medida")).vaciarMedidas()],
        // C-10 · Comida por semana: el menú que falta, el aviso de un día antes, el corte (un solo cobro por persona y semana), la segunda vez y lo que se devuelve.
        ["camiones", async () => (await import("./camion")).barrerCamiones()], // C-9 · paradas: si no ha llegado, si cambió de lugar, lo que se devuelve y las que se repiten
        ["semanas", async () => (await import("./semana-cobro")).barrerSemanas()],
        // C-8a y C-8b · Catering, chef, barra y camión para un evento: lo que vence, el aviso y el cobro del resto, la segunda vez, el recordatorio y el final.
        ["catering", async () => (await import("./catering-cobro")).barrerCatering()], ["chefSemanas", async () => (await import("./chef-semana")).barrerChefSemanas()], ["cateringVaciar", async () => (await import("./catering-cobro")).vaciarCatering()], ["mesasQr", async () => (await import("./mesa-qr-cobro")).barrerMesas()], // C-11b · rondas sin contestar y cuentas olvidadas (sin cobrar nada)
        // F-2 · El Fogón: los carritos vencidos vuelven a su venta y su autorización sin pedido se suelta; lo que quedó a medias al cancelar una venta se termina.
        ["fogonApartados", async () => (await import("./fogon")).vencerFogon()], ["fogonEspera", async () => (await import("./fogon-espera")).barrerEsperaFogon()], ["fogonAbre", async () => (await import("./fogon-cliente")).avisarFogonAbierto()], ["fogonEnlaces", async () => (await import("./fogon-enlace")).purgarEnlaces()], ["fogonAvisos", async () => (await import("./fogon-avisar")).barrerAvisosFogon()], ["fogonCancelar", async () => (await import("./fogon-panel")).terminarVentasCanceladas()], ["fogonLiquidar", async () => (await import("./fogon-liquidacion")).barrerLiquidacionesFogon()],
        // Después de comprar (6d): lo que nadie recibió a tiempo vuelve a quien lo mandó (QR nuevo); las ofertas de la lista de espera
        // que vencen pasan a la siguiente y lo libre se ofrece en orden; una devolución de boletos que Stripe no hizo se reintenta con su llave.
        ["bolTransferencias", () => desp.vencerTransferencias()], ["espera", () => espera.barrerEspera()], ["bolDevoluciones", () => desp.barrerDevolucionesBoletos()],
        // 9t · Las devoluciones de un cobro (devolverPago: negocio, Colas, Transacciones, Soporte y las políticas) en dos pasos: la que quedó pendiente
        // (el proceso murió antes de la pasarela o entre su «sí» y el cierre, o Stripe no contestó) se pregunta otra vez con la MISMA llave (una sola
        // devolución), se cierra o queda fallida con su saldo libre; pasadas 23 h, alerta al equipo de dinero.
        ["devolucionesPago", () => cobros.barrerDevolucionesPago()],
        // C-7a · La propina de después: la que quedó retenida se cobra, y la de un pedido devuelto entero vuelve.
        ["propinas", async () => (await import("./propina-despues")).barrerPropinas()],
        // 24 dic · El depósito de una cita confirmada que no se cobró al momento: cuando el reintento lo cobra, o ya no se puede, se le dice una vez a cada quien.
        ["citasDeposito", async () => (await import("./cita-deposito")).barrerDepositos()],
        // 25 dic · Un pedido aceptado cuya tarjeta no se dejó cobrar: a quien pidió y al negocio, una vez, si no se les pudo decir al momento.
        // 25 dic · Lo que el banco no contestó al retener y nadie volvió a intentar; y las alertas de retenciones que ya son de una operación guardada.
        ["tarjetasSinRespuesta", async () => (await import("./pagos/pasarela")).barrerSinRespuesta()],
        ["sueltasGuardadas", async () => (await import("./guardia-retencion")).cerrarSueltasGuardadas()],
        ["pedidosSinCobro", async () => (await import("./pedido-sin-cobro")).barrerSinCobro()],
        // P-2 · Un encargo que ya no va y resultó cobrado (la captura iba en camino al cancelar) se devuelve completo, una vez.
        ["encargosSinDevolver", async () => (await import("./encargos")).barrerEncargosSinDevolver()],
        // P-3 · Lo retenido de un pedido al por mayor que ya no va y sigue en la tarjeta.
        ["mayoreoSinSoltar", async () => (await import("./encargos")).barrerMayoreoSinSoltar()],
        // A-1 · Un pedido que salió y no se entregó (comida, mercado y tienda): si el proceso murió al cerrarlo, su dinero y sus avisos se terminan aquí.
        ["noEntregados", async () => (await import("./encargo-no-entregado")).barrerNoEntregados()],
        // A-1 · Un pedido con envío que sigue «En camino» demasiado: el aviso al negocio (una vez) y, más tarde, la alerta al equipo, que se cierra sola.
        ["cierreSinCancelar", async () => (await import("./pedido-cancelar")).avisarCierreSinCancelar()],
        // S-89 · Un pedido o un encargo aceptado que llega a su hora sin estar listo, y el listo que nadie recoge: avisos, otra hora, el equipo y su cierre.
        ["pedidosTarde", async () => (await import("./pedido-tarde")).barrerPedidosTarde()],
        // C-11a (1281) · La tarjeta en garantía de una mesa: los avisos que se deben, el cobro a las 48 horas, la devolución y lo que se suelta.
        ["garantiasMesa", async () => (await import("./mesa-garantia")).barrerGarantias()],
        ["entregasTarde", async () => (await import("./entrega-tarde")).barrerEntregasTarde()],
        // TIE-0 · S8 · Lo de una tienda ya pagado que nadie recoge: avisos el día y a los 3 días; pasados los días de la tienda, la cola del equipo. No mueve dinero.
        ["sinRecoger", async () => (await import("./sin-recoger")).barrerSinRecoger()],
        ["mercadoSinCerrar", async () => (await import("./entrega-tarde")).barrerMercadoSinCerrar()],
        // P-2 · Los encargos aceptados: el que llega a su día de preparación pasa a «En cocina» (una vez), el recordatorio al negocio y el cobro que quedó
        // pendiente al aceptar (con su aviso y su recibo).
        ["encargos", async () => (await import("./encargos-ciclo")).barrerEncargos()],
        // 21 dic (mandato D de Auto, cambio 14) · El vehículo de las citas de antes (operations.vehicle_id), por tandas y se apaga solo al terminar.
        ["vehiculosRelleno", async () => (await import("./vehiculos")).rellenarVehiculoCitas()],
        // 21 dic (mandato D de Auto, cambios 16 y 24b) · «Te espera tu OK»: y 24 dic: el de la hora límite y, si nadie contesta, el silencio cuenta como «no» (lib/estimado-silencio.ts). Solo de día.
        ["estimadoEspera", async () => (await import("./estimado-silencio")).barrerEstimadosSinRespuesta(citas.AVISOS)],
        // 21 dic (mandato D de Auto, D-4) · Recordatorios del carro (una vez por ciclo, en la hora local) y retiros nuevos para el modelo y año (cambio 20).
        ["vehRecordatorios", async () => (await import("./recordatorios-veh")).barrerRecordatoriosVeh()],
        // 23 dic (Hogar H-7) · Recordatorios de la casa: una vez por ciclo, en la hora de la ciudad de la persona.
        ["casaRecordatorios", async () => (await import("./recordatorios-casa")).barrerRecordatoriosCasa()],
        ["vehRetiros", async () => (await import("./recordatorios-veh")).barrerRetirosVeh()],
        // 25 nov (revisión de 621f214) · La cancelación tarde cobrada que quedó sin su regla (el proceso se cortó) y el aviso de lo aplicado que no quedó.
        ["cobradasTarde", () => cobros.barrerCobradasTarde()],
        // S-82 · Lo que se debe devolver y todavía no volvió, y lo que nadie llegó a decir (el proceso se cortó).
        // 24 dic · Las disputas guardadas como perdidas, una pregunta al banco por cada una: la consulta que cerró sin quitar dinero se corrige.
        ["consultasDelBanco", async () => (await import("./disputas")).revisarConsultas()],
        // TIE-0 · S4 · Un apartado soltado cuyo aviso no quedó: el mismo aviso, antes de que «deudas» mande el suyo, que solo habla de la tarjeta.
        ["soltados", async () => (await import("./apartado-soltar")).barrerSoltados()],
        ["deudas", async () => (await import("./devolucion-sola")).barrerDeudas()],
        // Cambios del evento y dinero del organizador (6e): las cancelaciones que quedaron a medias siguen (devolución total por orden, una vez)
        // con sus avisos; la liquidación del martes por fecha (retener o transferir; la base decide los montos); lo que quedó en camino se
        // reintenta con la misma llave; un ajuste sin liquidación siguiente revierte la transferencia.
        // Series (6f): las fechas que el horizonte de Configuración ya alcanza se crean solas (evt_dias_adelante) y las que pasaron quedan 'done'.
        ["evtSeries", () => ser.extenderSeries()],
        // La puerta (6g): las sesiones que quedaron abiertas después de la ventana del día se cierran solas; una hora antes de las puertas,
        // a los porteros de ese evento les llega «Hoy escaneas en la puerta» (una vez por fecha y portero).
        ["puertaSesiones", () => pta.vencerSesionesPuerta()], ["puertaAbre", () => pta.barrerPuertaAbre()],
        // Sin conexión (6h): el paquete de una puerta vence al final de la fecha + puerta_paquete_h (queda revocado; el teléfono lo borra).
        ["puertaPaquetes", () => paq.vencerPaquetes()],
        // Evento privado (6i): sin respuesta a tiempo, propuesta o cambio que vencen, el recordatorio del día antes, «Pasó el evento» y las
        // devoluciones que Stripe no hizo (con la misma llave: una sola).
        ["eventoPrivado", () => evp.vencerEvp({})],
        // Avisos de Eventos (6j): «Mañana» y «¡Es hoy!» a quien tiene boletos (desde evt_recordatorio_hora) y «Tu evento casi se agota» al
        // organizador (evt_aforo_aviso_pct); cada uno una vez (evt_avisos_enviados).
        ["bolRecordatorios", () => eav.barrerRecordatoriosBoletos()], ["evtAforo", () => eav.barrerAforoEvt()],
        // Soporte (7b): un caso que pasó su plazo (horas hábiles del equipo) sin respuesta sube a prioridad alta y se avisa a quien lo tiene.
        ["soporte", async () => (await import("./soporte-equipo")).barrerSoporte()],
        // El Compa (7c): cerrar conversaciones sin mensajes (compa_conv_cierra_h), vencer acciones sin confirmar y soltar reservas del tope que
        // nunca volvieron (proceso caído).
        ["compaConversaciones", async () => (await import("./compa/conversacion")).cerrarConversaciones()],
        ["compaAcciones", async () => (await import("./compa/acciones")).vencerAcciones()],
        ["compaReservas", async () => { await db().query(`select compa_soltar_reservas(10)`); }],
        // AO · Anfitriones del barrio: las voces de la casa publican lo propio de la app y responden lo que nadie contestó, con los cupos de su ciudad.
        // Nada de lo que hace un vecino espera esto (corre aquí, aparte); si el modelo falla o se pasó el tope, no se publica. Y las reservas de su tope
        // que nunca volvieron (proceso caído) se sueltan.
        // AO 5b · Antes, las fuentes de noticias: el lector seguro lee las que ya les toca (tope por pasada, espera por fuente y respaldo si fallan) y
        // vacía por retención lo que no se publicó. Lo publica después la tarea de los anfitriones, dentro del cupo de cada ciudad.
        ["anfitrionesFuentes", async () => (await import("./compa/noticias")).barrerFuentes()],
        ["anfitriones", async () => (await import("./compa/anfitriones")).barrerAnfitriones()],
        ["anfitrionesReservas", async () => { await db().query(`select anf_soltar_reservas(10)`); }],
        // 7f · Respuestas automáticas que se quedaron esperando (el proceso que contestaba se cayó: su reclamo vence a los 90 s). Si El Compa ya no
        // contesta ahí, sale lo de siempre (la respuesta fija, si el negocio la tiene).
        ["compaRespuestasAuto", async () => (await import("./compa/respuesta-auto")).contestarPendientes()],
        // 7g · Un borrador del copiloto que nadie envió en un día queda «descartado» (nada se borra; las cifras de El Compa lo cuentan).
        ["compaBorradores", async () => { await db().query(`update compa_drafts set used = 'discarded' where used is null and at < now() - interval '1 day'`); }],
        // 7h · WhatsApp y SMS: una entrada que no se procesó (el proceso se cayó) se retoma (la respuesta tardía respeta las horas de silencio y
        // la ventana de 24 h); pasada la retención se vacían el texto y el teléfono cifrado del registro de entrada y salida.
        ["compaCanales", async () => (await import("./compa/canales")).barrerCanales()],
        // 7i · La purga por retención: las conversaciones de El Compa cerradas hace más de compa_retener_meses quedan en cifras, y a los 30 días
        // de borrar una cuenta (D5) se vacían sus casos de Soporte, sus conversaciones y las fotos de esos casos (nada se borra de la base).
        ["compaRetencion", async () => (await import("./compa/purga")).barrerRetencion()],
        // 8c · Push: lo que se quedó «enviando» vuelve a la cola, los reintentos que tocan salen (espera creciente), lo vencido (push_ttl_h) se
        // deja y su SMS de respaldo sale (una vez), y los tokens sin uso (push_inactivo_dias) vencen. Idempotente.
        ["push", async () => (await import("./push/cola")).barrerPush()],
        // 8f · «Errores en vivo»: grupo nuevo, pico o regresión por build → aviso a los Admins (una vez por grupo, tipo y build), y la purga de los
        // errores y cierres de más de errores_retener_dias. Y el programa beta: los testers de TestFlight que esperan a Apple o quedaron a medias.
        ["errores", async () => (await import("./errores/vivo")).barrerErrores()],
        // 8e · La purga de la ruta del repartidor: posiciones de más de ubic_retener_dias (14 por defecto); la entrega queda con su resumen.
        ["ruta", async () => (await import("./ruta")).purgarRutas()],
        // 9w-1 · Las cotizaciones que nunca fueron tramo pierden recogida y entrega a los ubic_retener_dias (privacidad; los montos quedan).
        ["cotizaciones", async () => (await import("./reparto-tarifas")).purgarCotizaciones()],
        // 9w-2 · El dinero de los repartidores independientes: el pago del lunes (una vez por persona y semana), los pagos creados que faltan mandar, los
        // fallidos (se revierte la transferencia y se avisa), las devoluciones de tramos pendientes y si el saldo es la suma del libro. Y el costo de Connect
        // del mes contra su aviso. Con «repartidor.dinero» apagado no hay nada que hacer (la base no deja crear cobros ni pagos).
        ["pagosRepartidor", async () => (await import("./repartidor-dinero")).barrerPagos()],
        ["costoConnect", async () => (await import("./repartidor-dinero")).costoConnect()],
        // 9w-12j3 · Los ajustes al saldo por aprobar que nadie decidió en reparto_ajuste_vence_dias quedan vencidos (no entran al libro; nada se borra).
        ["ajustesVencer", async () => (await import("./repartidor-dinero")).vencerAjustes()],
        // 9w-5 · Los papeles del independiente: vence lo que pasó su fecha y PAUSA a quien se quedó sin papeles, avisa a 30, 7 y 1 día, manda el aviso
        // final de las decisiones adversas cuya espera terminó y purga los archivos que ya no valen (docs_rep_retener_dias).
        ["papeles", async () => (await import("./repartidor-papeles")).barrerPapeles()],
        // 9w-6 · La llamada con número oculto: vence los intentos (60 s), cierra lo que quedó sin aviso de Telnyx, vacía las huellas de más de un día y
        // mira el costo del mes (alerta voz_cost al 80 % del tope; al 100 % la base ya no deja llamar).
        ["llamadas", async () => (await import("./llamada")).barrerLlamadas()],
        // 8g · Wallet: los avisos a Apple y Google que quedaron pendientes o con reintento, y el certificado del pase que vence.
        ["pases", async () => (await import("./pases/pases")).barrerPases()],
        ["beta", async () => (await import("./beta")).barrerBeta()],
        // 8d · Llaves de acceso: los retos vencidos hace más de un día se purgan (un uso y 2 minutos de vida; después no sirven para nada).
        ["llaves", async () => (await import("./llaves/llaves")).purgarRetos()], ["llavesAccion", async () => (await import("./llave-servidor")).purgarLlaves()],
        // 8h · La tubería de las tiendas: TestFlight (Apple procesó → grupo interno), Play interno pendiente, pedidos que terminaron y los jti vencidos.
        ["tiendas", async () => (await import("./tiendas/tuberia")).barrerTiendas()],
        // 9b-3 · La escala: los meses de la analítica (particiones), su resumen por día y su retención (eventos_retener_meses); el vocabulario de
        // búsqueda cada hora; los contadores compartidos de los topes (rate_counters) de más de un día.
        ["analitica", async () => (await import("./eventos")).analiticaAlDia()], ["analiticaComunidad", async () => (await import("./analitica-derivados")).comunidadAlDia()],
        ["contenidoTotales", async () => (await import("./admin-contenido")).contenidoAlDia()], ["comunidadCifras", async () => (await import("./analitica-derivados")).comunidadCifrasAlDia()],
        // 9g · La Analítica completa: los derivados (metricas_* y las tablas de Eventos, El Compa y Soporte: 40 días cada 10 min, la historia una vez al
        // día), los reportes programados por correo (8:00 AM) y el reporte diario al fundador (7:30 AM; si a las 8:00 no salió, la alerta). En este orden:
        // el reporte lee los derivados recién hechos.
        ["metricas", async () => (await import("./analitica-derivados")).barrerAnalitica()],
        ["reportes", async () => (await import("./reportes")).barrerReportes()],
        ["reporteDiario", async () => (await import("./reporte-diario")).barrerReporteDiario()],
        ["buscarVocab", async () => (await import("./buscar")).vocabularioAlDia()],
        ["topes", async () => (await import("./topes")).purgarTopes()],
        // 9w-12j3 · El tope por conexión de los links de Envíos y Mandao: las huellas de conexión de más de 2 horas se purgan (link_ip_counts, 0295).
        ["linksConexion", async () => (await import("./link-ip")).purgarConexiones()],
        // 9d · Tus datos: la purga de las cuentas a los 30 días por el mapa (D5), armar los archivos pedidos (Descargar mis datos y el del negocio)
        // y sacar del almacén lo bajado o vencido, y las retenciones de Configuración › Retención (escaneos, documento del reclamo, sesiones,
        // búsquedas y códigos de entrada).
        ["datosPurga", async () => (await import("./datos/purgar")).purgarVencidas()],
        ["datosArchivos", async () => (await import("./datos/exportar")).armarPendientes()], ["datosArchivosVencer", async () => (await import("./datos/exportar")).vencerExportaciones()],
        ["retenciones", async () => (await import("./datos/retener")).barrerRetenciones()],
        // 9j · Sistema › Salud: lo que se mide cada 5 minutos (la base, el barrido, la cola del push, el disco y los errores; health_checks, 30 días) y
        // las llaves del llavero que vencen en 30 días o vencieron (aviso a los Admins, una vez por llave, versión y etapa).
        ["salud", async () => (await import("./sistema/salud")).medirSalud()], ["llavesVencen", async () => (await import("./sistema/salud")).avisarLlavesQueVencen()],
        // Va-1f · Las reglas por estado de Venta de Autos que faltan, vencen o son del año pasado: aviso a los Admins, una vez por motivo.
        ["reglasDealer", async () => (await import("./admin-dealer-estado")).avisarReglasDealer()],
        // 9o · Producción como código: el aviso al equipo de cada vuelta atrás o despliegue que no salió (una vez), la alerta crítica si la restauración de
        // prueba falló o no corrió en 8 días (solo producción; guardián respaldoRestaurado) y el anuncio a los vecinos antes de un mantenimiento programado.
        ["despliegues", async () => (await import("./sistema/despliegues")).avisarDespliegues()], ["respaldosVigilar", async () => (await import("./sistema/despliegues")).vigilarRespaldos()],
        ["mantenimientoAviso", async () => (await import("./sistema/despliegues")).avisarMantenimiento()],
        // 9h · Crecimiento: las campañas que ya tocan salen por partes (nunca de noche; con permiso y tope), y los negocios traídos por un promotor que ya
        // llegaron a sus pedidos o citas califican.
        ["campanas", async () => (await import("./crecimiento/campanas")).campanasProgramadas()],
        ["promotores", async () => (await import("./crecimiento/promotores")).calificarReferidos()],
        // C-002 · Patrocinados: empiezan los reservados, vencen los que terminaron (renovando los que lo piden: cobra y, si no puede, termina y avisa),
        // se avisa a quien pidió «Avísame» cuando hay puesto y se ponen al día los pedidos que llegaron por el patrocinio.
        ["patrocinios", async () => (await import("./patrocinio")).barrerPatrocinios()],
        // C-003 · Patrocinados de Eventos: termina el de un evento cancelado o que ya pasó, empieza lo reservado, vence (o renueva) y avisa a quien espera.
        ["patrociniosEventos", async () => (await import("./patrocinio-evento")).barrerPatrociniosEventos()],
        // 9k · Dinero real listo: la conciliación de ayer a su hora (una vez) y su vigilante, las verificaciones del banco (3-D Secure) que vencieron, los
        // pagos al banco del martes (simulador; con Stripe paga Stripe), las alertas que Stripe nunca hace y el proceso del plan Pro cada hora aunque
        // nadie abra el panel (L377: el día 30 llega igual).
        ["conciliacion", async () => (await import("./conciliacion")).conciliarAyer()], ["conciliacionVigilar", async () => (await import("./conciliacion")).vigilarConciliacion()],
        // 9dd-10 · El aviso a los negocios de un cambio de comisión programado (Comisiones o Márgenes), una vez por negocio y cambio, lo que falte.
        ["avisoComision", async () => (await import("./comision-aviso")).avisarCambiosDeComision()],
        // ADM-40 · Y el de una comisión programada que se anuló, a quien recibió el primero.
        ["avisoComisionAnulada", async () => (await import("./comision-aviso")).avisarComisionesAnuladas()],
        ["retencionesVivas", async () => (await import("./cobro-dicho")).vigilarRetenciones()],
        ["cobrosPorDecir", async () => (await import("./cobro-dicho")).barrerCobrosPorDecir()],
        ["verificaciones", async () => (await import("./pagos/verificacion")).vencerVerificaciones()], ["tarjetasDesligar", async () => (await import("./tarjeta-depende")).barrerDesligues()], ["pagosAlBanco", async () => (await import("./pagos-banco")).pagarAlBanco()],
        // 9t2 · Pausar o reanudar los pagos al banco se anota antes de Stripe: lo que Stripe no confirmó se le vuelve a pedir (fijar un estado).
        ["pausasStripe", async () => (await import("./pagos-banco")).sincronizarPausas()],
        // E1 (LAUNCH 966) · El saldo de las cuentas conectadas con dinero que volvió hace poco (cada 15 min como mucho; alerta connected_negative).
        ["saldoConectadas", async () => (await import("./saldo-conectadas")).vigilarSaldos()],
        ["alertasDinero", async () => (await import("./dinero-alertas")).barrerAlertasDinero()], ["planPro", async () => (await import("./suscripcion")).procesar()],
        // 9t3 · Los cobros de Pro que quedaron en camino (Stripe no contestó o el proceso murió) se terminan con su llave; pasadas 23 h, la alerta.
        ["cobrosPro", async () => (await import("./suscripcion")).barrerCobrosPro()],
        ["proSube", async () => (await import("./suscripcion")).avisarSubidasPro()],
        // 23 dic (plan cta2) · Lo que esperaba al banco de quien ya no puede pagar un negocio se suelta (o se devuelve), y los traspasos que vencieron.
        ["verificacionesDelAnterior", async () => (await import("./suscripcion")).barrerVerificacionesDelAnterior()],
        ["traspasos", async () => (await import("./traspaso")).barrerTraspasos()],
        // 9t4 · Los demás cobros con tarjeta guardada (planes del Hogar, rentas, renovaciones de patrocinios) que quedaron en camino, igual.
        ["cobrosFuera", async () => (await import("./cobro-fuera")).barrerCobrosFuera()],
        // 9t6 · Las renovaciones de retenciones cuya vieja ya no está retenida (la renta o la cita se cerraron mientras iban en camino; las demás las recorre
        // el barrido de su flujo) y las devoluciones de lo que Stripe hizo de más (decididas en una gateway_review): con su llave y, después, preguntando.
        ["renovaciones", async () => (await import("./renovar-retencion")).barrerRenovaciones()],
        ["devolucionesSobra", async () => (await import("./revision-pasarela")).barrerDevolucionesSobra()],
        // 9w-12n1 · Y las reversiones de lo que sobró de un pago a un repartidor con varias transferencias en Stripe («Revertir lo que sobra»).
        ["reversionesVarios", async () => (await import("./revision-pasarela")).barrerReversionesVarios()],
        // 9l · Avisos y canales: los reintentos del SMS (el único camino) y su retención, la retención del correo a Soporte, pedido tarde, «ya publicó», «Avísame
        // cuando haya», la prueba de Pro (día 20 y último, 10 AM) y el resumen de la semana (lunes, 9 AM). Cada aviso una vez (notif_once).
        ["canales9l", async () => (await import("./canales/barrido")).barrerCanales9l()],
        ["sms", async () => (await import("./sms")).reintentarSms()], ["correoEntrante", async () => (await import("./correo/entrante")).purgarCorreoEntrante()],
        // 9i · Ciudades: el aviso «tu ciudad abrió» a la lista de espera de la ciudad que abrió el asistente, por partes, de 9 AM a 9 PM de la ciudad, una vez.
        ["avisoApertura", async () => (await import("./ciudades/aviso")).avisarAperturas()],
        // 9m · Lo del vecino: «Avísame de nuevas vacantes» (una vez por vacante, 9 AM–9 PM, ≤ 3 al día) y «Lo que más mencionan» (temas de las reseñas).
        ["vacantes", async () => (await import("./alertas")).barrerVacantes()], ["temasResenas", async () => (await import("./temas")).rehacerTemas()],
        // 9t · «Avísame si se libera» de una mesa: a quien le quedó libre su hora se le guarda la mesa y se le avisa una vez (vence lo que pasó).
        ["esperaMesas", async () => (await import("./mesa-espera")).barrerEsperaMesas()],
        // C-11a · La fila de hoy: al cerrar el local, los que esperaban salen y se les dice; el nombre anotado en la puerta se borra a las 24 horas.
        ["filaHoy", async () => (await import("./fila-hoy")).barrerFila()],
        // 9n · Repartidor y colas: las ofertas que vencieron (el negocio lo sabe), la foto de la entrega a los días de Configuración y el «tomado» que vence.
        // C-6 · Las fotos de una carta ya leída o que nadie mandó a leer salen del almacén, la lectura colgada caduca y el borrador sin aplicar se borra a los 30 días.
        ["cartaPurga", async () => (await import("./carta-foto")).barrerCartas()],
        ["ofertas", async () => (await import("./repartidor-ofertas")).vencerOfertas()], ["fotosEntrega", async () => (await import("./repartidor-barrido")).purgarFotosEntrega()],
        // 0829 · Un cobro en efectivo que subió tarde y nadie ha decidido: se le recuerda al negocio (2 h), pasa a la cola del equipo (24 h) y a la alerta (72 h). Nunca se decide solo.
        ["cobroTardio", async () => (await import("./cobro-tardio")).barrerCobrosTarde()],
        ["colasTomado", async () => (await import("./repartidor-barrido")).soltarTomados()],
        // 9w-4 · El despacho por tramos: lo programado empieza a buscar, las ofertas vencen en la base, «nadie lo tomó» suelta el dinero y avisa, y cada
        // tramo buscando recibe su siguiente ronda.
        ["despacho", async () => (await import("./repartidor-ofertas")).barrerDespacho()],
        // 9w-12c · El Mandao de quien lo pide: el «cada semana» la víspera, la cancelación a medias, la captura al «Recogí» que no salió y la foto de lo
        // que mandas que ningún Mandao tomó (lib/mandao-barrido.ts).
        ["mandao", async () => (await import("./mandao-barrido")).barrerMandao()],
        // 9w-9c · El punto de cada paso de un tramo y la llegada estimada de cada oferta vencen con la ruta (ubic_retener_dias): se vacían, las filas quedan.
        ["posicionIndirecta", async () => (await import("./repartidor-ofertas")).purgarPosicionIndirecta()],
        // 9t · Mensajes: la foto que se subió y no se mandó en 24 h sale del almacén privado (la fila queda con purged_at).
        ["fotosSinEnviar", async () => (await import("./mensajes-purga")).purgarFotosSinEnviar()],
        // Seguridad · S-08 (9al-13) · La foto de la constancia RAMP retirada, rechazada o vencida sale del almacén privado a los 30 días (0451).
        ["rampPurga", async () => (await import("./alcohol-ramp")).purgarRamp()],
        // Fotos a la medida (decisión AI): las fotos públicas de antes (o a las que les faltó alguna variante) reciben sus variantes WebP, de a una
        // tanda por minuto (lib/fotos-variantes.ts; guardián fotosConVariantes).
        ["fotosVariantes", async () => (await import("./fotos-variantes")).barrerVariantes()],
        // Revisión automática de las fotos públicas (decisión AJ): las retenidas vuelven a pasar por las capas por tandas (con tope de intentos y el tope
        // de gasto de la capa 2), y se sueltan las reservas de la capa 2 que nunca volvieron (foto2_soltar_reservas). lib/fotos-revision.ts.
        ["fotosRevision", async () => (await import("./fotos-revision")).barrerRevision()],
        // Seguridad · S-47 · Lo retenido por protección de menores: su copia aparte y sus datos si faltaban, lo público fuera, y la copia de lo levantado.
        ["retencion_legal", async () => (await import("./retencion-legal")).barrerRetenciones()],
        // Fotos a la medida · F3: las fotos de destino privado que quedaron bajo n/ antes de F3 pasan a su llave privada (privado/o/) con su dirección
        // con permiso, y las privadas sin variantes las reciben (lib/fotos-privadas.ts barrerPrivadas). Las fotos privadas de una ayuda (Salud, Pro…)
        // se borran a los sp_fotos_ayuda_dias de cerrarse, con su renglón en la auditoría (lib/ayuda-cita.ts purgarFotosAyuda). Guardián fotosPrivadasConPermiso.
        ["fotosPrivadas", async () => (await import("./fotos-privadas")).barrerPrivadas()],
        // Seguridad · S-84 · Un archivo está en su dirección pública mientras algo visible lo usa: la cola por dueño (1127), lo que sale primero.
        ["archivos", async () => (await import("./archivo-publico")).barrerArchivos()],
        ["fotosAyudaPurga", async () => (await import("./ayuda-cita")).purgarFotosAyuda()],
        // 23 dic (Transporte) · Las direcciones, la nota y las fotos de un viaje, una caja o una mudanza salen a los sp_notas_purga_dias de que termina (lib/viaje-purga.ts). Guardián datosDelViaje.
        ["viajesPurga", async () => (await import("./viaje-purga")).purgarViajes()],
        // F3b (22 nov) · Las privadas de Mensajes, ayuda, entrega y reclamo subidas antes de sus variantes las reciben, por tandas y por el índice parcial
        // de 0210 (lib/fotos-privadas.ts barrerVariantesDeRuta). F4 · Las cifras de fotos del Super Admin son un derivado (0210 media_cifras_cache):
        // se rehacen si tienen más de 10 minutos (la pantalla nunca recorre media). Guardianes fotosPrivadasConPermiso y fotosCifrasEnElAdmin.
        ["fotosVariantesRuta", async () => (await import("./fotos-privadas")).barrerVariantesDeRuta()],
        ["fotosCifras", async () => { await db().query(`select fotos_cifras_al_dia()`); }],
        // 29 nov (0250) · El barrido de huérfanas: lee el almacén de fotos por partes (con su cursor y su tope por vuelta) y saca lo que quedó de una foto
        // borrada o purgada; lo que ninguna fila explica no se borra y se avisa al equipo (lib/almacen-huerfanas.ts; Sistema › Salud). Guardián almacenSinHuerfanas.
        ["almacenHuerfanas", async () => (await import("./almacen-huerfanas")).barrerHuerfanas()],
        // s1 (0311) · La purga del borde: las direcciones de fotos que salieron del almacén y Cloudflare todavía no soltó se le piden otra vez (en lotes de 100,
        // con su tope de intentos y el aviso a los Admins de las agotadas). Sin la llave de Cloudflare la cola espera (Sistema › Salud). Guardián bordeSueltaLoBorrado.
        ["videos", async () => (await import("./video-archivo")).barrerVideos()], // S-47 · un video está en su dirección pública mientras se ve
        ["bordePurga", async () => { await (await import("./borde")).barrerBorde(); }],
        // 9n-4 · «Me lo devolvieron» sin respuesta: recordatorio a la mitad y cierre a los ayuda_devuelto_dias (4if). El Repartidor: la oferta sola a los que
        // están en línea (rep_auto_intentos) y el recordatorio de los programados (rep_programado_min antes de estar listos).
        ["ayudaDevuelto", async () => (await import("./ayuda-cita")).cerrarDevueltosSinRespuesta()], ["repartoSolo", async () => (await import("./repartidor-auto")).asignarSolos()], ["pasesRepartidor", async () => (await import("./repartidor-pase")).vencerPases()],
        // 9dd-3 · El respaldo de DoorDash Drive: atascadas, lecturas perdidas, cierres, «always», «fallback» sin oferta sola, altas y recobros.
        ["drive", async () => (await import("./drive-despacho")).barridoDrive()],
        // 9dd-9 · La conciliación diaria de DoorDash: tras la hora de la conciliación de Stripe, trae el reporte de los últimos días (una vez al día) y
        // compara el libro con él por día y ciudad; cada diferencia abre su alerta de dinero (drive_recon) y su fila para explicar o cerrar.
        ["driveConciliacion", async () => (await import("./drive-conciliacion")).conciliarDriveAyer()],
        // 3 dic (0267) · Los eventos de Stripe que siguen sin aplicar (una entrega que falló, un proceso que murió en medio): se aplican con su reclamo; el que
        // pasa de su tope de intentos alerta al equipo de dinero (webhook_stuck). lib/stripe-eventos.ts; guardián webhookSeReprocesa.
        ["stripeEventos", async () => { await (await import("./stripe-eventos")).barrerEventos(); }],
        ["evtCancelaciones", () => cxs.barrerCancelaciones()], ["evtDeudas", async () => (await import("./boletos-deuda")).barrerDeudas()], ["evtLiquidar", () => liq.liquidar()], ["evtLiquidacionesReparar", () => liq.repararLiquidaciones()], ["evtAjustes", () => liq.revertirDeudas()],
        // 9t9 · Cada negocio y cada reparación por su cuenta (lib/barrido-uno.ts): antes el error se tragaba sin rastro (.catch(() => undefined)) y la tarea
        // salía bien; ahora los demás siguen igual y la tarea sale fallida diciendo cuáles.
        ["dinero", async () => {
          const B = new (await import("./barrido-uno")).Fallos("dinero");
          await B.cada(await negociosConRetenido(), (b) => b, async (b) => {
            const N = new (await import("./barrido-uno")).Fallos(b);
            await N.uno("pagos", () => cobros.repararPagos(b)); await N.uno("estimados", () => estimados.repararEstimados(b)); await N.uno("renovar", () => estimados.renovarRetenciones(b));
            await N.uno("mercado", () => mercado.repararMercado(b)); await N.uno("apartados", () => apartados.repararApartados(b)); await N.uno("layaway", () => layaway.repararPlanes(b));
            N.fin();
          });
          B.fin();
        }],
      ];
      const out: ResultadoBarrido["tareas"] = [];
      for (const [name, f] of T) {
        const t = Date.now();
        let error: string | undefined;
        // Una tarea que falla también deja su línea en el registro del servidor (además de system_jobs): el CI 44936378282 tuvo el barrido en rojo
        // y ni la prueba ni el registro decían qué tarea era.
        try { await f(); } catch (e) { error = String((e as Error)?.message ?? e).slice(0, 300); console.error(`[barrido] ${name}: ${error}`); }
        const ms = Date.now() - t;
        out.push({ name, ok: !error, ms, ...(error ? { error } : {}) });
        await db().query(
          `insert into system_jobs (name, last_run_at, last_ok_at, last_ms, last_error, runs, errors) values ($1, now(), case when $2 then now() end, $3, $4, 1, case when $2 then 0 else 1 end)
           on conflict (name) do update set last_run_at = now(), last_ok_at = case when $2 then now() else system_jobs.last_ok_at end, last_ms = $3, last_error = $4,
             runs = system_jobs.runs + 1, errors = system_jobs.errors + case when $2 then 0 else 1 end`,
          [`barrido.${name}`, !error, ms, error ?? null]).catch(() => undefined);
      }
      return { corrio: true, ms: Date.now() - t0, tareas: out };
    } finally {
      await c.query(`select pg_advisory_unlock($1)`, [LOCK]).catch(() => undefined);
    }
  } finally {
    c.release();
  }
}
