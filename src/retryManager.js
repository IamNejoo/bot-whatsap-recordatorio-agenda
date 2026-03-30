const { getDb, getConfig } = require('./db');

// Normalizar texto: minusculas y sin acentos
function normalize(text) {
    return text
        .toLowerCase()
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

let retryInterval = null;

function startRetryLoop(client) {
    // Revisar pendientes cada 30 segundos
    retryInterval = setInterval(() => {
        processRetries(client);
    }, 30000);

    console.log('[RetryManager] Loop de reintentos iniciado (cada 30s)');
}

function stopRetryLoop() {
    if (retryInterval) {
        clearInterval(retryInterval);
        retryInterval = null;
    }
}

async function processRetries(client) {
    const db = getDb();
    const maxRetries = parseInt(getConfig('max_retries')) || 50;

    // Obtener pendientes no confirmados con sus intervalos de reintento
    const pendings = db.prepare(`
        SELECT pc.*, s.retry_interval_ms, s.chat_name
        FROM pending_confirmations pc
        JOIN schedules s ON pc.schedule_id = s.id
        WHERE pc.confirmed = 0
    `).all();

    for (const pending of pendings) {
        const lastSent = new Date(pending.last_sent_at + 'Z').getTime();
        const now = Date.now();
        const elapsed = now - lastSent;

        if (elapsed < pending.retry_interval_ms) {
            continue; // Aun no toca reenviar
        }

        if (pending.retry_count >= maxRetries) {
            // Marcar como fallido
            db.prepare(
                'UPDATE pending_confirmations SET confirmed = -1 WHERE id = ?'
            ).run(pending.id);

            console.log(`[RetryManager] Pendiente #${pending.id} excedio max reintentos (${maxRetries})`);

            // Notificar al admin
            const adminNumbers = getConfig('admin_numbers');
            if (adminNumbers) {
                const firstAdmin = adminNumbers.split(',')[0].trim();
                if (firstAdmin) {
                    try {
                        await client.sendMessage(firstAdmin,
                            `*Alerta:* Mensaje a *${pending.chat_name || pending.chat_id}* no fue confirmado despues de ${maxRetries} reintentos.\n` +
                            `Mensaje: "${pending.message.slice(0, 50)}..."\n` +
                            `Usa !confirm ${pending.id} para confirmar manualmente.`
                        );
                    } catch (e) {
                        console.error('[RetryManager] No se pudo notificar al admin:', e.message);
                    }
                }
            }
            continue;
        }

        // Reenviar mensaje
        try {
            await client.sendMessage(pending.chat_id, pending.message);

            db.prepare(`
                UPDATE pending_confirmations
                SET last_sent_at = datetime('now'), retry_count = retry_count + 1
                WHERE id = ?
            `).run(pending.id);

            console.log(
                `[RetryManager] Reenvio #${pending.retry_count + 1} de pendiente #${pending.id} a ${pending.chat_name || pending.chat_id}`
            );
        } catch (err) {
            console.error(`[RetryManager] Error reenviando #${pending.id}:`, err.message);
        }
    }
}

async function checkForConfirmation(message) {
    const db = getDb();
    const chatId = message.from;

    // Buscar pendientes para este chat
    const pendings = db.prepare(`
        SELECT pc.*, s.confirmation_keywords, s.expected_reply
        FROM pending_confirmations pc
        JOIN schedules s ON pc.schedule_id = s.id
        WHERE pc.chat_id = ? AND pc.confirmed = 0
        ORDER BY pc.first_sent_at ASC
    `).all(chatId);

    if (pendings.length === 0) return;

    const msgNormalized = normalize(message.body);

    for (const pending of pendings) {
        let isConfirmed = false;

        if (pending.expected_reply) {
            // Comparar con la respuesta esperada personalizada
            isConfirmed = msgNormalized === normalize(pending.expected_reply);
        } else {
            // Fallback a keywords genericas
            const keywords = pending.confirmation_keywords
                .split(',')
                .map(k => normalize(k));
            isConfirmed = keywords.some(kw => msgNormalized.includes(kw));
        }

        if (isConfirmed) {
            const confirmedBy = message.author || message.from;

            db.prepare(`
                UPDATE pending_confirmations
                SET confirmed = 1, confirmed_at = datetime('now'), confirmed_by = ?
                WHERE id = ?
            `).run(confirmedBy, pending.id);

            console.log(`[RetryManager] Pendiente #${pending.id} confirmado por ${confirmedBy}`);

            try {
                await message.reply('Confirmado!');
            } catch (e) {
                // No es critico si falla el reply
            }

            break; // Confirmar solo el mas antiguo (FIFO)
        }
    }
}

// Comandos de gestion de pendientes (se registran desde commandHandler via status.js)
function getPendings() {
    const db = getDb();
    return db.prepare(`
        SELECT pc.*, s.chat_name, s.retry_interval_ms
        FROM pending_confirmations pc
        JOIN schedules s ON pc.schedule_id = s.id
        WHERE pc.confirmed = 0
        ORDER BY pc.first_sent_at ASC
    `).all();
}

function confirmManually(id) {
    const db = getDb();
    return db.prepare(`
        UPDATE pending_confirmations
        SET confirmed = 1, confirmed_at = datetime('now'), confirmed_by = 'admin_manual'
        WHERE id = ? AND confirmed = 0
    `).run(id);
}

function cancelPending(id) {
    const db = getDb();
    return db.prepare(`
        UPDATE pending_confirmations
        SET confirmed = -2
        WHERE id = ? AND confirmed = 0
    `).run(id);
}

module.exports = {
    startRetryLoop,
    stopRetryLoop,
    checkForConfirmation,
    getPendings,
    confirmManually,
    cancelPending
};
