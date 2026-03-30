const cron = require('node-cron');
const { getDb, getConfig } = require('./db');

// Mapa de jobs activos: scheduleId -> cronTask
const jobs = new Map();

function loadAll(client) {
    const db = getDb();
    const schedules = db.prepare('SELECT * FROM schedules WHERE enabled = 1').all();

    console.log(`Cargando ${schedules.length} programaciones...`);

    for (const schedule of schedules) {
        addJob(client, schedule);
    }
}

function addJob(client, schedule) {
    // Remover job existente si hay
    removeJob(schedule.id);

    if (!schedule.enabled) return;

    const timezone = process.env.TIMEZONE || getConfig('timezone') || 'America/Santiago';

    const task = cron.schedule(schedule.cron_expr, async () => {
        console.log(`[Scheduler] Disparando programacion #${schedule.id} -> ${schedule.chat_name}`);

        try {
            await client.sendMessage(schedule.chat_id, schedule.message);

            // Registrar pendiente de confirmacion
            const db = getDb();
            db.prepare(`
                INSERT INTO pending_confirmations (schedule_id, chat_id, message)
                VALUES (?, ?, ?)
            `).run(schedule.id, schedule.chat_id, schedule.message);

            console.log(`[Scheduler] Mensaje enviado, esperando confirmacion.`);
        } catch (err) {
            console.error(`[Scheduler] Error enviando #${schedule.id}:`, err.message);

            // Notificar al admin si hay error
            const adminNumbers = getConfig('admin_numbers');
            if (adminNumbers) {
                const firstAdmin = adminNumbers.split(',')[0].trim();
                if (firstAdmin) {
                    try {
                        await client.sendMessage(firstAdmin,
                            `Error enviando programacion #${schedule.id} a ${schedule.chat_name}: ${err.message}`
                        );
                    } catch (e) {
                        console.error('[Scheduler] No se pudo notificar al admin:', e.message);
                    }
                }
            }
        }
    }, {
        timezone,
        scheduled: true
    });

    jobs.set(schedule.id, task);
    console.log(`[Scheduler] Job #${schedule.id} registrado: ${schedule.cron_expr} (${timezone})`);
}

function removeJob(scheduleId) {
    const task = jobs.get(scheduleId);
    if (task) {
        task.stop();
        jobs.delete(scheduleId);
    }
}

function reloadJob(client, scheduleId) {
    const db = getDb();
    const schedule = db.prepare('SELECT * FROM schedules WHERE id = ?').get(scheduleId);
    if (schedule) {
        addJob(client, schedule);
    } else {
        removeJob(scheduleId);
    }
}

module.exports = { loadAll, addJob, removeJob, reloadJob };
