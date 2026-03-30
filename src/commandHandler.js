const { getConfig } = require('./db');

// Registro de comandos
const commands = {};

function registerCommand(name, handler) {
    commands[name.toLowerCase()] = handler;
}

function isAdmin(message) {
    const adminNumbers = getConfig('admin_numbers') || '';
    if (!adminNumbers.trim()) {
        // Si no hay admins configurados, aceptar cualquier mensaje
        return true;
    }
    const admins = adminNumbers.split(',').map(n => n.trim());
    const sender = message.from;
    return admins.some(admin => sender.includes(admin) || admin.includes(sender));
}

async function handleCommand(client, message, prefix) {
    // Ignorar mensajes de grupos
    if (message.from.endsWith('@g.us')) {
        return;
    }

    // Solo aceptar contactos guardados o mensajes propios
    if (!message.fromMe) {
        const contact = await message.getContact();
        if (!contact.isMyContact) {
            return;
        }
    }

    const body = message.body.slice(prefix.length).trim();
    const spaceIdx = body.indexOf(' ');
    const commandName = (spaceIdx === -1 ? body : body.slice(0, spaceIdx)).toLowerCase();
    const args = spaceIdx === -1 ? '' : body.slice(spaceIdx + 1).trim();

    const handler = commands[commandName];
    if (!handler) {
        await message.reply(
            `Comando desconocido: *${commandName}*\nUsa *${prefix}help* para ver los comandos disponibles.`
        );
        return;
    }

    try {
        await handler(client, message, args);
    } catch (err) {
        console.error(`Error en comando ${commandName}:`, err);
        await message.reply(`Error ejecutando comando: ${err.message}`);
    }
}

// Cargar todos los comandos
function loadCommands() {
    const help = require('./commands/help');
    const schedule = require('./commands/schedule');
    const list = require('./commands/list');
    const del = require('./commands/delete');
    const config = require('./commands/config');
    const status = require('./commands/status');
    const ping = require('./commands/ping');
    const contact = require('./commands/contact');

    help(registerCommand);
    schedule(registerCommand);
    list(registerCommand);
    del(registerCommand);
    config(registerCommand);
    status(registerCommand);
    ping(registerCommand);
    contact(registerCommand);
}

loadCommands();

module.exports = { handleCommand };
