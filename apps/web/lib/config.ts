import "server-only";
import { auditar } from "./admin";
import { cacheConAviso } from "./cache-aviso";
import { db, tx } from "./db";
import { esBajoPisoCobrarAhora, leerDinero, leerEntero, pctBp, usd, pideConfirmar, type CambioPrecio } from "./dinero-comun";

/* 5i · Configuración global (fase5-comunidad.md §2 0105 y §4 5i; hueco #10). ÚNICO lugar de la app que lee o escribe un valor
   del catálogo `config_keys` (los plazos de la Comunidad y los diferidos de la Fase 4 viven en platform_config):
   - valor(k) / valores(...ks): el número acotado a [min, max] (el de fábrica si no hay fila), desde cfg_int() de la base, con
     una caché de 15 s por proceso que se vacía al guardar (otro proceso lo ve a más tardar en 15 s).
   - cfgSql(k): el mismo valor dentro de una consulta (`cfg_int('k')`, sin caché: lo que decide en la base).
   - cambiarConfig(): la única escritura. Revisa que la clave exista, que se pueda cambiar aquí, que sea un entero dentro de sus
     límites (la base lo vuelve a imponer con un trigger) y deja la AuditEntry con antes → después y el motivo, en la misma
     transacción. Lo llaman Configuración y las pantallas que ya tenían su editor (Auto-moderación, Gamification, Catálogo).
   El guardián configDesdeUnLugar vigila que nadie más lea platform_config para estas claves ni deje copias del valor en el
   código de la Comunidad; configConLimites, que cada clave tenga límites y que el servidor rechace lo que se sale. */
