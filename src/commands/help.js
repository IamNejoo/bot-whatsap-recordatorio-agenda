const { getConfig } = require('../db');

module.exports = function (register) {
    register('help', async (client, message) => {
        const p = getConfig('command_prefix') || '!';

        const helpText = `*Bot de Mensajes Programados*

*Programaciones:*
${p}add <cron> | <contacto> | <mensaje> - Crear programacion
${p}list - Listar programaciones
${p}detail <id> - Ver detalle
${p}edit <id> <campo> | <valor> - Editar (campos: message, cron, retry, keywords)
${p}enable <id> - Activar
${p}disable <id> - Desactivar
${p}delete <id> - Eliminar
${p}send <id> - Enviar ahora manualmente

*Contactos:*
${p}contacts - Listar contactos
${p}groups - Listar grupos
${p}resolve <nombre> - Buscar chat por nombre

*Reintentos:*
${p}pending - Ver mensajes sin confirmar
${p}confirm <id> - Confirmar manualmente
${p}cancel <id> - Cancelar reintento

*Configuracion:*
${p}config - Ver configuracion
${p}config <clave> <valor> - Cambiar configuracion
${p}status - Estado del bot
${p}help - Este mensaje`;

        await message.reply(helpText);
    });
};
