import { z } from 'zod';
import { conversations, messages } from './schema';

export const api = {
  conversations: {
    list: {
      method: 'GET' as const,
      path: '/api/conversations' as const,
      responses: {
        200: z.array(z.custom<typeof conversations.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/conversations/:id' as const,
      responses: {
        200: z.custom<typeof conversations.$inferSelect & { messages: typeof messages.$inferSelect[] }>(),
        404: z.object({ error: z.string() }),
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/conversations' as const,
      input: z.object({ title: z.string().optional() }),
      responses: {
        201: z.custom<typeof conversations.$inferSelect>(),
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/conversations/:id' as const,
      responses: {
        204: z.void(),
      },
    },
    sendTextMessage: {
      method: 'POST' as const,
      path: '/api/conversations/:id/messages/text' as const,
      input: z.object({ content: z.string() }),
      responses: {
        200: z.any(), // SSE stream
      },
    },
    sendVoiceMessage: {
      method: 'POST' as const,
      path: '/api/conversations/:id/messages/voice' as const,
      input: z.object({ audio: z.string(), voice: z.string().optional() }),
      responses: {
        200: z.any(), // SSE stream with audio
      },
    }
  }
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
