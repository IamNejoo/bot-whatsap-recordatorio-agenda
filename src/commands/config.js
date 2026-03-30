const { getConfig, setConfig, getAllConfig } = require('../db');

const ALLOWED_KEYS = [
    'admin_numbers',
    'command_prefix',
    'default_retry_interval_ms',
    'max_retries',
    'timezone'
];

module.exports = function (register) {
    register('config', async (client, message, args) => {
        if (!args.trim()) {
            // Mostrar toda la configuracion
            const configs = getAllConfig();
            let text = '*Configuracion:*\n\n';
            for (const { key, value } of configs) {
                text += `*${key}*: ${value || '(vacio)'}\n`;
            }
            text += `\nClaves editables: ${ALLOWED_KEYS.join(', ')}`;
            await message.reply(text.trim());
            return;
        }

        const parts = args.split(/\s+/);
        const key = parts[0].toLowerCase();
        const value = parts.slice(1).join(' ');

        if (!value) {
            // Mostrar valor de una clave
            const current = getConfig(key);
            await message.reply(`*${key}*: ${current || '(vacio)'}`);
            return;
        }

        if (!ALLOWED_KEYS.includes(key)) {
            await message.reply(
                `Clave no permitida: *${key}*\nClaves editables: ${ALLOWED_KEYS.join(', ')}`
            );
            return;
        }

        setConfig(key, value);
        await message.reply(`Configuracion actualizada: *${key}* = ${value}`);
    });
};
