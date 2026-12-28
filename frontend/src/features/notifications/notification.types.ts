export type NotificationFilter = 'all' | 'unread' | 'read'

export type NotificationItem = {
  id: string
  title: string
  message: string
  category: string
  eventType: string
  sourceModule: string
  priority: string
  isRead: boolean
  createdAt: string
  entity: { type: string; id: string } | null
  relatedPath: string | null
}

export type NotificationList = {
  items: NotificationItem[]
  page: number
  limit: number
  total: number
  unreadCount: number
  recentDays: number
}
