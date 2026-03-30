const { getDb } = require('../db');

module.exports = function (register) {
    // !contacto add <apodo> <numero>
    register('contacto', async (client, message, args) => {
        const parts = args.trim().split(/\s+/);
        const action = (parts[0] || '').toLowerCase();

        if (action === 'add') {
            if (parts.length < 3) {
                await message.reply('Formato: !contacto add <apodo> <numero>\nEjemplo: !contacto add cata 56912345678');
                return;
            }

            const nickname = parts[1].toLowerCase();
            const phone = parts[2];

            const db = getDb();
            db.prepare(
                'INSERT INTO contacts (nickname, phone) VALUES (?, ?) ON CONFLICT(nickname) DO UPDATE SET phone = ?'
            ).run(nickname, phone, phone);

            await message.reply(`Contacto *${nickname}* guardado con numero ${phone}`);

        } else if (action === 'list') {
            const db = getDb();
            const contacts = db.prepare('SELECT nickname, phone FROM contacts ORDER BY nickname').all();

            if (contacts.length === 0) {
                await message.reply('No hay contactos registrados. Usa !contacto add <apodo> <numero>');
                return;
            }

            let text = '*Contactos:*\n\n';
            for (const c of contacts) {
                text += `*${c.nickname}* - ${c.phone}\n`;
            }
            await message.reply(text.trim());

        } else if (action === 'delete') {
            if (parts.length < 2) {
                await message.reply('Formato: !contacto delete <apodo>');
                return;
            }

            const nickname = parts[1].toLowerCase();
            const db = getDb();
            const result = db.prepare('DELETE FROM contacts WHERE nickname = ?').run(nickname);

            if (result.changes === 0) {
                await message.reply(`Contacto *${nickname}* no encontrado.`);
                return;
            }

            await message.reply(`Contacto *${nickname}* eliminado.`);

        } else {
            await message.reply(
                '*Uso de contactos:*\n\n' +
                '!contacto add <apodo> <numero>\n' +
                '!contacto list\n' +
                '!contacto delete <apodo>'
            );
        }
    });
};
