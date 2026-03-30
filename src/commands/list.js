const { getDb } = require('../db');

module.exports = function (register) {
    // !list - Listar programaciones
    register('list', async (client, message) => {
        const db = getDb();
        const schedules = db.prepare('SELECT * FROM schedules ORDER BY id').all();

        if (schedules.length === 0) {
            await message.reply('No hay programaciones. Usa !add para crear una.');
            return;
        }

        let text = '*Programaciones:*\n\n';
        for (const s of schedules) {
            const status = s.enabled ? 'ON' : 'OFF';
            text += `*#${s.id}* [${status}] ${s.cron_expr}\n`;
            text += `  Chat: ${s.chat_name || s.chat_id}\n`;
            text += `  Msg: ${s.message.slice(0, 50)}${s.message.length > 50 ? '...' : ''}\n\n`;
        }

        await message.reply(text.trim());
    });

    // !detail <id>
    register('detail', async (client, message, args) => {
        const id = parseInt(args);
        if (isNaN(id)) {
            await message.reply('Formato: !detail <id>');
            return;
        }

        const db = getDb();
        const s = db.prepare('SELECT * FROM schedules WHERE id = ?').get(id);
        if (!s) {
            await message.reply(`Programacion #${id} no encontrada.`);
            return;
        }

        const pendingCount = db.prepare(
            'SELECT COUNT(*) as count FROM pending_confirmations WHERE schedule_id = ? AND confirmed = 0'
        ).get(id).count;

        const text = `*Programacion #${s.id}*
Estado: ${s.enabled ? 'Activa' : 'Desactivada'}
Chat: ${s.chat_name || 'N/A'} (${s.chat_id})
Cron: ${s.cron_expr}
Mensaje: ${s.message}
Reintento: cada ${s.retry_interval_ms / 60000} min
Keywords: ${s.confirmation_keywords}
Pendientes: ${pendingCount}
Creada: ${s.created_at}
Actualizada: ${s.updated_at}`;

        await message.reply(text);
    });

    // !contacts - Listar contactos
    register('contacts', async (client, message) => {
        const contacts = await client.getContacts();
        const filtered = contacts
            .filter(c => c.isMyContact && c.name)
            .slice(0, 25);

        if (filtered.length === 0) {
            await message.reply('No se encontraron contactos.');
            return;
        }

        let text = '*Contactos (primeros 25):*\n\n';
        for (const c of filtered) {
            text += `${c.name} - ${c.id._serialized}\n`;
        }

        await message.reply(text.trim());
    });

    // !groups - Listar grupos
    register('groups', async (client, message) => {
        const chats = await client.getChats();
        const groups = chats.filter(c => c.isGroup).slice(0, 25);

        if (groups.length === 0) {
            await message.reply('No se encontraron grupos.');
            return;
        }

        let text = '*Grupos (primeros 25):*\n\n';
        for (const g of groups) {
            text += `${g.name} - ${g.id._serialized}\n`;
        }

        await message.reply(text.trim());
    });

    // !resolve <nombre> - Buscar chat por nombre
    register('resolve', async (client, message, args) => {
        if (!args.trim()) {
            await message.reply('Formato: !resolve <nombre>');
            return;
        }

        const search = args.toLowerCase();
        const chats = await client.getChats();
        const matches = chats
            .filter(c => c.name && c.name.toLowerCase().includes(search))
            .slice(0, 10);

        if (matches.length === 0) {
            await message.reply(`No se encontro chat con: *${args}*`);
            return;
        }

        let text = `*Resultados para "${args}":*\n\n`;
        for (const c of matches) {
            const type = c.isGroup ? 'Grupo' : 'Chat';
            text += `[${type}] ${c.name} - ${c.id._serialized}\n`;
        }

        await message.reply(text.trim());
    });
};