export type ClaveConfig =
  | "com_lim_publicaciones" | "com_lim_comentarios" | "com_lim_votos" | "com_lim_conversaciones" | "com_lim_reportes"
  | "com_editar_min" | "com_apelar_dias" | "com_encuesta_dias_max" | "com_traduccion_hora" | "com_resumen_hora" | "cup_dias_def"
  // 18 dic · tope de avisos al teléfono de la Comunidad por persona y hora (0483, lib/avisos-comunidad.ts)
  | "com_push_hora"
  // C-007 · la ficha nueva para los Pro (0170)
  | "ficha_nueva_pro"
  // C-001 · cuánto dura como mucho el video de presentación (0172)
  | "video_max_s"
  | "pts_tope_dia"
  | "sp_seguro_guardar_h" | "sp_total_escrito_dias" | "sp_notas_purga_dias" | "sp_fotos_ayuda_dias"
  // PR-1 · Profesionales: las salidas de una consulta y de un caso (1180, lib/total-escrito.ts)
  | "pro_nollego_min" | "pro_sipaso_d" | "pro_sintotal_aviso_d" | "pro_sintotal_cierra_d" | "pro_total_aviso_d" | "pro_total_renueva_d" | "pro_ayuda_meses"
  | "ayuda_negocio_h" | "cita_noatendio_min" | "nadie_llego_min" | "sp_nollego_veces" | "sp_nollego_meses" | "cita_nollego_resp_h" | "cita_nollego_deshacer_min" | "cita_final_corrige_h"
  | "noche_aclarar_h" | "noche_responder_min" | "noche_mesa_guardada_min" | "noche_fila_viva_min" | "noche_corte_min"
  | "insc_responder_h" | "insc_oferta_h" | "insc_baja_h" | "ninos_purga_dias" | "ninos_sigue_dias" | "ninos_sigue_resp_dias" | "insc_grupos_n" | "insc_grupos_dias"
  | "fe_responder_h" | "vis_responder_h" | "vis_paso_h" | "vis_purga_dias" | "vivienda_senal_min" | "vivienda_senal_pct" | "lic_aviso_dias" | "especialidad_plazo_dias" | "dealer_doc_fee_cap_cents"
  // 6a · Eventos (0106)
  | "evt_revision_h" | "evt_fechas_max" | "evt_dias_adelante" | "evt_fotos_max" | "evt_dias_seguidos_max"
  // 6b · RSVP (0107)
  | "rsvp_guarda_min"
  // 6c · Boletos (0108)
  | "evt_apartado_min" | "evt_boletos_por_orden_max" | "evt_boletos_persona_fecha_max" | "evt_codigo_intentos_max" | "evt_apartados_vivos_max"
  // 6d · transferir, cancelar, lista de espera y cortesías
  | "bol_transferir_h" | "bol_cancelar_h" | "espera_oferta_min" | "evt_cortesias_max" | "bol_transferencias_dia_max"
  // 6e · cambios del evento y la liquidación del martes
  | "fogon_aviso_max" | "evt_aviso_max" | "evt_pago_dia" | "evt_retener_nuevo_cents" | "evt_cancelaciones_confianza" | "evt_cancelaciones_dias" | "evt_ajuste_dias" | "evt_cancelar_lote"
  // 0266 · a partir de cuántos días un martes retenido por una devolución fallida sale en el Inicio del Super Admin
  | "evt_devolucion_alerta_dias"
  // 6j · recordatorios, aviso de vendido y señales de Confianza (0115)
  | "evt_recordatorio_hora" | "evt_aforo_aviso_pct" | "evt_senal_ordenes_n" | "evt_senal_ordenes_min" | "evt_senal_cadena_n"
  // 6g · la puerta (0112)
  | "puerta_porteros_max" | "puerta_ventana_h" | "puerta_aforo_alerta_pct" | "puerta_buscar_min" | "puerta_invitar_dia_max"
  // 6h · la puerta sin conexión (0113)
  | "puerta_paquete_h" | "puerta_sync_seg" | "puerta_offline_aviso_min" | "puerta_sync_lote" | "puerta_reloj_desvio_seg"
  // 9a · la puerta, flujo completo: intentos en serie y plazos de incidencias escaladas (0319)
  | "puerta_serie_n" | "puerta_serie_min" | "puerta_inc_plazo_h" | "puerta_inc_plazo_seg_h" | "puerta_reenvio_dia_max"
  // 23 dic · Transporte TR-1: las salidas de un viaje (0872; lib/viajes-salidas.ts)
  | "viaje_aviso_min" | "viaje_nollego_priv_min" | "viaje_nollego_aero_min" | "viaje_nollego_salida_min" | "viaje_gracia_min" | "viaje_marca_h" | "viaje_pregunta_h" | "viaje_cierre_h"
  // 6i · evento privado (0114)
  | "evp_deposito_pct" | "evp_cancelar_h" | "evp_responder_h" | "evp_propuesta_h" | "evp_anticipacion_dias" | "evp_dias_adelante" | "evp_pendientes_max" | "evp_propuestas_max" | "evp_cambios_max"
  // 7a · El Compa: la ayuda como base (0116; las lee El Compa desde 7c)
  | "ayuda_trozos_max" | "ayuda_umbral_rank"
  // 7b · Soporte (0117)
  | "seguridad_guardia_min" | "soporte_sla_h" | "soporte_dias" | "soporte_desde_h" | "soporte_hasta_h" | "soporte_casos_dia_max" | "soporte_devolver_max_cents" | "drive_conciliacion_firma_cents" | "drive_peso_max_lb" | "soporte_reabrir_dias"
  // 9t · el tope de «Ayuda con …» por persona en 24 h (0182)
  | "ayuda_tope_dia" | "ayuda_momento_cents" | "ayuda_momento_veces" | "ayuda_momento_dias" | "ayuda_reclamo_dias" /* 1513 · Comida, devolver al momento */
  // 7c · El Compa: el motor, el tope y los límites (0118)
  | "compa_tope_mes_cents" | "compa_alerta_pct" | "compa_espera_ms" | "compa_salida_tokens" | "compa_msgs_hora" | "compa_msgs_dia" | "compa_turnos_max"
  | "compa_conv_cierra_h" | "compa_accion_min" | "compa_contexto_ops" | "compa_retener_meses"
  // 7f · Respuestas automáticas (0121)
  | "compa_auto_hilo_max" | "compa_auto_dia_negocio" | "compa_auto_espera_min"
  // 7g · El copiloto del equipo (0122)
  | "compa_copiloto_dia_staff"
  // 7h · WhatsApp y SMS con enlace (0123)
  | "compa_link_min" | "compa_canal_msgs_dia" | "compa_canal_respuesta_min" | "compa_canal_retener_dias" | "compa_canal_firma_seg" | "compa_aviso_fijo_dias"
  // 8a · Las cuatro apps: build mínimo y de aviso por app y plataforma (0125; se cambian en Sistema › Apps)
  | "app_min_build_cliente_ios" | "app_min_build_cliente_android" | "app_min_build_negocio_ios" | "app_min_build_negocio_android"
  | "app_min_build_delivery_ios" | "app_min_build_delivery_android" | "app_min_build_checkin_ios" | "app_min_build_checkin_android"
  | "app_aviso_build_cliente_ios" | "app_aviso_build_cliente_android" | "app_aviso_build_negocio_ios" | "app_aviso_build_negocio_android"
  | "app_aviso_build_delivery_ios" | "app_aviso_build_delivery_android" | "app_aviso_build_checkin_ios" | "app_aviso_build_checkin_android"
  // 8c · Push (0126; se cambian en Sistema › Integraciones › Push)
  | "push_ttl_h" | "push_reintentos" | "push_lote" | "push_por_minuto" | "push_inactivo_dias"
  // 8f · Errores, «Reportar un problema» y el programa beta (0127)
  | "eventos_retener_meses" // 9b-3 · cuánto se guarda cada evento de la analítica (0133)
  | "errores_retener_dias" | "errores_por_minuto" | "errores_por_dispositivo" | "errores_pico_n" | "reporte_logs_kb" | "beta_agitar" | "apk_enlace_horas"
  // 8e · La ruta en vivo del repartidor (0128)
  | "ubic_cada_s" | "ubic_min_m" | "ubic_retener_dias" | "ubic_cliente_desde" | "ubic_vel_max_mps" | "ubic_vieja_s"
  // 8g · El boleto en Apple Wallet y Google Wallet (0129)
  | "pase_registros_hora" | "pase_ws_por_minuto" | "pase_reintentos" | "pase_cert_aviso_dias"
  // 8d · Llaves de acceso (0130)
  | "passkey_max" | "passkey_reto_s" | "passkey_retos_hora" | "passkey_fallos_hora"
  // 8h · La tubería de las tiendas (0131)
  | "tiendas_pedidos_hora" | "tiendas_oidc_fallos_min" | "tiendas_archivo_mb"
  // 8i · Cuentas de revisión y fichas de las tiendas (0132)
  | "revision_intentos_hora" | "fichas_subidas_dia"
  // 9d · Tus datos: exportar, la purga a los 30 días y las retenciones (0134; Configuración › Retención)
  | "export_cada_dias" | "export_vence_h" | "purga_lote" | "purga_foto_alerta_intentos" | "huerfanas_tope_vuelta" | "huerfanas_margen_min" | "retener_escaneos_meses" | "retener_doc_reclamo_dias" | "retener_fiesta_dias" | "retener_sesiones_dias" | "retener_busquedas_dias" | "retener_codigos_dias" | "retener_alergia_dias" | "retener_lecturas_meses" | "lectura_equipo_min" | "vivo_tope_dias"
  // 9h · Crecimiento: campañas, destacados, Fundadores y promotores (0138; Configuración › Crecimiento)
  | "campana_por_semana" | "campana_sms_por_mes" | "campana_aprobar_desde" | "campana_lote" | "destacados_por_ciudad" | "destacados_dias"
  | "fundadores_vecinos" | "fundadores_negocios" | "promotor_operaciones" | "promotor_recompensa_cents" | "promotor_dias_prueba"
  // C-002 · Patrocinados de la página de categoría: puestos, precios y cuánto adelante se reserva (0173; Configuración › Crecimiento)
  | "patrocinio_puestos" | "patrocinio_semana_cents" | "patrocinio_mes_cents" | "patrocinio_dias_adelante" | "patrocinio_aviso_subida_dias"
  // C-003 · Patrocinados de la página de Eventos: puestos por ciudad y precios (0174; Configuración › Crecimiento)
  | "patrocinio_evt_puestos" | "patrocinio_evt_semana_cents" | "patrocinio_evt_mes_cents"
  // 9t · Destacados de Eventos: fijados a la vez por ciudad (0183; Configuración › Crecimiento)
  | "destacados_evt_por_ciudad"
  // 9k · Dinero: pagos al banco (martes), la conciliación diaria, las alertas, 3-D Secure y la señal de la tarjeta (0141; Configuración › Dinero)
  | "pagos_banco_dia" | "conciliacion_hora" | "dinero_alerta_intentos" | "disputa_alerta_dias" | "verificacion_min" | "tarjeta_cuentas_senal"
  // 9w-2 · el pago del lunes a los repartidores independientes y el costo de Connect (0269)
  | "repartidor_pago_dia" | "connect_cuenta_mes_cents" | "connect_pago_cents" | "connect_instant_bp" | "connect_tope_mes_cents"
  // 9l · Avisos y canales: reintentos del SMS, el tope global de remitentes, STOP, Soporte por WhatsApp, pedido tarde y las retenciones de SMS y correo (0142)
  | "sms_reintentos" | "sms_reintento_min" | "canal_remitentes_min" | "canal_stop_propia" | "codigos_stop_dia" | "soporte_whatsapp" | "pedido_tarde_min" | "pedido_extra_max_min" | "pedido_grande_platos" | "pedido_sin_contestar_min" | "retener_sms_dias" | "retener_correo_entrante_dias"
  // S-89 · el pedido aceptado que no queda listo a su hora, y el listo que nadie recoge (0864, lib/pedido-tarde-comun.ts)
  | "pedido_tarde_cancela_min" | "pedido_tarde_equipo_min" | "pedido_tarde_auto_min" | "encargo_tarde_min" | "encargo_tarde_equipo_min" | "encargo_tarde_auto_h" | "sinrecoger_aviso_min" | "sinrecoger_aviso2_min" | "sinrecoger_cierre_min" | "sinrecoger_cierra_h" | "repartidor_llega_min"
  | "pedido_otra_tarjeta_min" // 25 dic · cuánto se espera la otra tarjeta de un pedido de comida aceptado (1287, lib/pedido-sin-cobro.ts)
  // 10 dic · los SMS de promoción salen o no (0320; lo decide la base: sms_promo_cortado, en el único camino de los SMS)
  | "sms_promociones"
  // 9i · Ciudades: el aviso de apertura a la lista de espera, por partes (0139; Configuración › Ciudades)
  | "ciudad_aviso_lote"
  // 9o · Despliegues: la vigilancia de 10 minutos y sus umbrales de la vuelta atrás, y el aviso del mantenimiento a los vecinos (0145; Configuración › Despliegues)
  | "vuelta_vigilancia_min" | "vuelta_5xx_pct" | "vuelta_p95_ms" | "vuelta_errores_nuevos" | "vuelta_salud_fallos" | "mantenimiento_aviso_h"
  // 9n · Repartidor: la oferta con cuenta regresiva, el código del cliente, la foto de la entrega y los mensajes al cliente (0144; Configuración › Repartidor)
  | "oferta_seg" | "entrega_codigo_intentos" | "cobro_tarde_dia" | "entrega_foto_dias" | "rep_mensajes_max"
  // 9n-4 · Repartidor (asignación automática y programados) y «Me lo devolvieron» sin respuesta (0148; Configuración › Repartidor y › Iglesias, Bienes Raíces y Autos)
  | "rep_auto_intentos" | "rep_programado_min" | "ayuda_devuelto_dias"
  // 9w-4 · El despacho por tramos: lo programado empieza a buscar antes, el punto que vale, las vencidas que desconectan y cuántos por ronda (0271; Configuración › Repartidor)
  | "despacho_programado_min" | "despacho_punto_seg" | "despacho_vencidas_desconectan" | "despacho_ronda_n" | "despacho_latido_min"
  // 9n · Colas: el «tomado» que vence y el plazo de cada cola (0144; Configuración › Colas)
  | "cola_tomado_min" | "cola_sla_sello" | "cola_sla_nuevo" | "cola_sla_lic" | "cola_sla_medios" | "cola_sla_cambio" | "cola_sla_rep" | "cola_sla_chat" | "cola_sla_disputa"
  | "cola_sla_sop" | "cola_sla_renta" | "cola_sla_mesa" | "cola_sla_noid" | "cola_sla_cuidado" | "cola_sla_salir" | "cola_sla_grupo" | "cola_sla_plantones" | "cola_sla_estafa"
  | "cola_sla_vivienda" | "cola_sla_mano" | "cola_sla_repusr" | "cola_sla_apel" | "cola_sla_evtcx" | "cola_sla_evtpago" | "cola_sla_rec" | "cola_sla_entrega"
  | "cola_sla_firmar" | "cola_sla_plan" | "cola_sla_reclamo" | "cola_sla_salud"
  // 9n-6 · Hogar y Auto: pre-estimado, presupuesto, emergencia y apartado (0150; Configuración › Hogar y Auto) y el techo de Free (Configuración › Dinero)
  | "sol_pre_h" | "sol_pq_h" | "sol_em_min" | "sol_em_dia" | "sol_em_max_neg" | "apartado_h" | "free_ops_cap"
  | "act_mediana_n" | "act_mediana_resp" // E-3 · «Tu actividad por servicio»: negocios y respuestas mínimos de la mediana de la ciudad (0515)
  | "ana_auto_min" // E-2 · Analítica de Auto por subcategoría: el mínimo de casos por cifra (0512; Configuración › Hogar y Auto)
  // 22 dic · las salidas de una cita confirmada (0583, lib/citas-salidas.ts)
  // S-70 (0607) · cuánto antes de la hora se puede marcar, por categoría (lib/ya-es-hora.ts)
  | "antes_min_auto" | "antes_min_bell" | "antes_min_dealer" | "antes_min_deporte" | "antes_min_edu" | "antes_min_fe" | "antes_min_fiesta" | "antes_min_food" | "antes_min_hogar" | "antes_min_inmueble" | "antes_min_merc" | "antes_min_ninos" | "antes_min_noche" | "antes_min_pro" | "antes_min_salud" | "antes_min_tienda" | "antes_min_trans"
  | "tel_negocio_h" | "tel_empleo_dias" // S-74 (0608) · hasta cuándo ve el negocio el teléfono de una persona (lib/ve-telefono.ts)
  | "cita_nollego_min" | "cita_sinmarcar_h" | "est_aviso1_h" | "est_aviso2_h" | "est_silencio_h" | "visita_sinmarcar_vuelve" | "cita_camino_min" | "llegue_tope_min" | "nadie_espera_min"
  | "em_nollego_min" | "em_sola_h" | "em_suelta_n" // 24 dic · una urgencia que se cae (0738, lib/urgencia-otra.ts)
  | "plan_sinhecha_h"
  // 0901 · Fiestas: los días de cada política y el rato para arrepentirse (lib/fiestas-politica.ts).
  | "fiesta_flexible_d" | "fiesta_normal_d" | "fiesta_firme_d" | "fiesta_arrepentirse_h"
  // 0902 · Fiestas: el día (lib/fiestas-dia.ts).
  | "fiesta_llegue_antes_h" | "fiesta_llegue_m" | "fiesta_nollego_min" | "fiesta_nollego_cancela_min" | "fiesta_nollego_equipo_h" | "fiesta_noestaba_min" | "fiesta_noestaba_resp_h" | "fiesta_cancelan_n" | "fiesta_cancelan_dias" | "fiesta_cancela_cerca_dias" | "cola_sla_fcancela"
  | "plazo_min_abierto_h" // 23 dic · en los plazos de 24 y 48 h, las horas que el negocio tiene siempre con el local abierto (0596)
  // 23 dic · cuántas solicitudes puede tener una persona (0720; las lee la base: tope_persona)
  | "tope_persona_esperando_negocio" | "tope_persona_esperando_total" | "tope_persona_vivas_negocio" | "tope_persona_vivas_total" | "tope_persona_dia_negocio" | "tope_persona_dia_total" | "tope_persona_cupo_pct"
  | "cita_prop_h" // 23 dic · cuánto tiene el cliente para contestar la hora que le propone el negocio (0594)
  | "veh_recordatorios" | "veh_int_aceite_m" | "veh_int_aceite_mi" | "veh_int_rot_m" | "veh_int_rot_mi" | "veh_int_insp_m" | "veh_recordatorio_hora" | "casa_recordatorios" | "casa_recordatorio_hora"
  // C-2a · cotizar a hasta 3 en Auto y preguntar por una pieza: topes, plazos e interruptores (0494; Configuración › Hogar y Auto)
  | "sol_pq_n" | "sol_pq_abiertas" | "sol_pq_dia" | "sol_pq_max_neg" | "sol_pz_h" | "sol_pz_vale_h" | "sol_pq_auto" | "sol_pz"
  // H-2 · lo mismo en Hogar («hasta 3» y pre-estimado): su interruptor y sus topes, contados aparte (0755; Configuración › Hogar y Auto)
  | "sol_pq_hogar" | "sol_hg_n" | "sol_hg_abiertas" | "sol_hg_dia" | "sol_hg_max_neg"
  // 9n · Límites del plan Free/Pro por módulo (0179; Catálogo › Módulos y Free/Pro y Configuración › Negocios)
  | "free_items" | "free_fotos" | "pro_fotos" | "free_equipo"
  // P-2 · Encargos con fecha: piso y techo de anticipación, hasta cuántos días adelante y horas para contestar (0543; Configuración › Negocios)
  // C-6 · leer la carta de una foto: gasto al día y veces por negocio (0856; Configuración › El Compa)
  | "carta_tope_dia_cents" | "carta_negocio_dia"
  | "propina_despues_dias" | "retener_recibe_dias"
  | "mesa_comision_min_cents" | "mesa_ronda_min" | "mesa_olvidada_h"
  | "catering_responder_h" | "catering_dias_adelante" | "catering_resto_aviso_h" | "catering_propuesta_dias" | "catering_resto_otra_h" | "catering_abiertas_max" | "catering_propuestas_max" | "catering_cambios_max" | "catering_propina_dias" | "retener_catering_dias" // C-8a · catering, chef, barra y camión para un evento (1480; Configuración › Negocios y Retención)
  | "camion_zona_mi" | "encargo_anticipacion_min" | "encargo_anticipacion_max" | "encargo_dias_max" | "encargo_responder_h" | "medida_precio_dias" | "medida_responder_h" | "medida_abiertas_max" | "medida_dia_max" | "retener_medida_dias" | "apertura_dias_max" | "mayoreo_tope_cents" | "mayoreo_responder_h" | "mayoreo_dias_max" | "mayoreo_cancelar_h" | "mayoreo_no_recogido_veces" | "mayoreo_no_recogido_dias" | "puestos_corte_h" | "puestos_responder_h" | "puestos_pendientes_max" | "puestos_puesto_dia" | "puestos_persona_dia" | "puestos_pide_pro"
  // 9t · «Avísame si se libera» de una mesa: cuántos minutos se guarda la mesa que se libera (0180; Configuración › Avisos)
  | "rsv_espera_min"
  // 9t · Fotos que se suben: a la vez, lugar y espera del turno por proceso (0212; Configuración › Apps; los lee lib/subida.ts)
  | "fotos_a_la_vez" | "fotos_dentro" | "fotos_espera_s"
  // AO · Anfitriones del barrio (0215)
  | "anf_espera_min" | "anf_idas_max" | "anf_nuevo_dias" | "anf_t1_hasta" | "anf_t1_pub" | "anf_t1_resp" | "anf_t2_hasta" | "anf_t2_pub" | "anf_t2_resp"
  | "anf_t3_hasta" | "anf_t3_pub" | "anf_t3_resp" | "anf_tope_mes_cents" | "anf_pausa"
  // AO 5b · Noticias de las voces (0216)
  | "anf_fuentes_por_pasada" | "anf_fuente_cada_min" | "anf_noticia_horas" | "anf_noticias_retener_dias"
  // 9w-5 · papeles del repartidor independiente: cuánto se guarda el archivo que ya no vale, la espera de la decisión adversa (días hábiles) y la renovación (0272)
  | "docs_rep_retener_dias" | "antecedentes_espera_dias" | "antecedentes_renovar_dias" | "antecedentes_nueva_espera_dias" | "antecedentes_tope_anual"
  // 9w-6 · llamada con número oculto: el intento, los límites y los Costos (0273)
  | "llamada_intento_seg" | "llamada_max_tramo" | "llamada_rafaga_10min" | "llamada_max_min" | "llamada_sin_intento_dia" | "llamada_sin_intento_hora_total" | "llamada_sin_intento_dia_total" | "llamada_sin_intento_parte_mes" | "llamada_costo_min_mils" | "llamada_numero_mes_cents" | "llamada_tope_mes_cents"
  | "llamada_pin_intentos" | "despacho_espera_corre_max_min"   // 9w-12o1
  | "nadie_llamada_min_seg" | "nadie_llamada_separa_seg"   // A-1 · «Nadie abre»: cuándo cuenta una llamada (0565; los lee la base)
  // 9w-12h2 · el tope de los SMS con el link de la otra persona de un Mandao, por persona y por número (0289; los cuenta la base: mandao_link_cupo)
  | "mandao_sms_persona_dia" | "mandao_sms_destino_dia" | "mandao_sms_destino_semana"
  // 9w-12i1 · la geocerca de los pasos del viaje, cuán fresco es el punto y los mensajes fijos del repartidor por viaje (0290: los pide la base)
  | "tramo_geocerca_m" | "tramo_punto_fresco_seg" | "tramo_mensajes_max"
  // 9w-12i2 · cancelar un Mandao: los minutos gratis tras aceptar y cuánto se acerca el repartidor para que cueste (0291; los usa la base: mandao_cancel_cobra)
  | "mandao_cancelar_gratis_min" | "mandao_cancelar_acerco_m"
  // 9w-12i3 · el tope de «Compartir» por envío al día y el de los ajustes positivos al saldo por persona del equipo al día (0292; los impone la base)
  | "envio_compartir_dia" | "reparto_ajuste_dia_cents"
  // 9w-12j1 · el largo máximo de la ventana al programar otra vez un Mandao que nadie tomó (0293; lo exige la base: mandao_programar)
  | "mandao_programar_ventana_max_min"
  // 9w-12j3 · el tope por conexión de los links de Envíos y Mandao y los días para aprobar un ajuste al saldo (0295; los impone la base)
  | "link_ip_fallos_hora" | "link_ip_acciones_min" | "reparto_ajuste_vence_dias"
  // 9w-12l1 · el tope de «Intentar de nuevo» y «Programarlo» (nadie lo tomó) por Mandao y por persona al día (0299; lo cuenta la base: mandao_otra_vez_anotar)
  | "mandao_otra_vez_pedido" | "mandao_otra_vez_persona_dia"
  // 9w-12r1 · lo que el equipo devuelve de un mismo envío sin segunda firma (0310; lo impone la base: leg_charge_refunds_antes)
  | "reparto_devolucion_firma_cents"
  // 9al-2 · alcohol: cuánto vale la declaración de 21+, la espera tras un «menor», las declaraciones al día y las revisiones de ID por pedido (0440; las usa la base)
  | "alcohol_edad_recordar_dias" | "alcohol_edad_espera_horas" | "alcohol_edad_intentos_dia" | "alcohol_id_intentos"
  // 9al-6 · alcohol: minutos que vale la revisión «ok», metros de la revisión a la dirección, reposición de lo devuelto (0443; las usa la base)
  | "alcohol_id_vigencia_min" | "alcohol_id_radio_m" | "alcohol_reposicion_cents" | "alcohol_vuelta_espera_min"
  // 9al-7 · el plazo de la cola «alc» y la pregunta F4 (comisión y cargo de servicio sobre el alcohol; fijas en 100 = igual que hoy, 0444)
  | "cola_sla_alc" | "cola_sla_repneg" | "dmca_revisar_horas" | "dmca_volver_min_dias" | "dmca_volver_max_dias" | "dmca_contestar_dias" | "dmca_reincidencia_n" | "dmca_reincidencia_meses" | "retener_derechos_meses" | "alcohol_comision_pct" | "alcohol_servicio"
  // Ig-7 · El aviso de velorio (1031): el plazo de su cola, lo que se guarda después de cerrarlo y los topes de «Quitar este aviso» (los lee la base).
  | "cola_sla_velorio" | "velorio_permiso_meses" | "velorio_huella_dias" | "velorio_quitar_ip_h" | "velorio_quitar_aviso_h" | "velorio_quitar_total_h"
  // 9w-12k1 · el tope de «Confirmar» por link al día (0297; lo cuenta la base: link_confirmar_pasa)
  | "link_confirmar_dia";

