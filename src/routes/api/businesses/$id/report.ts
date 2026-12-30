import { createFileRoute } from '@tanstack/react-router'
import { getSessionUser } from '@/lib/session'
import { rateLimit } from '@/lib/rateLimit'
import { reportInputSchema } from '@/lib/validation'
import { createReport } from '@/services/reviewService'

function parseId(raw: string | undefined): number | null {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

export const Route = createFileRoute('/api/businesses/$id/report')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const limited = rateLimit(request, { limit: 10, windowMs: 60_000 })
        if (limited) return limited

        const user = await getSessionUser(request)
        if (!user) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const id = parseId(params.id)
        if (!id) {
          return Response.json({ error: 'Invalid business id' }, { status: 400 })
        }

        let body: unknown
        try {
          body = await request.json()
        } catch {
          return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
        }

        const parsed = reportInputSchema.safeParse(body)
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Validation failed',
              details: parsed.error.issues.map((i) => ({
                path: i.path.join('.'),
                message: i.message,
              })),
            },
            { status: 400 },
          )
        }

        try {
          await createReport(id, user.id, parsed.data.reason)
          return Response.json({ success: true })
        } catch (error) {
          console.error('Create report error:', error)
          return Response.json(
            { error: 'Failed to save report' },
            { status: 500 },
          )
        }
      },
    },
  },
})
