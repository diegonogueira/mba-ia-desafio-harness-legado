import { z } from 'zod'

// Os endereços não têm valor padrão: um padrão fixo ligaria esta cópia aos dados de outra.
// Quem os define é scripts/subir.mjs, em .balcao/.env.
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive(),
  WEB_ORIGIN: z.string().min(1),
  UPLOAD_DIR: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  JWT_SECRET: z.string().default('').transform((value) => value || 'dev-secret'),
  AI_MODE: z.string().default('fake'),
  OPENAI_API_KEY: z.string().optional(),
  TRIAGE_INTERVAL_MS: z.string().default('').transform((value) => Number(value || 2000)),
})

export const env = schema.parse(process.env)
