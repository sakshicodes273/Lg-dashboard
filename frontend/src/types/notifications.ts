export interface NotificationItem {
  _id: string
  title: string
  message: string
  scope: 'platform' | 'organization'
  createdBy: string
  createdAt: string
  isRead: boolean
}

export interface NotificationPage {
  notifications: NotificationItem[]
  unreadCount: number
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}
