# Finance

Aplicación de finanzas personales multimoneda para Venezuela (**VES, USD, EUR y USDT**), 100% gratis, sin límites ni funciones bloqueadas y con funcionamiento *offline-first*.

## Funcionalidades principales

- **Control multimoneda:** saldos separados en Bolívares y Dólares con conversión inmediata a tasa **USD BCV**, **EUR BCV**, **USDT Binance**, **Paralelo** o tasa personalizada.
- **Actualización automática de tasas:** sincroniza y guarda diariamente el historial de **USD, EUR, USDT y Paralelo** al abrir la app, cada 15 minutos, al volver de segundo plano y al recuperar conexión.
- **47 logos oficiales de bancos y billeteras:** bancos nacionales de Venezuela, billeteras internacionales y plataformas cripto empaquetados localmente.
- **Detección rápida de apps financieras:** escáner nativo en Android (sin `QUERY_ALL_PACKAGES`) que detecta apps instaladas para crear cuentas rápidamente.
- **Movimientos y programación automática:** registro manual, transferencias, gastos compartidos, comprobantes, calendario mensual y descuento automático en fecha y hora futuras.
- **Exportación local CSV/JSON:** guardado nativo en `Descargas/Finance/` y menú de compartir.
- **Perfil personal y niveles:** foto de perfil circular, nombre editable desde el menú `⋮`, niveles progresivos por cantidad de movimientos y análisis de hábitos (comer fuera, gasto nocturno, frecuencia de compra y más).
- **Diseño claro unificado:** tema base *Grafito y Carbón* con 4 paletas predeterminadas (*Grafito*, *Azul Marino*, *Verde Esmeralda*, *Morado Violeta*) y ventanas emergentes estilizadas.

## Stack técnico

- **Frontend:** Next.js 16 (App Router, exportación estática), React, TypeScript, Tailwind CSS y Lucide Icons.
- **Datos locales:** Dexie (IndexedDB).
- **Android:** Capacitor 6 con plugins nativos en Java (`FileExportPlugin` y `AppScannerPlugin`), compilación optimizada con R8.

## Desarrollo y compilación

### Web

```bash
npm install
# Opcional: copia .env.example a .env.local con tu URL y clave publishable de Supabase
npm run dev
```

### Android (APK)

1. Construye y sincroniza la app web:
   ```bash
   npm run build
   npx cap sync android
   ```
2. *(Opcional)* Para firmar una release propia, copia `android/keystore.properties.example` a `android/keystore.properties` con los datos de tu keystore (o usa las variables de entorno `FINANCE_STORE_FILE`, `FINANCE_STORE_PASSWORD`, `FINANCE_KEY_ALIAS` y `FINANCE_KEY_PASSWORD`). Si no se configura, Gradle firma automáticamente con la clave *debug*.
3. Compila el APK release:
   ```bash
   cd android
   ./gradlew assembleRelease
   ```

## Historial de versiones

Todas las APKs compiladas se encuentran en la pestaña **Releases** de este repositorio:

