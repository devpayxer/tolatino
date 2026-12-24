-- 1141 · Alta (23 dic) · La cuota de inscripción de un gimnasio puede no haberse dicho: null = no lo ha dicho y su página no dice «sin cuota de inscripción».
-- Los que ya tienen su herramienta guardada no cambian (su 0 sigue siendo «sin cuota»). Se puede correr dos veces.
begin;
alter table insc_settings alter column signup_cents drop not null, alter column signup_cents drop default;
comment on column insc_settings.signup_cents is 'Cuota de inscripción que puso el negocio (centavos); 0 = no cobra. Null = no lo ha dicho: la página no dice nada.';
commit;
