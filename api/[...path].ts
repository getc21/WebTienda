import { createApp } from '../server/app.js';
import { loadServerConfig } from '../server/config.js';

export const config = {
  maxDuration: 90,
};

const app = createApp({
  config: loadServerConfig(),
  serveFrontend: false,
});

export default app;
