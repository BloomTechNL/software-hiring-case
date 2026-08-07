import { Hono } from 'hono';
import { openAPIRouteHandler } from 'hono-openapi';
import { honoContextAdapter, type HonoEnv } from './middleware/hono-context-adapter';
import { TableProjectionUpdater } from '@technical/event-store';
import { flowerRouter } from './modules/flower-management/flower-router';

const app = new Hono<HonoEnv>();
app.use(honoContextAdapter());

app.route('/', flowerRouter);

app.post('/update-projections', async (c) => {
  const contextProvider = c.get('contextProvider');
  const tableProjectionUpdater = await contextProvider.resolve(TableProjectionUpdater);
  await tableProjectionUpdater.update();
  return c.json({ message: 'Projections updated successfully' });
});

app.get(
  '/openapi',
  openAPIRouteHandler(app, {
    documentation: {
      info: { title: 'Composition Root API', version: '1.0.0' },
      servers: [{ url: 'http://localhost:3000' }],
    },
  })
);

export { app };
