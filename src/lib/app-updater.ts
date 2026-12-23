'use client';

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const GITHUB_REPO = 'm4rxhytz/finance-app';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.financeve.app';
const FALLBACK_VERSION = '8.0.1';

export interface DownloadProgressEvent {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

export interface InstallStatusEvent {
  status: 'success' | 'cancelled' | 'failed';
  code: number;
  message: string;
}

interface AppUpdaterNative {
  getInstalledVersion(): Promise<{ versionName: string; versionCode: number; isPlayStore?: boolean }>;
  canRequestPackageInstalls(): Promise<{ allowed: boolean }>;
  openInstallPermissionSettings(): Promise<{ opened: boolean }>;
  downloadAndInstallApk(opts: {
    url: string;
    filename: string;
  }): Promise<{ status: 'installing' | 'needs_permission'; filename: string; sizeBytes: number }>;
  installCachedApk(opts: {
    filename: string;
  }): Promise<{ status: 'installing' | 'needs_permission'; filename: string }>;
  saveCachedApkToDownloads(opts: {
    filename: string;
  }): Promise<{ saved: boolean; path: string }>;
  notifyUpdateAvailable(opts: {
    latestVersion: string;
    releaseTitle?: string;
  }): Promise<{ notified: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'installStatus',
    listenerFunc: (data: InstallStatusEvent) => void
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterNative>('AppUpdater');

export interface ReleaseBullet {
  title?: string;
  text: string;
}

export interface ReleaseChangelogEntry {
  version: string;
  title: string;
  publishedAt: string;
  summary: string;
  items: ReleaseBullet[];
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseTitle: string;
  releaseNotes: string;
  publishedAt: string;
  apkUrl: string;
  apkName: string;
  apkSizeBytes: number;
  releaseUrl: string;
  checkedAt: string;
  changelog: ReleaseChangelogEntry[];
}

interface GithubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GithubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GithubReleaseAsset[];
}

function stripInlineMarkdown(s: string): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

export function parseReleaseNotes(raw: string): { summary: string; items: ReleaseBullet[] } {
  const lines = (raw || '').replace(/\r\n/g, '\n').split('\n');
  const summaryLines: string[] = [];
  const items: ReleaseBullet[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#{1,6}\s+/.test(line)) {
      if (items.length === 0) {
        summaryLines.push(stripInlineMarkdown(line.replace(/^#{1,6}\s+/, '')));
      }
      continue;
    }
    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      const cleaned = stripInlineMarkdown(bulletMatch[1]);
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx > 0 && colonIdx <= 48 && colonIdx < cleaned.length - 1) {
        items.push({
          title: cleaned.slice(0, colonIdx).trim(),
          text: cleaned.slice(colonIdx + 1).trim(),
        });
      } else {
        items.push({ text: cleaned });
      }
    } else if (items.length === 0) {
      summaryLines.push(stripInlineMarkdown(line));
    }
  }

  return {
    summary: summaryLines.join(' ').trim(),
    items,
  };
}

export const LOCAL_CHANGELOG_FALLBACK: ReleaseChangelogEntry[] = [
  {
    version: '8.0.1',
    title: 'Finanshin v8.0.1 — Pulido visual y modo oscuro',
    publishedAt: '',
    summary: 'Unificación visual en toda la app: selectores modernos, interruptores y control deslizante estilizados, mejoras de contraste en modo oscuro, botones de ayuda unificados y textos actualizados a Finanshin.',
    items: [
      {
        title: 'Selectores modernos en toda la app',
        text: 'Se reemplazaron todos los menús desplegables nativos por el selector estilizado de Finanshin en Categorías, Deudas, Inventario, Listas, Metas, Recurrentes, Tarjetas, selector de hora y borradores por voz.',
      },
      {
        title: 'Interruptores y control deslizante',
        text: 'Nuevo interruptor animado adaptado a todas las paletas (incluyendo Grafito en modo oscuro) y control deslizante personalizado en el planificador de Presupuestos.',
      },
      {
        title: 'Contraste mejorado en modo oscuro',
        text: 'Cobertura explícita de modo oscuro en el editor de monedas, balances adicionales, avisos, alertas y botones principales para evitar texto o controles con bajo contraste.',
      },
      {
        title: 'Ayuda unificada y animaciones',
        text: 'Todos los botones de ayuda ahora usan el diseño circular ? de Finanshin y los modales de Categorías y Metas tienen animación de entrada suave.',
      },
      {
        title: 'Marca Finanshin actualizada',
        text: 'Se actualizaron los textos visibles restantes a Finanshin en toda la interfaz.',
      },
    ],
  },
  {
    version: '8.0.0',
    title: 'Finanshin v8.0',
    publishedAt: '',
    summary: 'Gran actualización: nuevo nombre Finanshin, seguridad con huella y PIN, barra flotante, menú circular animado, presupuestos personalizados y notificaciones renovadas.',
    items: [
      {
        title: 'Nuevo nombre: Finanshin',
        text: 'La app ahora se llama Finanshin con nuevo logo horizontal interno (mismo ícono en tu teléfono).',
      },
      {
        title: 'Seguridad con huella y PIN',
        text: 'Bloqueo opcional al abrir la app con PIN de 4 dígitos, lector de huellas dactilares y recuperación con huella o contraseña de Cuenta y Nube.',
      },
      {
        title: 'Diseño renovado en Inicio',
        text: 'Nueva barra inferior flotante, botón + con menú circular animado (incluye acceso al Asistente), botón de ayuda ? integrado y círculo de Ingresos siempre verde en modo oscuro.',
      },
      {
        title: 'Efectivo USD a tasa USDT',
        text: 'Los dólares en efectivo ahora se calculan automáticamente a tasa USDT en tus balances y cuentas.',
      },
      {
        title: 'Gráfica mensual progresiva',
        text: 'La gráfica de balance ahora avanza del día 1 hasta el final del mes según tus ingresos y egresos.',
      },
      {
        title: 'Presupuestos personalizados',
        text: 'Nueva opción de fechas de cobro personalizadas (N días al mes) y moneda independiente (USD, Bs, USDT o EUR) por cada fuente o negocio.',
      },
      {
        title: 'Notificaciones mejoradas',
        text: 'Nuevo diseño visual Tasa Actualizada con iconos de USD (BCV), USDT y EUR, mayor fiabilidad en segundo plano y aviso directo para analizar cuentas cuando aún no tienes bancos.',
      },
      {
        title: 'Idioma, ayudas y respaldos',
        text: 'Selector de idioma Español/English en Configuración, guía interactiva en Cuenta y Nube y Perfil, copia cifrada que reemplaza la anterior y mejoras en Apoya al creador (WhatsApp directo y Binance ID).',
      },
      {
        title: 'Programa Betatester e Inventario',
        text: 'Nuevo acceso anticipado para probar funciones en desarrollo como el control de inventario del hogar.',
      },
    ],
  },
  {
    version: '7.7.1',
    title: 'Finance v7.7.1',
    publishedAt: '',
    summary: 'Mejoras en Apoya al creador: ahora copiar el Binance ID abre automáticamente la app de Binance y los enlaces de apoyo se abren de forma nativa.',
    items: [
      {
        title: 'Apoya al creador',
        text: 'Nuevos métodos activos (Binance ID y Ko-fi) en orden mejorado.',
      },
      {
        title: 'Acceso directo a Binance',
        text: 'Al pulsar Copiar y abrir en Binance ID se copia el identificador y se abre directamente la app de Binance para realizar el aporte.',
      },
    ],
  },
  {
    version: '7.7.0',
    title: 'Finance v7.7 — Tema oscuro (primera muestra)',
    publishedAt: '',
    summary: 'Primera muestra para la versión de tema oscuro, con pestañas para elegir entre Tema claro (predeterminado) y Tema oscuro.',
    items: [
      {
        title: 'Primera muestra de Tema oscuro',
        text: 'Ahora puedes alternar entre Tema claro y Tema oscuro desde Configuración → Apariencia.',
      },
      {
        title: 'Tema claro predeterminado',
        text: 'Tema claro se mantiene como opción predeterminada cada vez que instalas la app.',
      },
      {
        title: 'Adaptación visual del sistema',
        text: 'Las barras del sistema, modales, selectores y pantalla de carga se adaptan automáticamente al tema elegido.',
      },
    ],
  },
  {
    version: '7.6.0',
    title: 'Finance v7.6',
    publishedAt: '',
    summary: 'Notificación automática al resolver tus reportes, reportes vinculados a Cuenta y Nube y Perfil unificado.',
    items: [
      {
        title: 'Notificación al resolver reportes',
        text: 'Ahora recibirás un aviso cuando un error o sugerencia que enviaste quede resuelto, además de poder ver el estado de tus reportes.',
      },
      {
        title: 'Reportes con Cuenta y Nube',
        text: 'Para enviar reportes ahora es necesario iniciar sesión en Cuenta y Nube.',
      },
      {
        title: 'Perfil unificado con Cuenta y Nube',
        text: 'El acceso de Perfil ahora abre directamente Cuenta y Nube manteniendo tus campos de nombre y apellido en un solo lugar.',
      },
    ],
  },
  {
    version: '7.5.2',
    title: 'Finance v7.5.2',
    publishedAt: '',
    summary: 'Se arreglaron bugs.',
    items: [{ text: 'Se arreglaron bugs.' }],
  },
  {
    version: '7.5.1',
    title: 'Finance v7.5.1',
    publishedAt: '',
    summary: 'Corrección de la barra superior nativa en teléfonos Android 10+ al abrir la aplicación.',
    items: [
      {
        title: 'Corrección en barra superior (Android)',
        text: 'Se eliminó la barra superior nativa clara con el nombre de la app que aparecía por error al abrir en algunos teléfonos Android y se aseguró el contraste correcto de la barra de estado y pantalla de arranque.',
      },
    ],
  },
  {
    version: '7.5.0',
    title: 'Finance v7.5',
    publishedAt: '',
    summary: 'Nueva opción para reportar errores o sugerencias, sección Sobre mí con acceso a GitHub y mejoras en Apoya al creador.',
    items: [
      {
        title: 'Reportar un error o sugerencia',
        text: 'Ahora en Configuración (debajo de Apoya al creador) puedes enviar reportes de errores o sugerencias sin compartir nunca tus datos financieros.',
      },
      {
        title: 'Sección Sobre mí y GitHub',
        text: 'Conoce la historia de Finance y abre directamente su repositorio oficial en GitHub desde Configuración.',
      },
      {
        title: 'Apoya al creador en vivo',
        text: 'La meta y los métodos de apoyo ahora se actualizan en tiempo real y se mantienen disponibles incluso sin conexión.',
      },
    ],
  },
  {
    version: '7.3.0',
    title: 'Finance v7.3',
    publishedAt: '',
    summary: 'Validación estricta de ingresos y límite real del saldo disponible al asignar egresos en Presupuestos.',
    items: [
      {
        title: 'Validación estricta en Presupuestos',
        text: 'Ya no se puede avanzar en el paso de fuentes de ingreso sin colocar un monto real mayor a 0.',
      },
      {
        title: 'Límite real al asignar egresos',
        text: 'El planificador descuenta en vivo lo disponible y bloquea asignar más dinero del saldo libre tras apartar el ahorro.',
      },
    ],
  },
  {
    version: '7.2.0',
    title: 'Finance v7.2',
    publishedAt: '',
    summary: 'Guía interactiva ahora también en Presupuestos y animación de ayuda mucho más fluida.',
    items: [
      {
        title: 'Guía interactiva en Presupuestos',
        text: 'Al pulsar ? en Presupuestos (y dentro del planificador paso a paso) se oscurece la pantalla y se resalta cada opción con su explicación.',
      },
      {
        title: 'Movimiento más fluido en la ayuda',
        text: 'Rediseño completo de la transición del foco con animación acelerada por GPU a 60/120 fps, sin tirones al cambiar de paso ni al desplazar la pantalla.',
      },
    ],
  },
  {
    version: '7.1.0',
    title: 'Finance v7.1',
    publishedAt: '',
    summary: 'Apertura mucho más fluida y rápida, eliminación definitiva de datos de demostración y reinicio limpio único conservando tu cuenta.',
    items: [
      {
        title: 'Inicio más fluido y veloz',
        text: 'Optimización de carga modular (los modales y herramientas se cargan solo al abrirlos), consultas escalonadas tras el desvanecimiento del logo y animación acelerada por GPU en Android.',
      },
      {
        title: 'Sin datos de demostración',
        text: 'Se eliminó permanentemente el modo de datos de prueba para evitar que se carguen movimientos, metas o tarjetas que no registraste.',
      },
      {
        title: 'Reinicio limpio único',
        text: 'Al actualizar a v7.1 se limpian una sola vez los registros financieros y widgets locales para empezar en cero, manteniendo intactos tu cuenta, perfil, PIN, preferencias y tasas.',
      },
    ],
  },
  {
    version: '7.0.0',
    title: 'Finance v7.0',
    publishedAt: '',
    summary: 'Auditoría completa de seguridad y optimización de rendimiento en toda la app.',
    items: [
      {
        title: 'Seguridad reforzada',
        text: 'Actualización crítica del motor Android (Capacitor 6.2.2+), bloqueo de copias sin cifrar del sistema, verificación estricta de dominios HTTPS en actualizaciones y validación reforzada del cifrado AES-256.',
      },
      {
        title: 'App más rápida y liviana',
        text: 'Optimización de los 47 logos de bancos y billeteras (carga mucho más fluida y menor peso del APK) y reducción de renderizados innecesarios en toda la interfaz.',
      },
    ],
  },
  {
    version: '6.7.0',
    title: 'Finance v6.7',
    publishedAt: '',
    summary: 'Notificaciones push instantáneas incluso con la app completamente cerrada.',
    items: [
      {
        title: 'Notificaciones con la app cerrada',
        text: 'Se integró Firebase Cloud Messaging (FCM) para que las tasas cada 6 horas, avisos importantes y nuevas actualizaciones lleguen al instante incluso si cerraste Finance de segundo plano.',
      },
    ],
  },
  {
    version: '6.6.0',
    title: 'Finance v6.6',
    publishedAt: '',
    summary: 'Listas desplegables estilizadas, guía interactiva en Inicio, Apoya al creador en Configuración y transición suave al abrir la app.',
    items: [
      {
        title: 'Listas desplegables estilizadas',
        text: 'Se reemplazaron los menús desplegables oscuros del sistema por ventanas claras y estilizadas (con logos de bancos y billeteras en Balances extra, sin duplicar la moneda).',
      },
      {
        title: 'Guía interactiva en Inicio',
        text: 'Al pulsar el botón de ayuda (?) en Inicio, la pantalla se oscurece y resalta cada opción paso a paso con una explicación junto al elemento seleccionado.',
      },
      {
        title: 'Desvanecimiento suave al abrir',
        text: 'El logo inicial de carga ahora se desvanece suavemente al mostrar la pantalla principal.',
      },
      {
        title: 'Apoya al creador en Configuración',
        text: 'Ahora también tienes el acceso a Apoya al creador al final de Configuración, justo arriba de Comenzar de cero.',
      },
    ],
  },
  {
    version: '6.5.1',
    title: 'Finance v6.5.1',
    publishedAt: '',
    summary: 'Ajuste visual en Inicio para un encabezado más discreto.',
    items: [
      {
        title: 'Ajuste visual en Inicio',
        text: 'Se redujo el tamaño del logo superior para que se vea más discreto y equilibrado.',
      },
    ],
  },
  {
    version: '6.5.0',
    title: 'Finance v6.5',
    publishedAt: '',
    summary: 'Nuevo logo horizontal en Inicio, sección Apoya al creador y ventana de actualizaciones más limpia.',
    items: [
      {
        title: 'Nuevo logo en Inicio',
        text: 'Se integró el nuevo logo horizontal de Finance con esquinas redondeadas, centrado en el encabezado principal.',
      },
      {
        title: 'Sección Apoya al creador',
        text: 'Disponible en Menú debajo de Actualizaciones con la meta de publicación en Google Play ($25 USD), opciones privadas de apoyo voluntario y botón para compartir Finance.',
      },
      {
        title: 'Actualizaciones más limpias',
        text: 'Se simplificó la ventana de actualizaciones eliminando el botón inferior de guardado manual.',
      },
    ],
  },
  {
    version: '6.4.0',
    title: 'Finance v6.4',
    publishedAt: '',
    summary: 'Pantalla de carga con el logo oficial de Finance centrado al abrir la app.',
    items: [
      {
        title: 'Pantalla de inicio con logo',
        text: 'Al abrir Finance ahora se muestra el logo oficial centrado mientras carga la aplicación, eliminando la pantalla en blanco inicial.',
      },
    ],
  },
  {
    version: '6.3.0',
    title: 'Finance v6.3',
    publishedAt: '',
    summary: 'Logo oficial corregido en notificaciones y avisos en tiempo real.',
    items: [
      {
        title: 'Logo oficial en notificaciones',
        text: 'Se corrigió el icono de las notificaciones para mostrar la silueta oficial de Finance con acento verde esmeralda en lugar de un cuadrado blanco.',
      },
      {
        title: 'Avisos y novedades en tiempo real',
        text: 'Los avisos importantes de Inicio ahora se actualizan al instante al abrir la app, al volver de segundo plano y al recuperar conexión, sin bloquear avisos nuevos.',
      },
      {
        title: 'Notificaciones de novedades',
        text: 'Soporte mejorado para recibir avisos importantes y actualizaciones de Finance en segundo plano (manteniendo las tasas cada 6 horas únicamente con USD, EUR y USDT).',
      },
    ],
  },
  {
    version: '6.2.0',
    title: 'Finance v6.2',
    publishedAt: '',
    summary: 'Nuevo icono oficial de Finance y pantalla de Cuenta y Nube mucho más clara.',
    items: [
      {
        title: 'Icono oficial de Finance',
        text: 'Se integró el nuevo logo oficial en el icono de Android (adaptable y redondo), pantalla de carga y encabezado de Inicio.',
      },
      {
        title: 'Cuenta y Nube más intuitiva',
        text: 'Botón directo "Volver al inicio" al iniciar sesión, copia de seguridad opcional desplegable con textos más claros y mensajes de error traducidos al español.',
      },
    ],
  },
  {
    version: '6.1.0',
    title: 'Finance v6.1',
    publishedAt: '',
    summary: 'Mejoras de inicio de sesión y verificación de correo en la nube.',
    items: [
      {
        title: 'Ver contraseña al escribir',
        text: 'Nuevo botón del ojito en Cuenta y Nube (inicio de sesión, registro y claves de respaldo cifrado), sin autocorrección ni mayúscula automática del teclado.',
      },
      {
        title: 'Confirmación de correo en la nube',
        text: 'Enlace de verificación apuntando a GitHub Pages (sin redirecciones locales).',
      },
    ],
  },
  {
    version: '6.0.0',
    title: 'Finance v6.0',
    publishedAt: '',
    summary: 'Cuentas opcionales seguras, respaldo en la nube cifrado AES-256-GCM y actualizaciones remotas.',
    items: [
      {
        title: 'Cuentas opcionales y seguras',
        text: 'Puedes seguir usando Finance 100% local o crear tu cuenta opcional en Menú > Cuenta y Nube.',
      },
      {
        title: 'Respaldo cifrado Zero-Knowledge (AES-256-GCM)',
        text: 'Tu respaldo se cifra en tu teléfono con PBKDF2 (250.000 iteraciones) + AES-256-GCM antes de subirlo para máxima privacidad.',
      },
      {
        title: 'Avisos y actualizaciones remotas',
        text: 'Recepción automática de avisos importantes y nuevas versiones de la app.',
      },
      {
        title: 'Seguridad reforzada',
        text: 'Aislamiento de datos por usuario con Row Level Security (RLS) forzado.',
      },
    ],
  },
  {
    version: '5.0.0',
    title: 'Finance v5.0',
    publishedAt: '',
    summary: 'Balances extra de criptomonedas, actualización cada 10 min, arreglo para Honor MagicOS y notificaciones reales en segundo plano.',
    items: [
      {
        title: 'Agregar más balances',
        text: 'En Mis balances puedes agregar EUR y criptomonedas (BTC, ETH, SOL, BNB, USDC, XRP, TRX, TON, LTC, DOGE), registrar saldo indicando la cuenta o billetera y alternar el equivalente entre USD y Bs.',
      },
      {
        title: 'Criptos cada 10 minutos (sin notificaciones)',
        text: 'Las tasas de criptomonedas se actualizan en silencio cada 10 minutos mientras usas la app; las notificaciones de tasas siguen mostrando únicamente USD, EUR y USDT.',
      },
      {
        title: 'Instalación corregida en Honor / MagicOS',
        text: 'El actualizador ahora usa PackageInstaller.Session nativo y añade opción para guardar el APK en Descargas/Finance si algún dispositivo bloquea la instalación interna.',
      },
      {
        title: 'Notificaciones sin abrir la app',
        text: 'Se agregó AlarmManager con setAndAllowWhileIdle y reinicio automático al encender el teléfono para recibir tanto tasas cada 6 h como avisos de nuevas versiones sin entrar a la app.',
      },
    ],
  },
  {
    version: '4.5.0',
    title: 'Finance v4.5',
    publishedAt: '',
    summary: 'Monedas editables en Mi balance, logos oficiales de criptomonedas y variación en vivo.',
    items: [
      {
        title: 'Editor de monedas del balance',
        text: 'Desde Ajustes > Monedas del balance o Inicio > Ajustes > Monedas puedes quitar Bs, USD, EUR o USDT, reordenarlos y agregar criptomonedas populares.',
      },
      {
        title: 'Logos oficiales de criptomonedas',
        text: 'Incluye los logos oficiales locales de USDT, BTC, ETH, SOL, BNB, USDC, XRP, TRX, TON, LTC y DOGE.',
      },
      {
        title: 'Precios en vivo y variación Subió / Bajó',
        text: 'Muestra el precio actualizado y si subió o bajó tanto en divisas (USD, EUR, USDT) como en criptomonedas desde Binance y CoinGecko.',
      },
      {
        title: 'Notificaciones limpias',
        text: 'Las notificaciones automáticas de tasas cada 6 horas siguen mostrando únicamente USD, EUR y USDT, sin criptomonedas adicionales.',
      },
    ],
  },
  {
    version: '4.1.0',
    title: 'Finance v4.1',
    publishedAt: '',
    summary: 'Notificaciones automáticas cuando hay nuevas versiones disponibles.',
    items: [
      {
        title: 'Notificaciones de nuevas actualizaciones',
        text: 'Ahora recibirás una notificación automática cuando salga una nueva versión de Finance (sin avisos repetidos para la misma versión).',
      },
    ],
  },
  {
    version: '4.0.0',
    title: 'Finance v4.0',
    publishedAt: '',
    summary: 'Instalación más rápida en teléfonos, historial de novedades y mejoras en Ingresos, Egresos y Cuentas.',
    items: [
      {
        title: 'Instalación mucho más rápida',
        text: 'Se eliminó la librería pesada WorkManager y permisos innecesarios de segundo plano, reemplazándola por el programador nativo de Android para evitar bloqueos al instalar.',
      },
      {
        title: 'Detalle de novedades en Actualizaciones',
        text: 'Ahora puedes ver exactamente qué se agregó y corrigió en la versión nueva y consultar el historial de versiones anteriores.',
      },
      {
        title: 'Botón rápido en Ingresos y Egresos',
        text: 'Se agregó el botón "Agregar ingreso" y "Agregar egreso" directamente dentro de cada pestaña.',
      },
      {
        title: 'Cuentas iniciales limpias',
        text: 'Se quitó Banesco como cuenta predeterminada; ahora inicias solo con Efectivo (USD) y Efectivo (Bs).',
      },
    ],
  },
  {
    version: '3.0.0',
    title: 'Finance v3.0',
    publishedAt: '',
    summary: 'Sincronización de tasas en segundo plano y detalle de novedades.',
    items: [
      {
        title: 'Tasas cada 6 horas',
        text: 'Actualiza Dólar BCV, Euro BCV, USDT Binance y Paralelo en segundo plano conservando siempre el último dato válido.',
      },
      {
        title: 'Notificación nativa',
        text: 'Aviso cada 6 horas "Finance: tasa actualizada" con Euro, Dólar y USDT (activable en Ajustes > Notificaciones).',
      },
      {
        title: 'Qué se actualizó',
        text: 'El panel de Actualizaciones ahora muestra de forma limpia los cambios, mejoras y correcciones de cada versión.',
      },
    ],
  },
  {
    version: '2.0.0',
    title: 'Finance v2.0',
    publishedAt: '',
    summary: 'Actualizador integrado y correcciones clave de interfaz.',
    items: [
      {
        title: 'Actualizador en Menú',
        text: 'Comprueba, descarga e instala nuevas versiones sin entrar a GitHub.',
      },
      {
        title: 'Semicírculo en Cuentas',
        text: 'Separación fija de 6 px entre segmentos para evitar solapamientos.',
      },
      {
        title: 'Botón Atrás en Android',
        text: 'Vuelve a la pantalla anterior o cierra modales antes de salir de la app.',
      },
      {
        title: 'Modo claro bloqueado',
        text: 'Se mantiene siempre en tema claro sin importar el ajuste del teléfono.',
      },
      {
        title: 'Bs y USDT en Inicio',
        text: 'Selector Bs antes de USD en Mi balance y tarjeta de USDT en Mis balances.',
      },
      {
        title: 'Asistente',
        text: 'Pantalla limpia de Próximamente hasta su próxima actualización.',
      },
    ],
  },
  {
    version: '1.0.0',
    title: 'Finance v1.0',
    publishedAt: '',
    summary: 'Primera versión oficial optimizada para Android.',
    items: [
      {
        title: 'APK optimizada',
        text: 'Compilación con R8 (2.80 MB), sin QUERY_ALL_PACKAGES y paquete limpio com.financeve.app.',
      },
      {
        title: 'Perfil y niveles',
        text: 'Foto circular, nombre editable desde el menú de tres puntos y rasgos progresivos por movimientos.',
      },
      {
        title: 'Alertas estilizadas',
        text: 'Todas las ventanas emergentes, confirmaciones y hojas inferiores unificadas.',
      },
    ],
  },
];

function parseSemverParts(raw: string): [number, number, number] {
  const cleaned = (raw || '').trim().replace(/^v/i, '').split(/[-+]/)[0];
  const nums = cleaned
    .split('.')
    .map((p) => Number.parseInt(p, 10))
    .map((n) => (Number.isFinite(n) && n >= 0 ? n : 0));
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function getInstalledAppVersion(): Promise<{
  versionName: string;
  versionCode: number;
  isPlayStore?: boolean;
}> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      return await AppUpdater.getInstalledVersion();
    } catch {
      return { versionName: FALLBACK_VERSION, versionCode: 29, isPlayStore: false };
    }
  }
  return { versionName: FALLBACK_VERSION, versionCode: 29, isPlayStore: false };
}

