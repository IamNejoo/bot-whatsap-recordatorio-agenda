const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

function createClient() {
    const client = new Client({
        authStrategy: new LocalAuth({
            dataPath: './data/.wwebjs_auth'
        }),
        authTimeoutMs: 60000,
        puppeteer: {
            headless: 'new',
            timeout: 60000,
            protocolTimeout: 300000,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--disable-gpu'
            ],
            defaultViewport: null,
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        }
    });

    client.on('qr', (qr) => {
        console.log('Escanea el codigo QR con tu telefono:');
        qrcode.generate(qr, { small: true });
    });

    client.on('authenticated', () => {
        console.log('Autenticacion exitosa');
    });

    client.on('auth_failure', (msg) => {
        console.error('Error de autenticacion:', msg);
    });

    return client;
}

module.exports = { createClient };
