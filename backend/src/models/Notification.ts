import { model, Schema } from 'mongoose'

export type NotificationScope = 'platform' | 'organization'

export interface NotificationRecord {
  title: string
  message: string
  scope: NotificationScope
  organizationId?: string
  createdBy: string
  readByUserIds: string[]
  createdAt: Date
  updatedAt: Date
}

const notificationSchema = new Schema<NotificationRecord>(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    scope: { type: String, enum: ['platform', 'organization'], required: true },
    organizationId: {
      type: String,
      required: function (this: NotificationRecord) {
        return this.scope === 'organization'
      },
      index: true,
    },
    createdBy: { type: String, required: true },
    readByUserIds: { type: [String], default: [] },
  },
  { timestamps: true },
)

notificationSchema.index({ scope: 1, organizationId: 1, createdAt: -1 })

export const Notification = model<NotificationRecord>('Notification', notificationSchema)
