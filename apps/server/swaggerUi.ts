import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';

const require = createRequire(import.meta.url);
const assets = {
  'swagger-ui-bundle.js': 'application/javascript; charset=utf-8',
  'swagger-ui.css': 'text/css; charset=utf-8',
} as const;
export function registerSwaggerUi(scope: FastifyInstance) {
  scope.get('/docs', async (_request, reply) => {
    return reply
      .header(
        'content-security-policy',
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      )
      .header('x-content-type-options', 'nosniff')
      .type('text/html; charset=utf-8')
      .send(
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Campus Tales API</title><link rel="stylesheet" href="/api/v1/docs/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="/api/v1/docs/swagger-ui-bundle.js"></script><script src="/api/v1/docs/init.js"></script></body></html>',
      );
  });
  scope.get('/docs/init.js', async (_request, reply) =>
    reply
      .type('application/javascript; charset=utf-8')
      .send(
        "SwaggerUIBundle({url:'/api/v1/openapi.json',dom_id:'#swagger-ui',validatorUrl:null,persistAuthorization:false,supportedSubmitMethods:['get','post','put','delete']});",
      ),
  );
  for (const [name, contentType] of Object.entries(assets)) {
    scope.get('/docs/' + name, async (_request, reply) =>
      reply.type(contentType).send(await readFile(require.resolve('swagger-ui-dist/' + name))),
    );
  }
}
