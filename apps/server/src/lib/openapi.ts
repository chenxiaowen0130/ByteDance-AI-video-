/**
 * OpenAPI 3.1 specification generation for the AIGC server.
 *
 * Exports an `openApiSpec` object that can be served at GET /api/docs/openapi.json
 * and consumed by Swagger UI or Scalar UI.
 *
 * To view docs: run the server and open http://localhost:3001/api/docs
 */

export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'AIGC Commerce Video API',
    version: '1.0.0',
    description: 'AI-native e-commerce video generation platform.',
    contact: { name: 'AIGC Team' },
  },
  servers: [
    { url: 'http://localhost:3001', description: 'Development' },
    { url: 'https://api.example.com', description: 'Production' },
  ],
  tags: [
    { name: 'Auth', description: 'Authentication & API keys' },
    { name: 'Projects', description: 'Project management' },
    { name: 'Assets', description: 'File upload & search' },
    { name: 'Scripts', description: 'AI script generation' },
    { name: 'Generate', description: 'Scene generation (T2I/T2V)' },
    { name: 'TTS', description: 'Text-to-speech synthesis' },
    { name: 'Render', description: 'Video rendering' },
    { name: 'Compliance', description: 'Content compliance review' },
    { name: 'Viral', description: 'Viral template analysis' },
    { name: 'Cold Start', description: 'Ad variant bundle generation' },
    { name: 'Clip', description: 'Clip assembly plans' },
    { name: 'BGM', description: 'Background music assignment' },
    { name: 'Attribution', description: 'Multi-factor attribution' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      apiKey: { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
    },
    schemas: {
      ProblemDetail: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          title: { type: 'string' },
          status: { type: 'integer' },
          detail: { type: 'string' },
          instance: { type: 'string' },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Basic health check',
        responses: { '200': { description: 'Server is running' } },
      },
    },
    '/api/health/ready': {
      get: {
        tags: ['Health'],
        summary: 'Readiness probe (checks DB + external APIs)',
        responses: {
          '200': { description: 'All dependencies up' },
          '503': { description: 'One or more dependencies down' },
        },
      },
    },
    '/metrics': {
      get: {
        tags: ['Observability'],
        summary: 'Prometheus metrics endpoint',
        responses: { '200': { description: 'Prometheus text format' } },
      },
    },
  },
} as const;
