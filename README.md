# WhatsApp Scheduled Bot

Bot de WhatsApp que envia mensajes programados y reintenta hasta recibir una respuesta especifica del destinatario. Todo se configura desde WhatsApp, sin tocar codigo ni reiniciar el servidor.

Cualquier contacto guardado en tu agenda puede usar el bot escribiendole por chat privado. Los mensajes de grupos se ignoran automaticamente.

## Requisitos

- Node.js 18+
- npm
- Google Chrome / Chromium (lo descarga automaticamente Puppeteer)
- Un numero de telefono con WhatsApp para el bot

## Instalacion

```bash
# Clonar el proyecto
git clone <url-del-repo>
cd whatsapp-scheduled-bot

# Instalar dependencias
npm install

# Crear archivo de configuracion
cp .env.example .env
```

## Configuracion (.env)

Edita el archivo `.env` con tus datos:

```env
# Prefijo para comandos (default: !)
COMMAND_PREFIX=!

# Maximo de reintentos antes de parar (default: 50)
MAX_RETRIES=50

# Zona horaria para los mensajes programados
TIMEZONE=America/Santiago
```

## Primer arranque

```bash
npm start
```

1. Aparecera un codigo QR en la terminal
2. Abre WhatsApp en tu telefono -> Dispositivos vinculados -> Vincular dispositivo
3. Escanea el QR
4. Cuando veas `BOT TOTALMENTE LISTO Y ESCUCHANDO!` el bot esta operativo

La sesion se guarda en `data/.wwebjs_auth/`. En arranques posteriores no necesitas escanear de nuevo.

## Quien puede usar el bot

- Cualquier persona que tengas guardada en tu agenda de contactos
- Mensajes enviados desde tu propio numero
- Los mensajes de grupos se ignoran completamente

## Como usar el bot

Todos los comandos se envian por chat privado al numero del bot.

### Paso 1: Registrar contactos (apodos)

Antes de agendar mensajes, registra los destinatarios con un apodo:

```
!contacto add cata 56912345678
!contacto add mama 56987654321
```

Ver contactos registrados:
```
!contacto list
```

Eliminar un contacto:
```
!contacto delete mama
```

### Paso 2: Agendar un mensaje

Sintaxis completa:
```
!add <apodo> "<mensaje>" "<respuesta esperada>" DD/MM/YYYY HH:MM [minutos_reintento]
```

El ultimo parametro (minutos de reintento) es opcional. Si no se indica, el bot reintenta cada **10 minutos**.

Ejemplos:

```
!add cata "Tomaste tu remedio?" "si ya lo tome" 30/03/2026 09:00
```
Envia a las 9:00, reintenta cada 10 min hasta que responda "si ya lo tome".

```
!add cata "Recuerda la reunion de las 3" "ok" 15/04/2026 14:30 5
```
Envia a las 14:30, reintenta cada 5 minutos hasta que responda "ok".

```
!add mama "Feliz cumpleanos!" "gracias" 20/05/2026 08:00 30
```
Envia a las 8:00, reintenta cada 30 minutos hasta que responda "gracias".

**La comparacion es flexible:** ignora mayusculas y acentos. Si la respuesta esperada es `"si ya lo tome"`, el destinatario puede responder `"Si, ya lo tome"` y sera aceptado.

### Paso 3: Gestionar programaciones

```
!list                          Ver todas las programaciones
!detail 1                      Ver detalle de la programacion #1
!edit 1 message | Nuevo texto  Cambiar el mensaje
!edit 1 cron | 0 9 * * *       Cambiar horario (formato cron)
!edit 1 retry | 15             Cambiar reintento a 15 minutos
!edit 1 keywords | ok,si,listo Cambiar keywords de confirmacion
!enable 1                      Activar programacion
!disable 1                     Desactivar programacion
!delete 1                      Eliminar programacion
!send 1                        Enviar manualmente ahora (para probar)
```

### Paso 4: Monitorear reintentos

```
!pending                       Ver mensajes sin confirmar
!confirm 3                     Confirmar manualmente el pendiente #3
!cancel 3                      Cancelar reintentos del pendiente #3
```

### Estado y configuracion

```
!status                        Uptime, memoria, contadores
!config                        Ver toda la configuracion
!config timezone America/Lima  Cambiar zona horaria
!config max_retries 100        Cambiar max reintentos
!ping                          Verificar que el bot responde
!help                          Ver todos los comandos
```

## Flujo de confirmacion

