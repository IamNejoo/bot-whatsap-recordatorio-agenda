const { getDb } = require('../db');
const { getPendings, confirmManually, cancelPending } = require('../retryManager');

module.exports = function (register) {
    // !status
    register('status', async (client, message) => {
        const db = getDb();
        const totalSchedules = db.prepare('SELECT COUNT(*) as c FROM schedules').get().c;
        const activeSchedules = db.prepare('SELECT COUNT(*) as c FROM schedules WHERE enabled = 1').get().c;
        const pendingCount = db.prepare('SELECT COUNT(*) as c FROM pending_confirmations WHERE confirmed = 0').get().c;
        const confirmedToday = db.prepare(
            "SELECT COUNT(*) as c FROM pending_confirmations WHERE confirmed = 1 AND confirmed_at >= date('now')"
        ).get().c;

        const { getStartTime } = require('../index');
        const uptimeMs = Date.now() - getStartTime();
        const hours = Math.floor(uptimeMs / 3600000);
        const mins = Math.floor((uptimeMs % 3600000) / 60000);

        const memUsage = process.memoryUsage();
        const memMB = (memUsage.rss / 1024 / 1024).toFixed(1);

        const text = `*Estado del Bot*

Uptime: ${hours}h ${mins}m
Memoria: ${memMB} MB
Programaciones: ${activeSchedules} activas / ${totalSchedules} total
Pendientes: ${pendingCount}
Confirmados hoy: ${confirmedToday}`;

        await message.reply(text);
    });

    // !pending
    register('pending', async (client, message) => {
        const pendings = getPendings();

        if (pendings.length === 0) {
            await message.reply('No hay mensajes pendientes de confirmacion.');
            return;
        }

        let text = '*Mensajes pendientes:*\n\n';
        for (const p of pendings) {
            const mins = Math.round(p.retry_interval_ms / 60000);
            text += `*#${p.id}* -> ${p.chat_name || p.chat_id}\n`;
            text += `  Msg: ${p.message.slice(0, 40)}${p.message.length > 40 ? '...' : ''}\n`;
            text += `  Reintentos: ${p.retry_count} (cada ${mins} min)\n`;
            text += `  Enviado: ${p.first_sent_at}\n\n`;
        }

        await message.reply(text.trim());
    });

    // !confirm <id>
    register('confirm', async (client, message, args) => {
        const id = parseInt(args);
        if (isNaN(id)) {
            await message.reply('Formato: !confirm <id>');
            return;
        }

        const result = confirmManually(id);
        if (result.changes === 0) {
            await message.reply(`Pendiente #${id} no encontrado o ya confirmado.`);
            return;
        }

        await message.reply(`Pendiente #${id} confirmado manualmente.`);
    });

    // !cancel <id>
    register('cancel', async (client, message, args) => {
        const id = parseInt(args);
        if (isNaN(id)) {
            await message.reply('Formato: !cancel <id>');
            return;
        }

        const result = cancelPending(id);
        if (result.changes === 0) {
            await message.reply(`Pendiente #${id} no encontrado o ya procesado.`);
            return;
        }

        await message.reply(`Reintento #${id} cancelado.`);
    });
};
