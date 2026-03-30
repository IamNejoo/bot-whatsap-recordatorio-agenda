const { getDb } = require('../db');
const { removeJob } = require('../scheduler');

module.exports = function (register) {
    register('delete', async (client, message, args) => {
        const id = parseInt(args);
        if (isNaN(id)) {
            await message.reply('Formato: !delete <id>');
            return;
        }

        const db = getDb();
        const schedule = db.prepare('SELECT * FROM schedules WHERE id = ?').get(id);
        if (!schedule) {
            await message.reply(`Programacion #${id} no encontrada.`);
            return;
        }

        // Eliminar pendientes y programacion
        db.prepare('DELETE FROM pending_confirmations WHERE schedule_id = ?').run(id);
        db.prepare('DELETE FROM schedules WHERE id = ?').run(id);
        removeJob(id);

        await message.reply(
            `Programacion #${id} eliminada: *${schedule.chat_name}* - "${schedule.message.slice(0, 30)}..."`
        );
    });
};
