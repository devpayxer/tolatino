"use client";
// @ts-nocheck — portado por scripts/portar-sistema.mjs desde docs/diseno/design-system/components-web/components/layout/SiteHeader.js
// (To'Latino Design System, bundle del 2 nov 2026). No editar a mano: los cambios se hacen en el componente tipado
// que lo reemplace, o en el script. Colores = tokens (var(--tl-…)).
import * as React from "react";
import { __ds_scope } from "../scope.js";


const mono = "'JetBrains Mono',monospace";
const Logo = ({
  size,
  font,
  base
}) => /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("img", {
  src: base + 'logo-tolatino.svg',
  alt: "To'Latino",
  style: {
    width: size,
    height: size,
    display: 'block',
    flex: 'none'
  }
}), /*#__PURE__*/React.createElement("span", {
  'data-marca': '',
  style: {
    whiteSpace: 'nowrap',
    font: '800 ' + (typeof font === 'number' ? font + 'px' : font) + '/1 Sora,sans-serif',
    letterSpacing: '-.04em',
    color: 'var(--tl-ink)'
  }
}, "To", /*#__PURE__*/React.createElement("span", {
  style: {
    color: 'var(--tl-brand)'
  }
}, "\u2019"), "Latino"));
const stop = f => e => {
  if (e && e.stopPropagation) e.stopPropagation();
  f && f();
};
function Bell({
  unread,
  onClick,
  label
}) {
  return /*#__PURE__*/React.createElement("span", {
    onClick: onClick,
    role: "button",
    tabIndex: 0,
    "aria-label": label,
    onKeyDown: e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick && onClick();
      }
    },
    style: {
      position: 'relative',
      width: 44,
      height: 44,
      borderRadius: 13,
      border: '1px solid rgba(11,14,18,.1)',
      display: 'grid',
      placeItems: 'center',
      flex: 'none',
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "bell",
    size: 18
  }), typeof unread === 'number' && unread > 0 ? /*#__PURE__*/React.createElement("span", {
    // 18 dic · Con un número (la campana en vivo de la app): el contador, como Facebook e Instagram; «99+» desde 100.
    "data-campana-n": unread,
    "aria-hidden": true,
    style: {
      position: 'absolute',
      top: 4,
      right: 3,
      minWidth: 18,
      height: 18,
      padding: '0 5px',
      boxSizing: 'border-box',
      borderRadius: 99,
      background: 'var(--tl-mod-events)',
      border: '1.5px solid var(--tl-white)',
      color: 'var(--tl-white)',
      display: 'grid',
      placeItems: 'center',
      font: "700 10px/1 'JetBrains Mono',monospace"
    }
  }, unread > 99 ? '99+' : String(unread)) : unread ? /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      top: 11,
      right: 12,
      width: 7,
      height: 7,
      borderRadius: 99,
      background: 'var(--tl-mod-events)',
      border: '1.5px solid var(--tl-white)'
    }
  }) : null);
}
function Avatar({
  initials,
  onClick,
  lang,
  avatarLabel = typeof lang !== 'undefined' && lang === 'EN' ? "My account" : "Mi cuenta"
}) {
  return /*#__PURE__*/React.createElement("span", {
    onClick: onClick,
    ...__ds_scope.__btn(onClick, avatarLabel, undefined),
    style: {
      width: 44,
      height: 44,
      borderRadius: 99,
      background: 'rgba(75,55,245,.12)',
      color: 'var(--tl-action)',
      display: 'grid',
      placeItems: 'center',
      font: '800 12px ' + mono,
      flex: 'none',
      cursor: 'pointer'
    }
  }, initials);
}
function Lang({
  lang,
  onClick
}) {
  return /*#__PURE__*/React.createElement("span", {
    onClick: onClick,
    ...__ds_scope.__btn(onClick, (lang === 'EN' ? 'Language: ' : 'Idioma: ') + lang, undefined),
    style: {
      padding: '8px 10px',
      minWidth: 44,
      minHeight: 44,
      boxSizing: 'border-box',
      display: 'grid',
      placeItems: 'center',
      borderRadius: 13,
      border: '1px solid rgba(11,14,18,.12)',
      font: '700 11px ' + mono,
      cursor: 'pointer',
      flex: 'none'
    }
  }, lang);
}
function SiteHeader({
  variant = 'mobile',
  city = 'Hazleton, PA',
  cityShort = 'Hazleton',
  radius = '5 mi',
  lang = 'ES',
  member,
  initials,
  unread,
  searchPlaceholder,
  loginLabel = 'Entrar',
  publishLabel = 'Publicar mi negocio',
  showPublish = true,
  tabs = [],
  activeTab,
  onTab,
  onHome,
  onSearch,
  onCity,
  onLang,
  onBell,
  bellLabel,
  onLogin,
  onAvatar,
  onPublish,
  assetBase = 'assets/',
  sticky,
  compact,
  style
}) {
  const auth = member ? /*#__PURE__*/React.createElement(Avatar, {
    initials: initials,
    onClick: onAvatar,
    avatarLabel: lang === 'EN' ? 'My account' : 'Mi cuenta'
  }) : null;
  if (variant === 'mobile') return /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--tl-white)',
      borderBottom: '1px solid rgba(11,14,18,.07)',
      padding: compact ? '6px 16px 10px' : '6px 20px 14px',
      ...(sticky ? {
        position: 'sticky',
        top: 0,
        zIndex: 20
      } : {}),
      ...style
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: onHome,
    ...__ds_scope.__btn(onHome, "To\u2019Latino", undefined),
    style: {
      flex: 1,
      minWidth: 0,
      minHeight: 44,
      containerType: 'inline-size',
      display: 'flex',
      alignItems: 'center',
      gap: 9,
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement(Logo, {
    size: 28,
    font: 'clamp(15px, calc((100cqi - 37px) / 4.4), 23px)',
    base: assetBase
  })), /*#__PURE__*/React.createElement(Lang, {
    lang: lang,
    onClick: onLang
  }), /*#__PURE__*/React.createElement(Bell, {
    unread: unread,
    onClick: onBell,
    label: bellLabel || (typeof unread === 'number' && unread > 0 ? (lang === 'EN' ? `Notifications, ${unread} unread` : `Notificaciones, ${unread} sin leer`) : lang === 'EN' ? (unread ? 'Notifications, unread' : 'Notifications') : unread ? 'Notificaciones, sin leer' : 'Notificaciones')
  }), auth || /*#__PURE__*/React.createElement(__ds_scope.Button, {
    size: "sm",
    onClick: onLogin
  }, loginLabel)), compact ? null : /*#__PURE__*/React.createElement("div", {
    onClick: onSearch,
    ...__ds_scope.__btn(onSearch, undefined, undefined, !!onCity),
    style: {
      marginTop: 12,
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      padding: '0 14px',
      borderRadius: 16,
      background: 'var(--tl-paper)',
      border: '1px solid rgba(11,14,18,.08)',
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "search",
    size: 18,
    color: "rgba(11,14,18,.6)"
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      flex: 1,
      minWidth: 0,
      font: '500 14px Manrope,sans-serif',
      lineHeight: '44px',
      color: 'rgba(11,14,18,.6)',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis'
    }
  }, /*#__PURE__*/React.createElement("span", {
    ...(onCity ? __ds_scope.__btn(onSearch) : {}),
    style: {
      display: 'block',
      overflow: 'hidden',
      textOverflow: 'ellipsis'
    }
  }, searchPlaceholder || 'Buscar en ' + cityShort)), /*#__PURE__*/React.createElement("span", {
    onClick: stop(onCity),
    ...__ds_scope.__btn(stop(onCity), undefined, undefined),
    style: {
      display: 'flex',
      alignItems: 'center',
      alignSelf: 'stretch',
      minHeight: 44,
      minWidth: 44,
      flex: 'none',
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 4,
      padding: '6px 9px',
      borderRadius: 9,
      background: 'var(--tl-white)',
      border: '1px solid rgba(11,14,18,.08)',
      font: '700 10.5px ' + mono,
      color: 'var(--tl-action)',
      flex: 'none'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "pin",
    size: 13,
    color: "var(--tl-action)"
  }), radius.toUpperCase()))));
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--tl-white)',
      borderBottom: '1px solid rgba(11,14,18,.08)',
      ...(sticky ? {
        position: 'sticky',
        top: 0,
        zIndex: 20
      } : {}),
      ...style
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      height: 76,
      padding: '0 30px',
      display: 'flex',
      alignItems: 'center',
      gap: 20
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: onHome,
    ...__ds_scope.__btn(onHome, "To\u2019Latino", undefined),
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      cursor: 'pointer',
      flex: 'none'
    }
  }, /*#__PURE__*/React.createElement(Logo, {
    size: 30,
    font: 23,
    base: assetBase
  })), /*#__PURE__*/React.createElement("div", {
    onClick: onSearch,
    ...__ds_scope.__btn(onSearch, undefined, undefined, !!onCity),
    style: {
      flex: 1,
      minWidth: 0,
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      padding: '12px 14px 12px 16px',
      borderRadius: 16,
      background: 'var(--tl-paper)',
      border: '1px solid rgba(11,14,18,.08)',
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "search",
    size: 18,
    color: "rgba(11,14,18,.6)"
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      flex: 1,
      minWidth: 0,
      font: '500 14px Manrope,sans-serif',
      lineHeight: '24px',
      color: 'rgba(11,14,18,.6)',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis'
    }
  }, /*#__PURE__*/React.createElement("span", {
    ...(onCity ? __ds_scope.__btn(onSearch) : {}),
    style: {
      display: 'block',
      overflow: 'hidden',
      textOverflow: 'ellipsis'
    }
  }, searchPlaceholder || 'Buscar negocios, eventos y más en ' + cityShort)), /*#__PURE__*/React.createElement("span", {
    onClick: stop(onCity),
    ...__ds_scope.__btn(stop(onCity), undefined, undefined),
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      padding: '7px 11px',
      borderRadius: 10,
      background: 'var(--tl-white)',
      border: '1px solid rgba(11,14,18,.08)',
      font: '700 12.5px Manrope,sans-serif',
      flex: 'none',
      whiteSpace: 'nowrap'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "pin",
    size: 15,
    color: "var(--tl-action)"
  }), city, " \xB7 ", radius, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "chevronDown",
    size: 13,
    strokeWidth: 2
  }))), /*#__PURE__*/React.createElement(Lang, {
    lang: lang,
    onClick: onLang
  }), /*#__PURE__*/React.createElement(Bell, {
    unread: unread,
    onClick: onBell,
    label: bellLabel || (typeof unread === 'number' && unread > 0 ? (lang === 'EN' ? `Notifications, ${unread} unread` : `Notificaciones, ${unread} sin leer`) : lang === 'EN' ? (unread ? 'Notifications, unread' : 'Notifications') : unread ? 'Notificaciones, sin leer' : 'Notificaciones')
  }), auth || /*#__PURE__*/React.createElement(__ds_scope.Button, {
    variant: "secondary",
    size: "md",
    onClick: onLogin
  }, loginLabel), showPublish ? /*#__PURE__*/React.createElement(__ds_scope.Button, {
    size: "md",
    onClick: onPublish
  }, publishLabel) : null), tabs.length ? /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '0 30px',
      display: 'flex',
      justifyContent: 'center',
      gap: 44,
      overflowX: 'auto',
      scrollbarWidth: 'none'
    }
  }, tabs.map(t => {
    const on = t.id === activeTab;
    return /*#__PURE__*/React.createElement("div", {
      key: t.id,
      onClick: () => onTab && onTab(t.id),
      ...__ds_scope.__btn(() => onTab && onTab(t.id), undefined, undefined),
      style: {
        flex: 'none',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '13px 2px 13px',
        font: '800 14px ' + mono,
        letterSpacing: '.08em',
        color: on ? 'var(--tl-ink)' : 'rgba(11,14,18,.72)',
        borderBottom: '3px solid ' + (on ? 'var(--tl-ink)' : 'transparent'),
        cursor: 'pointer',
        whiteSpace: 'nowrap'
      }
    }, t.art ? t.art : t.icon ? /*#__PURE__*/React.createElement(__ds_scope.Icon, {
      name: t.icon,
      size: 16,
      strokeWidth: 1.9
    }) : null, t.label);
  })) : null);
}
Object.assign(__ds_scope, { SiteHeader });
