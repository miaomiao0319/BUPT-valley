import type { FastifyInstance } from 'fastify';
import { Type } from 'typebox';

export const errorResponse = Type.Object({
  ok: Type.Literal(false),
  error: Type.Object({
    code: Type.String(),
    message: Type.String(),
    details: Type.Optional(
      Type.Object({ expectedRevision: Type.Integer(), currentRevision: Type.Integer() }),
    ),
  }),
  requestId: Type.String(),
});
const account = Type.Object({ userId: Type.String(), username: Type.String() });
const envelope = (data: object) => ({
  type: 'object',
  required: ['ok', 'data'],
  properties: { ok: { const: true, type: 'boolean' }, data },
});
const snapshot = Type.Object({
  schemaVersion: Type.Integer(),
  contentVersion: Type.String(),
  appWriteId: Type.Optional(
    Type.String({
      pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
    }),
  ),
  world: Type.Record(Type.String(), Type.Unknown()),
  game: Type.Record(Type.String(), Type.Unknown()),
});
const summaryFields = {
  saveId: Type.String(),
  name: Type.String(),
  revision: Type.Integer(),
  updatedAt: Type.String(),
};
const saveRecord = Type.Object({ ...summaryFields, createdAt: Type.String(), data: snapshot });
const summary = Type.Object({
  ...summaryFields,
  schemaVersion: Type.Integer(),
  contentVersion: Type.String(),
  summary: Type.Object({
    day: Type.Integer(),
    minuteOfDay: Type.Integer(),
    semesterNumber: Type.Integer(),
  }),
});
const responses: Record<string, { status: number; schema?: object }> = {
  'GET /auth/csrf': { status: 200, schema: envelope(Type.Object({ csrfToken: Type.String() })) },
  'POST /auth/register': { status: 201, schema: envelope(account) },
  'POST /auth/login': {
    status: 200,
    schema: envelope(Type.Object({ user: account, csrfToken: Type.String() })),
  },
  'GET /auth/me': { status: 200, schema: envelope(account) },
  'POST /auth/logout': { status: 204 },
  'GET /saves': { status: 200, schema: envelope(Type.Array(summary)) },
  'POST /saves': { status: 201, schema: envelope(saveRecord) },
  'GET /saves/:saveId': { status: 200, schema: envelope(saveRecord) },
  'PUT /saves/:saveId': { status: 200, schema: envelope(saveRecord) },
  'DELETE /saves/:saveId': { status: 204 },
};

// Capture the actual registered routes, with the same response schemas used at runtime.
export function installApiDocumentation(scope: FastifyInstance) {
  const paths: Record<string, Record<string, unknown>> = {};
  scope.addHook('onRoute', (route) => {
    if (typeof route.method !== 'string') return;
    const path = route.url.replace(/^\/api\/v1/, '');
    const result = responses[route.method + ' ' + path];
    if (!result) return;
    route.schema = {
      ...route.schema,
      response: {
        default: errorResponse,
        ...(result.schema ? { [result.status]: result.schema } : {}),
      },
    };
    const mutation = route.method !== 'GET';
    const parameters: object[] = [];
    if (path.includes(':saveId'))
      parameters.push({
        name: 'saveId',
        in: 'path',
        required: true,
        schema: { type: 'string', format: 'uuid' },
      });
    if (mutation)
      parameters.push({
        name: 'X-CSRF-Token',
        in: 'header',
        required: true,
        schema: { type: 'string' },
      });
    if (route.method === 'DELETE')
      parameters.push({
        name: 'If-Match',
        in: 'header',
        required: true,
        schema: { type: 'string' },
      });
    const output = {
      description: 'Success',
      ...(result.schema ? { content: { 'application/json': { schema: result.schema } } } : {}),
    };
    const operations = (paths['/api/v1' + path.replace(':saveId', '{saveId}')] ??= {});
    operations[route.method.toLowerCase()] = {
      parameters,
      security: path === '/auth/csrf' ? [] : [{ session: [] }],
      ...(route.schema.body
        ? {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: route.schema.body } },
            },
          }
        : {}),
      responses: {
        [result.status]: output,
        default: {
          description: 'Error',
          content: { 'application/json': { schema: errorResponse } },
        },
      },
    };
  });
  scope.get('/openapi.json', async () => ({
    openapi: '3.1.0',
    info: { title: 'Campus Tales API', version: '0.1.0' },
    paths,
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'campus.sid' } },
    },
  }));
}
