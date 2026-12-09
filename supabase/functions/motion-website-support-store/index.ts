import { createSupportStoreHandler } from './handler.ts'

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Promise<Response>): void
}

// Deployment injects only a SHA-256 digest here; the bearer secret stays in
// Vercel's server environment. Supabase's service key never leaves this runtime.
const tokenHash = 'SUPPORT_STORE_TOKEN_SHA256'
Deno.serve(createSupportStoreHandler({
  tokenHash,
  projectUrl: Deno.env.get('SUPABASE_URL') ?? '',
  serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
}))