type Bi = { es: string; en: string };
const TTL_MS = 15_000;
/* 9b-3: cada cambio en la base la olvida al momento en todos los procesos (lib/cambios-config.ts); los 15 s son el respaldo. 22 nov: con la generación de
   lib/cache-aviso.ts, una lectura que salió antes del cambio y vuelve después del aviso ya no deja el valor viejo. */
const CFG = cacheConAviso({ ttlMs: TTL_MS, cargar: async () => new Map((await db().query<{ key: string; v: number }>(`select key, cfg_int(key) as v from config_keys`)).rows.map((x) => [x.key, x.v])) });
const mapa = (): Promise<Map<string, number>> => CFG.leer();
export function olvidarConfig() { CFG.olvidar(); }

/* El valor de una clave (acotado; el de fábrica si no hay fila). */
export async function valor(k: ClaveConfig): Promise<number> {
  const v = (await mapa()).get(k);
  if (v == null) throw new Error(`config: ${k} no está en config_keys`);
  return v;
}
export async function valores<K extends ClaveConfig>(...ks: K[]): Promise<Record<K, number>> {
  const m = await mapa(), out = {} as Record<K, number>;
  for (const k of ks) { const v = m.get(k); if (v == null) throw new Error(`config: ${k} no está en config_keys`); out[k] = v; }
  return out;
}
/* El mismo valor dentro de una consulta (lo decide la base en el momento, sin caché). */
export const cfgSql = (k: ClaveConfig) => `cfg_int('${k}')`;

