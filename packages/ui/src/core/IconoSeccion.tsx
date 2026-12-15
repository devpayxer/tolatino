/* 15 dic · Íconos de las cuatro secciones (Inicio, Negocios, Comunidad, Eventos) para las pestañas del encabezado en escritorio. Decisión del
   fundador: Creattie, estilo V (licencia de su plan Pro+, sin crédito), con UNA sola paleta de To'Latino para los cuatro (no un color por
   sección): brand, action y action-hover en los volúmenes, lavanda (ds-eeebff) en lo claro, signal de acento y ink. Origen: Creattie 189146
   (Home), 190724 (Phone with Store Awning), 190886 (Two Users), 190966 (Museum Ticket); se quitaron trazos de medio píxel que no se ven. */
import type { CSSProperties } from "react";

export type SeccionIcono = "home" | "neg" | "com" | "evt";

export function IconoSeccion({ id, size = 30, style }: { id: SeccionIcono; size?: number; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 192 192" width={size} height={size} aria-hidden="true" focusable="false" style={{ flex: "none", ...style }}>
      {id === "home" && <>
        <polygon fill="var(--tl-brand)" points="171.99 90.78 149.47 90.78 149.47 164.78 113.29 164.78 113.29 132.58 78.68 132.58 78.68 164.78 42.52 164.78 42.52 90.78 20.01 90.78 95.98 27.22 171.99 90.78" />
      </>}
      {id === "neg" && <>
        <path fill="var(--tl-ink)" d="M140.23,171.96H51.77c-6.24,0-11.3-5.06-11.3-11.31V31.35c0-6.25,5.06-11.31,11.3-11.31h88.46c6.24,0,11.3,5.060,11.3,11.31v129.3C151.53,166.9,146.47,171.96,140.23,171.96Z" />
        <path fill="var(--tl-brand)" d="M139.18,166.65H52.82c-4.05,0-7.33-3.28-7.33-7.33V32.68c0-4.05,3.28-7.33,7.33-7.33h86.36c4.05,0,7.33,3.28,7.33,7.33v126.64C146.51,163.37,143.23,166.65,139.18,166.65Z" />
        <rect fill="var(--tl-ds-eeebff)" x="115.02" y="82.74" width="31.49" height="39.03" />
        <rect fill="var(--tl-ds-eeebff)" x="45.49" y="82.74" width="31.4" height="39.03" />
        <rect fill="var(--tl-ds-eeebff)" x="80.22" y="82.74" width="31.56" height="39.03" />
        <path fill="var(--tl-action)" d="M146.51,45.67v-12.99c0-4.05-3.28-7.33-7.33-7.33H52.82c-4.05,0-7.33,3.28-7.33,7.33v12.99H146.51Z" />
        <path fill="var(--tl-action-hover)" d="M109.37,36.26h-30.23c-1.47,0-2.67-1.2-2.67-2.67h0c0-1.48,1.19-2.68,2.67-2.68h30.230c1.48,0,2.68,1.2,2.68,2.68h0C112.04,35.06,110.85,36.26,109.37,36.26Z" />
        <polygon fill="var(--tl-signal)" points="47.05 70.24 27.46 70.24 45.53 44.06 59.95 44.06 47.05 70.24" />
        <polygon fill="var(--tl-ds-eeebff)" points="66.63 70.24 47.05 70.24 59.95 44.06 74.37 44.06 66.63 70.24" />
        <polygon fill="var(--tl-signal)" points="86.21 70.24 66.63 70.24 74.37 44.06 88.79 44.06 86.21 70.24" />
        <polygon fill="var(--tl-ds-eeebff)" points="105.79 70.24 86.21 70.24 88.79 44.06 103.21 44.06 105.79 70.24" />
        <polygon fill="var(--tl-signal)" points="125.37 70.24 105.79 70.24 103.21 44.06 117.63 44.06 125.37 70.24" />
        <polygon fill="var(--tl-ds-eeebff)" points="144.95 70.24 125.37 70.24 117.63 44.06 132.05 44.06 144.95 70.24" />
        <polygon fill="var(--tl-signal)" points="164.54 70.24 144.95 70.24 132.05 44.06 146.47 44.06 164.54 70.24" />
        <rect fill="var(--tl-signal)" x="27.46" y="70.24" width="19.58" height="8.04" />
        <rect fill="var(--tl-ds-eeebff)" x="47.05" y="70.24" width="19.58" height="8.04" />
        <rect fill="var(--tl-signal)" x="66.63" y="70.24" width="19.58" height="8.04" />
        <rect fill="var(--tl-ds-eeebff)" x="86.21" y="70.24" width="19.58" height="8.04" />
        <rect fill="var(--tl-signal)" x="105.79" y="70.24" width="19.58" height="8.04" />
        <rect fill="var(--tl-ds-eeebff)" x="125.37" y="70.24" width="19.58" height="8.04" />
        <rect fill="var(--tl-signal)" x="144.95" y="70.24" width="19.58" height="8.04" />
      </>}
      {id === "com" && <>
        <circle fill="var(--tl-action)" cx="129.17" cy="86.49" r="23.46" />
        <path fill="var(--tl-action)" d="M171.95,147.08c-6.46-17.38-23.14-29.8-42.77-29.8s-36.32,12.41-42.77,29.8H171.95Z" />
        <circle fill="var(--tl-action-hover)" cx="72.04" cy="73.44" r="28.51" />
        <path fill="var(--tl-action-hover)" d="M124.02,147.08c-7.85-21.13-28.13-36.21-51.98-36.21s-44.14,15.08-51.99,36.21H124.02Z" />
      </>}
      {id === "evt" && <>
        <rect fill="var(--tl-brand)" x="33.64" y="52.49" width="124.71" height="87.03" transform="translate(-36.59 66.81) rotate(-32.58)" />
        <rect fill="var(--tl-action)" x="43.07" y="69.41" width="75.37" height="72.67" transform="translate(-44.23 60.13) rotate(-32.58)" />
        <rect fill="var(--tl-ds-eeebff)" x="111.12" y="102.32" width="9.77" height="16.45" transform="translate(-41.27 79.87) rotate(-32.58)" />
        <rect fill="var(--tl-ds-eeebff)" x="62.35" y="121" width="48.85" height="16.45" transform="translate(-55.93 67.07) rotate(-32.58)" />
        <rect fill="var(--tl-signal)" x="53.18" y="110.88" width="64" height="3.59" transform="translate(-47.27 63.61) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="99.44" y="46.99" width="30.13" height="3.62" transform="translate(-8.26 69.34) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="102.42" y="51.65" width="30.13" height="3.62" transform="translate(-10.3 71.68) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="104.92" y="56.46" width="30.13" height="1.81" transform="translate(-12.01 73.64) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="111.17" y="65.34" width="30.13" height="3.62" transform="translate(-16.3 78.55) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="114.15" y="70.01" width="30.13" height="3.62" transform="translate(-18.34 80.89) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="116.65" y="74.82" width="30.13" height="1.81" transform="translate(-20.05 82.85) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="129.54" y="94.08" width="30.13" height="3.62" transform="translate(-28.88 92.96) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="132.03" y="98.89" width="30.13" height="1.81" transform="translate(-30.59 94.92) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="121.87" y="82.97" width="30.13" height="1.81" transform="translate(-23.62 86.94) rotate(-32.58)" />
        <rect fill="var(--tl-action-hover)" x="123.86" y="86.1" width="30.13" height="1.81" transform="translate(-24.99 88.51) rotate(-32.58)" />
        <polygon fill="var(--tl-ds-eeebff)" points="56.48 84.31 46.43 99.68 48.24 102.57 76.52 84.5 74.58 81.47 56.48 84.31" />
        <polygon fill="var(--tl-white)" points="72.07 84.09 57.41 85.76 49.76 98.35 72.07 84.09" />
        <rect fill="var(--tl-ds-eeebff)" x="52.43" y="94.3" width="29.98" height="14.25" transform="translate(-44.01 52.27) rotate(-32.58)" />
        <rect fill="var(--tl-white)" x="57.84" y="98.93" width="4.68" height="14.25" transform="translate(-47.64 49.1) rotate(-32.58)" />
        <path fill="var(--tl-action-hover)" d="M70.46,99.22l3.96,6.21-6.31,4.03-3.96-6.2c-1.12-1.75-.61-4.06,1.13-5.18h0C67.03,96.97,69.34,97.48,70.46,99.22Z" />
        <rect fill="var(--tl-white)" x="72.32" y="89.68" width="4.68" height="14.25" transform="translate(-40.38 55.44) rotate(-32.58)" />
        <path fill="var(--tl-ds-eeebff)" d="M86.57,100.35l-28.17,18-.07-.11c-.64-.99-.35-2.310.65-2.95l24.57-15.71c1-.63,2.32-.34,2.95.65L86.57,100.35Z" />
        <path fill="var(--tl-ds-eeebff)" d="M75.94,87.53l-24.71,15.8c-.98.63-2.3.34-2.92-.65l-.07-.11,28.28-18.07.07.11C77.22,85.59,76.93,86.9,75.94,87.53Z" />
        <path fill="var(--tl-ds-eeebff)" d="M89.35,101.26l-31.29,20h0c-.68-1.06-.36-2.47.71-3.15l9.5-6.07,17.93-11.45C87.27,99.9,88.67,100.21,89.35,101.26H89.35Z" />
      </>}
    </svg>
  );
}
