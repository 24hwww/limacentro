import { db } from '@/lib/db'

export interface ReviewItem {
  id: number
  rating: number
  comment: string | null
  createdAt: string
  updatedAt: string
  user: {
    id: number
    name: string
    avatarUrl: string | null
  }
}

export interface ReviewsResult {
  reviews: ReviewItem[]
  myReview: { rating: number; comment: string | null } | null
  average: number | null
  count: number
  reported: boolean
}

function mapReview(r: any): ReviewItem {
  return {
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    user: {
      id: r.user.id,
      name: r.user.name,
      avatarUrl: r.user.avatarUrl,
    },
  }
}

export async function getBusinessReviews(
  businessId: number,
  userId: number | null,
): Promise<ReviewsResult> {
  const [reviews, aggregate, myReview, myReport] = await Promise.all([
    db.businessReview.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { id: true, name: true, avatarUrl: true } } },
    }),
    db.businessReview.aggregate({
      where: { businessId },
      _avg: { rating: true },
      _count: true,
    }),
    userId
      ? db.businessReview.findUnique({
          where: { businessId_userId: { businessId, userId } },
          select: { rating: true, comment: true },
        })
      : null,
    userId
      ? db.businessReport.findUnique({
          where: { businessId_userId: { businessId, userId } },
          select: { id: true },
        })
      : null,
  ])

  return {
    reviews: reviews.map(mapReview),
    myReview,
    average: aggregate._avg.rating,
    count: aggregate._count,
    reported: myReport !== null,
  }
}

export async function upsertReview(
  businessId: number,
  userId: number,
  data: { rating: number; comment?: string | null },
): Promise<ReviewItem> {
  const review = await db.businessReview.upsert({
    where: { businessId_userId: { businessId, userId } },
    create: {
      businessId,
      userId,
      rating: data.rating,
      comment: data.comment?.trim() || null,
    },
    update: {
      rating: data.rating,
      comment: data.comment?.trim() || null,
    },
    include: { user: { select: { id: true, name: true, avatarUrl: true } } },
  })
  return mapReview(review)
}

export async function createReport(
  businessId: number,
  userId: number,
  reason: string,
): Promise<void> {
  await db.businessReport.upsert({
    where: { businessId_userId: { businessId, userId } },
    create: { businessId, userId, reason: reason.trim() },
    update: { reason: reason.trim() },
  })
}