/* ── Configuración (Super Admin › Sistema › Configuración) ── */
export type Seccion = "comunidad" | "gamificacion" | "salud_pro" | "hogar_auto" | "noche" | "edu" | "fe_inm_autos" | "eventos" | "compa" | "soporte" | "apps" | "retencion" | "crecimiento" | "dinero" | "ciudades" | "despliegues" | "avisos" | "repartidor" | "colas" | "negocios" | "alcohol";

export type FilaConfig = {
  key: ClaveConfig; seccion: Seccion; label: Bi; help: Bi | null; unidad: Bi; min: number; max: number; def: number; v: number; cambiado: boolean;
  editable: boolean; bloqueo: Bi | null; editIn: string | null; at: string | null; quien: string | null;
};
export async function catalogoConfig(): Promise<FilaConfig[]> {
  const r = await db().query<FilaConfig>(
    `select k.key, k.section as seccion, k.label, k.help, k.unit as unidad, k.min::float8 as min, k.max::float8 as max, k.def::float8 as def, cfg_int(k.key) as v,
            exists (select 1 from platform_config p where p.key = k.key) and cfg_int(k.key) <> k.def as cambiado, k.editable, k.bloqueo, k.edit_in as "editIn",
            to_char(a.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, a.quien
       from config_keys k
       left join lateral (select e.at, nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as quien
                            from audit_entries e left join users u on u.id = uuid_o_nulo(e.actor_id)
                           where e.target_kind = 'platform_config' and e.target_id = k.key order by e.at desc limit 1) a on true
      order by k.sort, k.key`);
  return r.rows;
}
/* Lo que se dice del valor: «30 min», «$477.00». */
export const conUnidad = (k: string, v: number, u: Bi) => (k.endsWith("_cents") ? `$${(v / 100).toFixed(2)}` : `${v.toLocaleString("en-US")} ${u.es}`); /* dinero fijo: super admin */

