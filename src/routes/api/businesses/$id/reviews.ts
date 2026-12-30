import { createFileRoute } from '@tanstack/react-router'
import { getSessionUser } from '@/lib/session'
import { getSessionUserId } from '@/lib/auth'
import { rateLimit } from '@/lib/rateLimit'
import { reviewInputSchema } from '@/lib/validation'
import { getBusinessReviews, upsertReview } from '@/services/reviewService'

function parseId(raw: string | undefined): number | null {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

export const Route = createFileRoute('/api/businesses/$id/reviews')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const limited = rateLimit(request, { limit: 60, windowMs: 60_000 })
        if (limited) return limited

        const id = parseId(params.id)
        if (!id) {
          return Response.json({ error: 'Invalid business id' }, { status: 400 })
        }

        try {
          const userId = await getSessionUserId(request)
          const result = await getBusinessReviews(id, userId)
          return Response.json(result)
        } catch (error) {
          console.error('Get reviews error:', error)
          return Response.json(
            { error: 'Failed to fetch reviews' },
            { status: 500 },
          )
        }
      },

      POST: async ({ request, params }) => {
        const limited = rateLimit(request, { limit: 20, windowMs: 60_000 })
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

        const parsed = reviewInputSchema.safeParse(body)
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
          const review = await upsertReview(id, user.id, parsed.data)
          return Response.json(review, { status: 201 })
        } catch (error) {
          console.error('Create review error:', error)
          return Response.json(
            { error: 'Failed to save review' },
            { status: 500 },
          )
        }
      },
    },
  },
})
