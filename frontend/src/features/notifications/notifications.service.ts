import { apiClient } from '../../app/configuration/api.ts'
import type { NotificationFilter, NotificationItem, NotificationList } from './notification.types.ts'

export async function fetchUnreadCount(): Promise<number> {
  const body = await apiClient.getJson('/api/v1/notifications/unread-count')
  return isRecord(body) && typeof body.unreadCount === 'number' ? body.unreadCount : 0
}

export async function fetchRecent(): Promise<NotificationItem[]> {
  const body = await apiClient.getJson('/api/v1/notifications/recent')
  if (!isRecord(body) || !Array.isArray(body.items))
  return []
  return body.items.filter(isItem)
}

export async function fetchNotifications(page: number, status: NotificationFilter): Promise<NotificationList> {
  const params = new URLSearchParams({ page: String(page), limit: '20', status })
  const body = await apiClient.getJson(`/api/v1/notifications?${params.toString()}`)
  if (!isRecord(body) || !Array.isArray(body.items)) {
    return { items: [], page, limit: 20, total: 0, unreadCount: 0, recentDays: 0 }
  }
  return {
    items: body.items.filter(isItem),
    page: typeof body.page === 'number' ? body.page : page,
    limit: typeof body.limit === 'number' ? body.limit : 20,
    total: typeof body.total === 'number' ? body.total : 0,
    unreadCount: typeof body.unreadCount === 'number' ? body.unreadCount : 0,
    recentDays: typeof body.recentDays === 'number' ? body.recentDays : 0,
  }
}

export async function markNotificationRead(id: string): Promise<NotificationItem | null> {
  const body = await apiClient.patchJson(`/api/v1/notifications/${id}/read`, {})
  return isItem(body) ? body : null
}

export async function markAllNotificationsRead(): Promise<number> {
  const body = await apiClient.patchJson('/api/v1/notifications/read-all', {})
  return isRecord(body) && typeof body.unreadCount === 'number' ? body.unreadCount : 0
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isItem(value: unknown): value is NotificationItem {
  return isRecord(value) && typeof value.id === 'string' && typeof value.title === 'string' && typeof value.message === 'string'
}
