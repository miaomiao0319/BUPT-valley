import Fastify from 'fastify';
import { TypeBoxValidatorCompiler } from '@fastify/type-provider-typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';

export function createApp(trustProxy = false) {
  const app = Fastify({
    trustProxy: trustProxy ? (_address: string, hop: number) => hop === 0 : false,
  })
    .setValidatorCompiler(TypeBoxValidatorCompiler)
    .withTypeProvider<TypeBoxTypeProvider>();

  app.get(
    '/api/v1/health',
    {
      schema: { response: { 200: Type.Object({ status: Type.Literal('ok') }) } },
    },
    async () => ({ status: 'ok' as const }),
  );

  app.post(
    '/prototype/validate',
    {
      schema: {
        body: Type.Object(
          { day: Type.Integer({ minimum: 1, maximum: 7 }) },
          {
            additionalProperties: false,
          },
        ),
        response: { 200: Type.Object({ day: Type.Integer() }) },
      },
    },
    async ({ body }) => ({ day: body.day }),
  );

  return app;
}