```
1. El cron dispara el mensaje programado
2. El bot envia el mensaje al contacto
3. Se crea un registro "pendiente de confirmacion"
4. Cada 30 segundos, el bot revisa pendientes:
   - Si paso el intervalo de reintento sin respuesta -> reenvia
   - Si se alcanzo el max de reintentos -> notifica al admin y para
5. Cuando el destinatario responde:
   - Si su respuesta coincide con expected_reply -> marca como confirmado
   - Si no tiene expected_reply -> usa keywords genericas (ok, si, listo, etc.)
```

## Deploy en servidor (produccion)

### VPS minimo

- 1 vCPU, 1GB RAM, 10GB disco (~$4-6/mes en Hetzner, DigitalOcean, etc.)

### Instalar dependencias del sistema (Ubuntu/Debian)

```bash
apt-get update && apt-get install -y \
  gconf-service libgbm-dev libasound2 libatk1.0-0 libcairo2 \
  libcups2 libdbus-1-3 libexpat1 libfontconfig1 libgcc1 \
  libgconf-2-4 libgdk-pixbuf2.0-0 libglib2.0-0 libgtk-3-0 \
  libnspr4 libpango-1.0-0 libpangocairo-1.0-0 libstdc++6 \
  libx11-6 libx11-xcb1 libxcb1 libxcomposite1 libxcursor1 \
  libxdamage1 libxext6 libxfixes3 libxi6 libxrandr2 libxrender1 \
  libxss1 libxtst6 ca-certificates fonts-liberation \
  libappindicator1 libnss3 lsb-release xdg-utils wget \
  build-essential python3
```

### Configurar swap (recomendado)

```bash
fallocate -l 1G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

### Ejecutar con pm2

```bash
npm install -g pm2

pm2 start src/index.js --name whatsapp-bot --max-memory-restart 500M
pm2 save
pm2 startup
```

El bot se reiniciara automaticamente si se cae o si el servidor se reinicia.

### Monitoreo

```bash
pm2 logs whatsapp-bot     # Ver logs en tiempo real
pm2 monit                 # Monitor de CPU/memoria
```

## Estructura del proyecto

```
whatsapp-bot/
├── src/
│   ├── index.js           # Punto de entrada, eventos del cliente
│   ├── client.js          # Configuracion de WhatsApp Web + Puppeteer
│   ├── db.js              # SQLite: conexion, tablas, config
│   ├── scheduler.js       # Motor de cron jobs
│   ├── retryManager.js    # Loop de reintentos + verificacion de respuestas
│   ├── commandHandler.js  # Parser, filtro de acceso y dispatch de comandos
│   └── commands/
│       ├── help.js        # !help
│       ├── ping.js        # !ping
│       ├── schedule.js    # !add, !edit, !enable, !disable, !send
│       ├── list.js        # !list, !detail, !contacts, !groups, !resolve
│       ├── delete.js      # !delete
│       ├── config.js      # !config
│       ├── contact.js     # !contacto add/list/delete
│       └── status.js      # !status, !pending, !confirm, !cancel
├── data/                  # Base de datos y sesion (gitignored)
├── package.json
├── .env.example
└── .gitignore
```

## Solucion de problemas

| Error | Solucion |
|-------|----------|
| `Navigating frame was detached` | Borrar `data/.wwebjs_auth/` y `data/.wwebjs_cache/`, reinstalar whatsapp-web.js desde GitHub |
| `ProtocolError: Runtime.callFunctionOn timed out` | Aumentar `protocolTimeout` en `src/client.js` |
| El evento `ready` nunca se dispara | Version de whatsapp-web.js incompatible con el DOM actual. Instalar desde GitHub main |
| El bot no responde a comandos | Verificar que usa `message_create` (no `message`) en `src/index.js` |
| QR no aparece visual | Ejecutar `npm install qrcode-terminal` |
| El bot ignora mis mensajes | Verificar que el remitente esta guardado en la agenda del telefono del bot |

## Notas importantes

- El bot usa el evento `message_create` para responder a mensajes enviados desde el propio numero
- Solo responde en chats privados de contactos guardados, los grupos se ignoran
- No se necesitan puertos abiertos: WhatsApp Web usa WebSocket saliente
- La base de datos SQLite se crea automaticamente en `data/bot.db`
- Si cambias la estructura de tablas en `db.js`, debes borrar `data/bot.db` para que se recree
- El intervalo de reintento es configurable por mensaje (default 10 min)
