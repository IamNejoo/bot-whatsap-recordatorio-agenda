module.exports = function (register) {
    register('ping', async (client, message) => {
        await message.reply('¡Pong! Bot en línea.');
    });
};
