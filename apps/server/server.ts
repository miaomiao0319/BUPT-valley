import { createApp } from './app.ts';

const app = createApp(process.env.TRUST_PROXY === '1');
const origin = process.env.AUTH_ORIGIN;
if (origin) {
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const path = process.env.AUTH_DATABASE;
  if (!path) throw new Error('AUTH_DATABASE is required with AUTH_ORIGIN');
  const database = openDatabase(path);
  app.addHook('onClose', async () => database.close());
  const validateCloudSnapshot =
    process.env.CLOUD_SAVES === '1'
      ? await (await import('./cloudValidation.ts')).createPlaytestCloudValidator()
      : undefined;
  registerAuthRoutes(app, {
    database,
    origin,
    secureCookies: new URL(origin).protocol === 'https:',
    enableSwagger: process.env.AUTH_DOCS === '1',
    ...(validateCloudSnapshot ? { validateCloudSnapshot } : {}),
  });
}
try {
  await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: 3000 });
} catch (error) {
  await app.close();
  throw error;
}
