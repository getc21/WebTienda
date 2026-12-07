import 'dotenv/config';
import { createApp } from './app.js';
import { loadServerConfig } from './config.js';

const config = loadServerConfig();
const app = createApp({ config });

app.listen(config.port, () => {
  console.log(`Servidor proxy Make escuchando en http://localhost:${config.port}`);
  if (!config.makeWebhookUrl) {
    console.warn(
      'AVISO: MAKE_WEBHOOK_URL no está configurada en .env. Las llamadas a Make devolverán estado pendiente de configuración.',
    );
  }
});