export async function isPlayStoreBuild(): Promise<boolean> {
  const v = await getInstalledAppVersion();
  return Boolean(v.isPlayStore);
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const installed = await getInstalledAppVersion();
  const currentVersion = (installed.versionName || FALLBACK_VERSION).replace(/^v/i, '');

  const cloudReleasePromise = import('@/lib/cloud-service')
    .then((m) => m.fetchLatestCloudRelease())
    .catch(() => null);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=10`,
      {
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
        },
      }
    );
    const cloudRelease = await cloudReleasePromise;
    let data: GithubReleaseResponse | undefined;
    let stable: GithubReleaseResponse[] = [];
    if (res.ok) {
      const list = (await res.json()) as GithubReleaseResponse[];
      stable = (Array.isArray(list) ? list : []).filter(
        (r) => !r.draft && !r.prerelease
      );
      data = stable[0] || list[0];
    }

    const ghTag = data?.tag_name || currentVersion;
    const ghVersion = ghTag.replace(/^v/i, '');
    const ghAssets = Array.isArray(data?.assets) ? data.assets : [];
    const ghApkAsset =
      ghAssets.find((a) => a.name && /^finance.*\.apk$/i.test(a.name)) ||
      ghAssets.find((a) => a.name && /\.apk$/i.test(a.name));

    let latestVersion = ghVersion;
    let releaseTitle = data?.name || `Finance v${ghVersion}`;
    let releaseNotes = (data?.body || '').trim();
    let publishedAt = data?.published_at || '';
    let apkUrl = ghApkAsset?.browser_download_url || '';
    let apkName = ghApkAsset?.name || `Finance-v${ghVersion}.apk`;
    let apkSizeBytes = ghApkAsset?.size || 0;

    if (
      cloudRelease &&
      cloudRelease.apk_url?.startsWith('https://') &&
      (!data || compareSemver(cloudRelease.version, ghVersion) >= 0)
    ) {
      latestVersion = cloudRelease.version.replace(/^v/i, '');
      releaseTitle = cloudRelease.title || `Finance v${latestVersion}`;
      releaseNotes = cloudRelease.notes || releaseNotes;
      publishedAt = cloudRelease.published_at || publishedAt;
      apkUrl = cloudRelease.apk_url;
      apkName = cloudRelease.apk_name || `Finance-v${latestVersion}.apk`;
      apkSizeBytes = cloudRelease.apk_size_bytes || apkSizeBytes;
    }

    if (!data && !cloudRelease) {
      throw new Error('No se pudo consultar actualizaciones.');
    }

    const hasUpdate = Boolean(
      apkUrl && compareSemver(latestVersion, currentVersion) > 0
    );

    if (hasUpdate && Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      AppUpdater.notifyUpdateAvailable({
        latestVersion,
        releaseTitle,
      }).catch(() => undefined);
    }

    const parsedChangelog: ReleaseChangelogEntry[] = stable.map((rel) => {
      const ver = (rel.tag_name || '').replace(/^v/i, '');
      const parsed = parseReleaseNotes(rel.body || '');
      return {
        version: ver,
        title: rel.name || `Finance v${ver}`,
        publishedAt: rel.published_at || '',
        summary: parsed.summary,
        items: parsed.items,
      };
    });

    if (
      cloudRelease &&
      !parsedChangelog.some(
        (c) => compareSemver(c.version, cloudRelease.version) === 0
      )
    ) {
      const parsed = parseReleaseNotes(cloudRelease.notes || '');
      parsedChangelog.unshift({
        version: cloudRelease.version.replace(/^v/i, ''),
        title: cloudRelease.title || `Finance v${cloudRelease.version}`,
        publishedAt: cloudRelease.published_at || '',
        summary: parsed.summary,
        items: parsed.items,
      });
    }

    return {
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseTitle,
      releaseNotes,
      publishedAt,
      apkUrl,
      apkName,
      apkSizeBytes,
      releaseUrl: data?.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`,
      checkedAt: new Date().toISOString(),
      changelog: parsedChangelog.length > 0 ? parsedChangelog : LOCAL_CHANGELOG_FALLBACK,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function downloadAndInstallUpdate(
  apkUrl: string,
  apkName: string,
  onProgress?: (ev: DownloadProgressEvent) => void
): Promise<{ status: 'installing' | 'needs_permission' | 'browser'; filename: string }> {
  if (!(Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')) {
    if (typeof window !== 'undefined' && apkUrl) {
      window.open(apkUrl, '_blank', 'noopener,noreferrer');
    }
    return { status: 'browser', filename: apkName };
  }

  let handle: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      handle = await AppUpdater.addListener('downloadProgress', onProgress);
    }
    const res = await AppUpdater.downloadAndInstallApk({
      url: apkUrl,
      filename: apkName,
    });
    return { status: res.status, filename: res.filename };
  } finally {
    if (handle) {
      await handle.remove().catch(() => undefined);
    }
  }
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    await AppUpdater.openInstallPermissionSettings();
  }
}

export async function installCachedUpdate(
  apkName: string
): Promise<{ status: 'installing' | 'needs_permission' }> {
  const res = await AppUpdater.installCachedApk({ filename: apkName });
  return { status: res.status };
}

export async function saveCachedUpdateToDownloads(
  apkName: string
): Promise<{ saved: boolean; path: string }> {
  return await AppUpdater.saveCachedApkToDownloads({ filename: apkName });
}

export async function listenInstallStatus(
  handler: (ev: InstallStatusEvent) => void
): Promise<PluginListenerHandle | null> {
  if (!(Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')) {
    return null;
  }
  try {
    return await AppUpdater.addListener('installStatus', handler);
  } catch {
    return null;
  }
}