| Versión | Tag | Descripción |
| --- | --- | --- |
| **Finanshin v8.0.1** | `v8.0.1` | Pulido visual y modo oscuro: selectores modernos en toda la app (sin desplegables nativos), nuevos interruptores animados y control deslizante estilizado, contraste mejorado en modo oscuro, botones de ayuda `?` unificados, animaciones suaves en modales y textos actualizados a **Finanshin**. |
| **Finanshin v8.0** | `v8.0.0` | Nuevo nombre **Finanshin** con logo horizontal actualizado, seguridad real con PIN y lector de huellas (recuperable con huella o Cuenta y Nube), barra flotante, menú circular animado en `+` (con Asistente incluido), dólar en efectivo a tasa USDT, gráfica mensual progresiva, presupuestos con fechas de cobro personalizadas y moneda por fuente, notificaciones *Tasa Actualizada* con iconos de USD/USDT/EUR, selector de idioma (Español/English), guías en *Cuenta y Nube* y *Perfil*, reemplazo automático de copia cifrada, *Apoya al creador* estilizado con compartir por WhatsApp y acceso anticipado *Betatester*. |
| **Finance v7.7.1** | `v7.7.1` | Mejoras en *Apoya al creador*: nuevos métodos activos (*Binance ID* y *Ko-fi*) en orden mejorado, apertura directa de la app de Binance al pulsar *Copiar y abrir* y apertura nativa de enlaces externos. |
| **Finance v7.7** | `v7.7.0` | Primera muestra para la versión de tema oscuro: dos pestañas en *Configuración → Apariencia* (*Tema claro* predeterminado al instalar y *Tema oscuro*), con adaptación automática de barras del sistema, modales, selectores y pantalla de carga. |
| **Finance v7.6** | `v7.6.0` | Notificación automática cuando un reporte enviado queda resuelto (con historial de estado), reportes vinculados a *Cuenta y Nube* y *Perfil* unificado con *Cuenta y Nube* manteniendo *Nombre y apellido*. |
| **Finance v7.5.2** | `v7.5.2` | Se arreglaron bugs. |
| **Finance v7.5.1** | `v7.5.1` | Corrección en Android 10+: se eliminó la barra superior nativa clara con el nombre de la app que aparecía al abrir en algunos teléfonos y se aseguró el contraste correcto de la barra de estado. |
| **Finance v7.5** | `v7.5.0` | Nueva opción *Reportar un error o sugerencia* en *Configuración* (sin compartir datos financieros), sección *Sobre mí* con acceso directo al repositorio en GitHub y actualización en tiempo real de *Apoya al creador*. |
| **Finance v7.3** | `v7.3.0` | Validación estricta en *Presupuestos*: exige un monto real mayor a 0 en fuentes de ingreso antes de avanzar y bloquea asignar más egresos del saldo disponible tras apartar el ahorro (con contador disponible en vivo). |
| **Finance v7.2** | `v7.2.0` | Guía interactiva paso a paso ahora también en *Presupuestos* (vista principal y planificador de 4 pasos) y animación del foco de ayuda completamente rediseñada con aceleración por GPU a 60/120 fps para un movimiento fluido y sin tirones. |
| **Finance v7.1** | `v7.1.0` | Inicio mucho más fluido y rápido (carga modular bajo demanda, consultas escalonadas tras el desvanecimiento del logo y animación acelerada por GPU en Android), eliminación permanente de los datos de demostración y reinicio limpio único de los registros financieros locales conservando tu cuenta, perfil, PIN y preferencias. |
| **Finance v7.0** | `v7.0.0` | Auditoría de seguridad y rendimiento: actualización crítica de Capacitor (`6.2.2+`, 0 vulnerabilidades en `npm audit`), bloqueo de respaldos sin cifrar del sistema, verificación de dominios HTTPS en el actualizador, logos bancarios optimizados (`-673 KB`), menor consumo de renderizados e índice en base de datos. |
| **Finance v6.7** | `v6.7.0` | Notificaciones push instantáneas con Firebase Cloud Messaging (FCM) para recibir tasas (USD, EUR y USDT cada 6 horas), avisos importantes y nuevas actualizaciones incluso con la app cerrada. |
| **Finance v6.6** | `v6.6.0` | Listas desplegables claras y estilizadas con logos de bancos/billeteras, guía interactiva paso a paso en *Inicio* al pulsar `?`, desvanecimiento suave del logo al abrir la app y acceso a *Apoya al creador* también en *Configuración*. |
| **Finance v6.5.1** | `v6.5.1` | Ajuste visual en *Inicio*: logo superior más pequeño y discreto. |
| **Finance v6.5** | `v6.5.0` | Nuevo logo horizontal redondeado centrado en *Inicio*, sección *Apoya al creador* en *Menú* (con meta de publicación en Google Play de \$25 USD, espacios para métodos privados y botón de compartir) y ventana de actualizaciones más limpia. |
| **Finance v6.4** | `v6.4.0` | Pantalla de carga con el logo oficial de Finance centrado al abrir la app, eliminando la pantalla en blanco inicial. |
| **Finance v6.3** | `v6.3.0` | Logo monocromático oficial en todas las notificaciones (sin cuadrado blanco), avisos y novedades en tiempo real en *Inicio* y soporte mejorado para notificaciones de novedades en segundo plano. |
| **Finance v6.2** | `v6.2.0` | Nuevo icono oficial de Finance (Android adaptable y redondo, pantalla de carga, web y encabezado de *Inicio*) y pantalla *Cuenta y Nube* mucho más clara con botón directo *Volver al inicio*, copia de seguridad opcional desplegable y errores traducidos al español. |
| **Finance v6.1** | `v6.1.0` | Botón del ojito para ver/ocultar contraseñas y claves de respaldo cifrado en *Cuenta y Nube* (sin mayúscula automática), mensajes claros en español y verificación de correo en GitHub Pages. |
| **Finance v6.0** | `v6.0.0` | Cuentas opcionales y seguras, **respaldo en la nube cifrado Zero-Knowledge (AES-256-GCM + PBKDF2)**, avisos y actualizaciones remotas y seguridad reforzada con **Row Level Security (RLS) forzado**. |
| **Finance v5.0** | `v5.0.0` | Balances extra en *Mis balances* (`+ Agregar`, dinero por cuenta/billetera y equivalente USD ↔ Bs), criptos cada 10 min sin notificación, instalador `PackageInstaller.Session` para Honor MagicOS (con respaldo en Descargas) y notificaciones de tasas y actualizaciones sin abrir la app (`AlarmManager` + `BootAndUpdateReceiver`). |
| **Finance v4.5** | `v4.5.0` | Selector editable de monedas en *Mi balance* (Bs, USD, EUR, USDT y 10 criptomonedas populares con logos oficiales locales), cotizaciones en vivo con indicador *Subió / Bajó* y notificaciones de tasas mantenidas solo con USD, EUR y USDT. |
| **Finance v4.1** | `v4.1.0` | Notificación nativa automática cuando hay una nueva actualización disponible (sin avisos repetidos para la misma versión). |
| **Finance v4.0** | `v4.0.0` | Instalación mucho más rápida en teléfonos (reemplaza `WorkManager` por `JobScheduler` nativo, elimina permisos/receivers innecesarios), detalle de novedades e historial en *Actualizaciones*, botón directo *Agregar ingreso / egreso* en cada pestaña y cuentas iniciales limpias (sin Banesco predeterminado). |
| **Finance v3.0** | `v3.0.0` | Actualización automática de tasas cada **6 horas** con `WorkManager` en segundo plano (conservando siempre el último dato) y notificación nativa **Finance: tasa actualizada** mostrando Euro, Dólar y USDT. |
| **Finance v2.0** | `v2.0.0` | Actualizador automático integrado en *Menú* (comprueba y descarga/instala nuevas versiones desde GitHub Releases sin salir de la app), *Asistente* en modo Próximamente, semicírculo de cuentas sin solapamiento, botón Atrás corregido, modo claro estricto, selector `Bs` antes de `USD` y tarjeta de **USDT** en *Mis balances*. |
| **Finance v1.0** | `v1.0.0` | Versión 1.0 optimizada con R8 (`2.80 MB`), sin `QUERY_ALL_PACKAGES`, `applicationId` limpio (`com.financeve.app`), Perfil con foto/nombre editable, tasas automáticas y modales estilizados. |
| Finanzas Beta 4 | `v0.5-beta4` | Escáner nativo de apps financieras, gráfica dinámica de 30 días, paleta Grafito y Carbón y avisos de límite de saldo. |
| Finanzas Beta 3 | `v0.4-beta3` | Programación automática con fecha y hora integrada dentro del registro de movimientos. |
| Finanzas Beta 2 | `v0.3-beta2` | 47 logos oficiales de bancos/billeteras, alertas estilizadas, semicírculo corregido, calendario y exportación CSV nativa. |
| Finanzas Beta 1 | `v0.2-beta1` | Versión separada con ajustes de balance, calculadora desplegable, categorías e iconos vectoriales. |
| Finanzas Beta | `v0.1-beta` | Primera compilación de prueba en Android. |

## Contribuidores

- **[@m4rxhytz](https://github.com/m4rxhytz)** — Creador y mantenedor de Finanshin.
- **Antigravity (Google DeepMind)** — Coautor y asistente de desarrollo IA (arquitectura, interfaz, Android/Capacitor, seguridad y publicación).
