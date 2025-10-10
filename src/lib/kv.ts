import { kv as vercelKv } from '@vercel/kv'

// Re-export the Vercel KV client so we can swap easily if needed
export const kv = vercelKv