// Shared with the browser, so keep the guide and instructions out of this file.
import { z } from 'zod'

export const messageLimit = 1000
export const historyLimit = 12
export const views = {
  guide: 'Get started',
  directions: 'Directions',
  discover: 'Discover',
  all: 'All references',
  starred: 'Starred',
  rules: 'Design rules',
  project: 'a project',
} as const

export const helperRequest = z.strictObject({
  messages: z
    .array(
      z.discriminatedUnion('role', [
        z.strictObject({
          role: z.literal('user'),
          text: z.string().trim().min(1).max(messageLimit),
        }),
        z.strictObject({ role: z.literal('helper'), text: z.string().trim().min(1).max(6000) }),
      ]),
    )
    .min(1)
    .max(historyLimit)
    .refine((list) => list.at(-1)?.role === 'user'),
  // Counts every answer in the chat, including any that no longer fit in the history.
  answered: z.number().int().min(0).max(1000),
  view: z.enum(Object.keys(views) as [keyof typeof views]).optional(),
})
export type HelperRequest = z.infer<typeof helperRequest>
export type HelperMessage = HelperRequest['messages'][number]