export type ResConfig = { ok: true; antes: number; v: number } | { ok: false; msg: string; en?: string; confirma?: CambioPrecio[] };
/* 23 dic (ADM-10) · Un TEXTO en una clave de dinero (_cents) son dólares («15.00») y aquí pasa a centavos; en las demás, un entero. Un NÚMERO ya viene como se guarda
   (centavos). Lo ambiguo («1,5») se rechaza, no se adivina: lib/dinero-comun.ts, guardián numeroAmbiguo. */
/* La única escritura de un valor del catálogo. `desde` = la pantalla que lo cambia (una clave con edit_in solo se cambia allí,
   porque esa pantalla hace algo más en la misma transacción: `tambien`). */
export async function cambiarConfig(actor: string, k: string, valorTxt: string | number, motivo: string,
  o: { desde?: string; confirmado?: unknown; tambien?: (c: import("pg").PoolClient, antes: number, v: number) => Promise<unknown> } = {}): Promise<ResConfig> {
  const m = (motivo ?? "").trim().slice(0, 500);
  if (m.length < 3) return { ok: false, msg: "Escribe el motivo." };
  let v = NaN;
  const r = await tx(async (c): Promise<ResConfig> => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`cfg:${k}`]);
    const x = (await c.query<{ min: number; max: number; label: Bi; unit: Bi; editable: boolean; bloqueo: Bi | null; edit_in: string | null; antes: number }>(
      `select min::float8 as min, max::float8 as max, label, unit, editable, bloqueo, edit_in, cfg_int(key) as antes from config_keys where key = $1`, [k])).rows[0];
    if (!x) return { ok: false, msg: "Ese valor no existe en la configuración." };
    if (!x.editable) return { ok: false, msg: `Todavía no se cambia aquí: ${x.bloqueo?.es ?? "un texto dice el número"}` };
    if (x.edit_in && o.desde !== x.edit_in) return { ok: false, msg: "Este valor se cambia en su pantalla (hace algo más al guardar)." };
    const n = typeof valorTxt === "string" && k.endsWith("_cents") ? leerDinero(valorTxt) : leerEntero(valorTxt, { signo: x.min < 0 });
    if (!n.ok) return { ok: false, msg: n.msg.es, en: n.msg.en };
    v = n.v;
    if (!Number.isInteger(v)) return { ok: false, msg: "Escribe un número entero.", en: "Write a whole number." };
    if (v < x.min || v > x.max) return { ok: false, msg: `Entre ${conUnidad(k, x.min, x.unit)} y ${conUnidad(k, x.max, x.unit)}.` };
    if (v === x.antes) return { ok: false, msg: "Ya tiene ese valor." };
    // Un monto que cambia diez veces o más se confirma (la pantalla que sabe confirmar manda `confirmado`, aunque sea null).
    if (k.endsWith("_cents") && "confirmado" in o) {
      const pide = pideConfirmar([{ campo: k, nombre: x.label, antes: x.antes, ahora: v }], o.confirmado);
      if (pide) return { ok: false, msg: pide.mensaje.es, en: pide.mensaje.en, confirma: pide.confirma };
    }
    // BJ (0317) · Los costos del pago al momento son el piso de «Cobrar ahora»: subirlos no puede dejar con pérdida una tarifa vigente o programada.
    // La base lo exige igual (platform_config_cobrar_ahora); aquí se dice en palabras qué ciudad subir primero. Guardián cobrarAhoraSinPerdida.
    if (esCostoCobrarAhora(k)) {
      // El candado del piso, EXCLUSIVO (como platform_config_cobrar_ahora): espera a las tarifas y anulaciones en curso (lo toman compartido) y, entre
      // esta pregunta y el insert, nadie guarda una tarifa ni anula una programada.
      await c.query(`select pg_advisory_xact_lock(hashtext('cobrar_ahora_piso'))`);
      const b = await bajoPisoConCosto(c, k, v);
      if (b.length) return noCostoBajoPiso(b);
    }
    await c.query(
      `insert into platform_config (key, value, note, updated_by, updated_at) values ($1, to_jsonb($2::int), $3, $4, now())
       on conflict (key) do update set value = excluded.value, note = excluded.note, updated_by = excluded.updated_by, updated_at = now()`,
      [k, v, x.label.es, actor]);
    await auditar(c, { actor, action: "config.cambiar", targetKind: "platform_config", targetId: k,
      before: { [x.label.es]: conUnidad(k, x.antes, x.unit) }, after: { [x.label.es]: conUnidad(k, v, x.unit) }, reason: m });
    if (o.tambien) await o.tambien(c, x.antes, v);
    return { ok: true, antes: x.antes, v };
  }).catch(async (e: unknown): Promise<ResConfig> => {
    // La base lo vuelve a exigir (platform_config_cobrar_ahora): si su «no» llega igual, se dice con las mismas palabras, no como un error.
    if (!esCostoCobrarAhora(k) || !esBajoPisoCobrarAhora(e)) throw e;
    const b = await bajoPisoConCosto(db(), k, v);
    return b.length ? noCostoBajoPiso(b)
      : { ok: false, msg: "Con ese costo, «Cobrar ahora» daría pérdida en una tarifa. Vuelve a abrir la pantalla e inténtalo otra vez.", en: "With that cost, “Cash out now” would lose money on a rate. Open the screen again and try again." };
  });
  if (r.ok) olvidarConfig();
  return r;
}

