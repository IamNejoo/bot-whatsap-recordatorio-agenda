require('dotenv').config();

const { createClient } = require('./client');
const { getDb, getConfig } = require('./db');
const { handleCommand } = require('./commandHandler');
const { loadAll: loadSchedules } = require('./scheduler');
const { startRetryLoop, checkForConfirmation } = require('./retryManager');

const startTime = Date.now();
let client;

async function main() {
    // Inicializar base de datos
    console.log('Inicializando base de datos...');
    getDb();

    // Crear cliente WhatsApp
    console.log('Iniciando cliente WhatsApp...');
    client = createClient();

    client.on('ready', () => {
        console.log('¡BOT TOTALMENTE LISTO Y ESCUCHANDO!');

        // Cargar programaciones existentes
        loadSchedules(client);

        // Iniciar loop de reintentos
        startRetryLoop(client);
    });

    client.on('message_create', async (message) => {
        try {
            // Verificar si es un comando
            const prefix = getConfig('command_prefix') || '!';
            if (message.body.startsWith(prefix)) {
                await handleCommand(client, message, prefix);
            } else {
                // Verificar si es una confirmacion
                await checkForConfirmation(message);
            }
        } catch (err) {
            console.error('Error procesando mensaje:', err);
        }
    });

    client.on('disconnected', (reason) => {
        console.log('Desconectado:', reason);
        console.log('Reconectando en 10 segundos...');
        setTimeout(() => {
            client.initialize().catch((err) => {
                console.error('Error al reconectar:', err);
            });
        }, 10000);
    });

    // Shutdown graceful
    const shutdown = async () => {
        console.log('\nCerrando bot...');
        try {
            await client.destroy();
        } catch (e) {
            // Ignorar errores al cerrar
        }
        process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    // Iniciar cliente
    await client.initialize();
}

// Exportar startTime para el comando status
module.exports = { getStartTime: () => startTime };

main().catch((err) => {
    console.error('Error fatal:', err);
    process.exit(1);
});
