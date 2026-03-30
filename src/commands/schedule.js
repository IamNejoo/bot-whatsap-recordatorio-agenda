const { getDb, getConfig } = require('../db');
const cron = require('node-cron');
const { addJob, removeJob, reloadJob } = require('../scheduler');

module.exports = function (register) {
    // !add <apodo> "mensaje" DD/MM/YYYY HH:MM
    register('add', async (client, message, args) => {
        // Parsear: apodo "mensaje" "respuesta_esperada" DD/MM/YYYY HH:MM [minutos_reintento]
        const match = args.match(/^(\S+)\s+"(.+)"\s+"(.+)"\s+(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?:\s+(\d+))?$/);
        if (!match) {
            await message.reply(
                'Formato: !add <apodo> "Mensaje" "Respuesta esperada" DD/MM/YYYY HH:MM [minutos]\n' +
                'Ejemplo: !add cata "Buenos dias mi amor" "buenos dias" 30/03/2026 09:00\n' +
                'Ejemplo con reintento: !add cata "Tomaste tu remedio?" "si" 30/03/2026 09:00 15'
            );
            return;
        }

        const apodo = match[1];
        const msg = match[2];
        const expectedReply = match[3];
        const day = match[4];
        const month = match[5];
        const year = match[6];
        const hour = match[7];
        const minute = match[8];
        const retryMinutes = match[9] ? parseInt(match[9]) : 10;

        // Resolver apodo desde la base de datos
        const db = getDb();
        const contact = db.prepare('SELECT phone FROM contacts WHERE nickname = ?').get(apodo.toLowerCase());
        if (!contact) {
            await message.reply(
                `Contacto no encontrado. Usa !contacto add ${apodo} <numero> para registrarlo primero.`
            );
            return;
        }
        const contactNumber = contact.phone;

        // Validar fecha
        const targetDate = new Date(`${year}-${month}-${day}T${hour}:${minute}:00`);
        if (isNaN(targetDate.getTime())) {
            await message.reply('Fecha u hora invalida. Usa formato DD/MM/YYYY HH:MM');
            return;
        }

        // Convertir a cron: minuto hora dia mes *
        const cronExpr = `${parseInt(minute)} ${parseInt(hour)} ${parseInt(day)} ${parseInt(month)} *`;

        if (!cron.validate(cronExpr)) {
            await message.reply('Error generando la programacion. Verifica la fecha y hora.');
            return;
        }

        const chatId = contactNumber.includes('@') ? contactNumber : `${contactNumber}@c.us`;
        const chatName = apodo;
        const retryInterval = retryMinutes * 60000;

        const result = db.prepare(`
            INSERT INTO schedules (chat_id, chat_name, message, cron_expr, retry_interval_ms, expected_reply)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(chatId, chatName, msg, cronExpr, retryInterval, expectedReply);

        const schedule = db.prepare('SELECT * FROM schedules WHERE id = ?').get(result.lastInsertRowid);
        addJob(client, schedule);

        await message.reply(
            `Mensaje programado para ${day}/${month}/${year} a las ${hour}:${minute}.\n` +
            `Para: ${chatName}\n` +
            `Mensaje: ${msg}\n` +
            `Reintentara cada ${retryMinutes} minutos hasta recibir la respuesta: "${expectedReply}"`
        );
    });

    // !edit <id> <campo> | <valor>
    register('edit', async (client, message, args) => {
        const idMatch = args.match(/^(\d+)\s+/);
        if (!idMatch) {
            await message.reply('Formato: !edit <id> <campo> | <valor>\nCampos: message, cron, retry, keywords');
            return;
        }

        const id = parseInt(idMatch[1]);
        const rest = args.slice(idMatch[0].length);
        const pipeIdx = rest.indexOf('|');
        if (pipeIdx === -1) {
            await message.reply('Formato: !edit <id> <campo> | <valor>');
            return;
        }

        const field = rest.slice(0, pipeIdx).trim().toLowerCase();
        const value = rest.slice(pipeIdx + 1).trim();

        const db = getDb();
        const schedule = db.prepare('SELECT * FROM schedules WHERE id = ?').get(id);
        if (!schedule) {
            await message.reply(`Programacion #${id} no encontrada.`);
            return;
        }

        switch (field) {
            case 'message':
            case 'mensaje':
                db.prepare('UPDATE schedules SET message = ?, updated_at = datetime("now") WHERE id = ?')
                    .run(value, id);
                break;
            case 'cron':
            case 'horario':
                if (!cron.validate(value)) {
                    await message.reply(`Expresion cron invalida: *${value}*`);
                    return;
                }
                db.prepare('UPDATE schedules SET cron_expr = ?, updated_at = datetime("now") WHERE id = ?')
                    .run(value, id);
                reloadJob(client, id);
                break;
            case 'retry':
            case 'reintento':
                const ms = parseInt(value) * 60000;
                if (isNaN(ms) || ms < 60000) {
                    await message.reply('El intervalo debe ser al menos 1 minuto.');
                    return;
                }
                db.prepare('UPDATE schedules SET retry_interval_ms = ?, updated_at = datetime("now") WHERE id = ?')
                    .run(ms, id);
                break;
            case 'keywords':
            case 'palabras':
                db.prepare('UPDATE schedules SET confirmation_keywords = ?, updated_at = datetime("now") WHERE id = ?')
                    .run(value, id);
                break;
            default:
                await message.reply('Campos validos: message, cron, retry, keywords');
                return;
        }

        await message.reply(`Programacion #${id} actualizada: *${field}* = ${value}`);
    });

    // !enable <id>
    register('enable', async (client, message, args) => {
        const id = parseInt(args);
        if (isNaN(id)) {
            await message.reply('Formato: !enable <id>');
            return;
        }

        const db = getDb();
        const result = db.prepare(
            'UPDATE schedules SET enabled = 1, updated_at = datetime("now") WHERE id = ?'
        ).run(id);

        if (result.changes === 0) {
            await message.reply(`Programacion #${id} no encontrada.`);
            return;
        }

        reloadJob(client, id);
        await message.reply(`Programacion #${id} activada.`);
    });

    // !disable <id>
    register('disable', async (client, message, args) => {
        const id = parseInt(args);
        if (isNaN(id)) {
            await message.reply('Formato: !disable <id>');
            return;
        }

        const db = getDb();
        const result = db.prepare(
            'UPDATE schedules SET enabled = 0, updated_at = datetime("now") WHERE id = ?'
        ).run(id);

        if (result.changes === 0) {
            await message.reply(`Programacion #${id} no encontrada.`);
            return;
        }

        removeJob(id);
        await message.reply(`Programacion #${id} desactivada.`);
    });

    // !send <id> - Enviar manualmente
    register('send', async (client, message, args) => {
        const id = parseInt(args);
        if (isNaN(id)) {
            await message.reply('Formato: !send <id>');
            return;
        }

        const db = getDb();
        const schedule = db.prepare('SELECT * FROM schedules WHERE id = ?').get(id);
        if (!schedule) {
            await message.reply(`Programacion #${id} no encontrada.`);
            return;
        }

        try {
            await client.sendMessage(schedule.chat_id, schedule.message);

            // Crear pendiente de confirmacion
            db.prepare(`
                INSERT INTO pending_confirmations (schedule_id, chat_id, message)
                VALUES (?, ?, ?)
            `).run(schedule.id, schedule.chat_id, schedule.message);

            await message.reply(
                `Mensaje enviado manualmente a *${schedule.chat_name || schedule.chat_id}*\n` +
                'Esperando confirmacion...'
            );
        } catch (err) {
            await message.reply(`Error al enviar: ${err.message}`);
        }
    });
};