/* BJ (0317) · «Cobrar ahora» sin pérdida en Configuración (esBajoPisoCobrarAhora y pctBp, en dinero-comun: también los usa Tarifas). */
const esCostoCobrarAhora = (k: string) => k === "connect_instant_bp" || k === "connect_pago_cents";
export type BajoPiso = { nombre: string; fijo_min: number; bp_min: number };
/* Cada ciudad con una tarifa vigente o programada que quedaría bajo el piso con ese costo (todas, no solo la primera), con lo mínimo de cada cargo. */
async function bajoPisoConCosto(c: import("pg").Pool | import("pg").PoolClient, k: string, v: number): Promise<BajoPiso[]> {
  return (await c.query<BajoPiso>(
    `select nombre, max(fijo_min)::int as fijo_min, max(bp_min)::int as bp_min
       from cobrar_ahora_bajo_piso(case when $1 = 'connect_instant_bp' then $2::integer else cfg_int('connect_instant_bp') end,
                                   case when $1 = 'connect_pago_cents' then $2::integer else cfg_int('connect_pago_cents') end)
      group by ciudad, nombre order by ciudad`, [k, v])).rows;
}
function noCostoBajoPiso(b: BajoPiso[]): ResConfig {
  const nombres = b.map((x) => x.nombre).join(", ");
  const es = b.map((x) => `${x.nombre}: cargo fijo al menos ${usd(x.fijo_min)} y cargo después del umbral al menos ${pctBp(x.bp_min)}`).join("; ");
  const en = b.map((x) => `${x.nombre}: flat fee at least ${usd(x.fijo_min)} and fee past the threshold at least ${pctBp(x.bp_min)}`).join("; ");
  return { ok: false, msg: `Con ese costo, «Cobrar ahora» daría pérdida en ${nombres}. Sube primero su tarifa en Repartidores › Tarifas (${es}) y vuelve a cambiar el costo.`,
    en: `With that cost, “Cash out now” would lose money in ${nombres}. Raise its rate first in Drivers › Rates (${en}) and change the cost again.` };
}

