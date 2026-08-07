import { Hono } from 'hono';
import { describeRoute } from 'hono-openapi';
import { validator } from 'hono-openapi';
import { z } from 'zod';
import { colorInput, UUID } from '@technical/types';
import type { HonoEnv } from '../../middleware/hono-context-adapter';
import { CreateNewFlowerHandler } from './handlers/create-new-flower';
import { GetFlowersHandler, GetFlowersOutput } from './handlers/get-flowers';
import { PutFlowerOnShelfHandler } from './handlers/put-flower-on-shelf';

export const flowerRouter = new Hono<HonoEnv>()
  .get(
    '/flowers',
    describeRoute({
      description: 'List all flowers',
      responses: {
        200: { description: 'List of flowers' },
      },
    }),
    async (c) => {
      const contextProvider = c.get('contextProvider');
      const handler = await contextProvider.resolve(GetFlowersHandler);
      const result = await handler.handle();
      return c.json<GetFlowersOutput>(result.throw());
    }
  )
  .post(
    '/flower',
    describeRoute({
      description: 'Create a new flower',
      responses: {
        200: { description: 'Flower created' },
        400: { description: 'Invalid request body' },
      },
    }),
    validator(
      'json',
      z.object({
        name: z.string().min(1),
        color: colorInput,
      })
    ),
    async (c) => {
      const { name, color } = c.req.valid('json');
      const contextProvider = c.get('contextProvider');
      const handler = await contextProvider.resolve(CreateNewFlowerHandler);
      await handler.handle({ name, color });

      return c.json({ message: 'Flower created successfully' });
    }
  )
  .post(
    '/flower/:id/put-on-shelf',
    describeRoute({
      description: 'Put a flower on the shelf',
      responses: {
        200: { description: 'Flower put on shelf' },
        404: { description: 'Flower not found' },
        400: { description: 'Flower not in storage' },
        500: { description: 'Unknown error' },
      },
    }),
    async (c) => {
      const flowerId = UUID.fromString(c.req.param('id'));
      const contextProvider = c.get('contextProvider');
      const handler = await contextProvider.resolve(PutFlowerOnShelfHandler);
      const result = await handler.handle({ flowerId });

      if (result.isErr()) {
        const error = result.value;
        if (error === 'FlowerNotFound') return c.json({ error }, 404);
        if (error === 'FlowerNotInStorage') return c.json({ error }, 400);
        return c.json({ error: 'UnknownError' }, 500);
      }
      return c.json({ message: 'Flower put on shelf' });
    }
  );
