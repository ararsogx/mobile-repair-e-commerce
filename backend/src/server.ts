import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`[API] Mobile E-Commerce & Repair API running on http://localhost:${env.PORT}${env.API_PREFIX}`);
  console.log(`[API] Swagger docs available at http://localhost:${env.PORT}${env.API_PREFIX}/docs`);
});
