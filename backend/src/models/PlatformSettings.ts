import { model, Schema } from 'mongoose'

export const platformSettingsKey = 'platform'

export interface GeneralPlatformSettings {
  platformName: string
  logoUrl: string
  description: string
  supportEmail: string
  contactInformation: string
  timeZone: string
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY'
  defaultLanguage: 'en' | 'hi'
}

export interface SecurityPlatformSettings {
  passwordMinLength: number
  sessionTimeoutMinutes: number
  maxLoginAttempts: number
  lockoutDurationMinutes: number
  mfaRequired: boolean
}

export interface NotificationPlatformSettings {
  emailEnabled: boolean
  systemEnabled: boolean
  billingEnabled: boolean
  securityAlertsEnabled: boolean
  organizationEnabled: boolean
}

export interface BillingPlatformSettings {
  defaultCurrency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD'
  taxEnabled: boolean
  taxRatePercent: number
  invoicePrefix: string
  invoiceDueDays: number
  billingCycle: 'monthly' | 'quarterly' | 'yearly'
}

export interface SystemPlatformSettings {
  maintenanceMode: boolean
  defaultPaginationSize: number
  displayDensity: 'comfortable' | 'compact'
}

export interface PlatformSettingsRecord {
  key: string
  general: GeneralPlatformSettings
  security: SecurityPlatformSettings
  notifications: NotificationPlatformSettings
  billing: BillingPlatformSettings
  system: SystemPlatformSettings
  updatedBy: string
  createdAt?: Date
  updatedAt?: Date
}

const platformSettingsSchema = new Schema<PlatformSettingsRecord>(
  {
    key: { type: String, required: true, unique: true, default: platformSettingsKey },
    general: {
      platformName: { type: String, default: 'LedgerGuard' },
      logoUrl: { type: String, default: '' },
      description: { type: String, default: 'Secure financial operations for every organization.' },
      supportEmail: { type: String, default: '' },
      contactInformation: { type: String, default: '' },
      timeZone: { type: String, default: 'Asia/Kolkata' },
      dateFormat: { type: String, enum: ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'], default: 'DD/MM/YYYY' },
      defaultLanguage: { type: String, enum: ['en', 'hi'], default: 'en' },
    },
    security: {
      passwordMinLength: { type: Number, min: 10, max: 128, default: 10 },
      sessionTimeoutMinutes: { type: Number, min: 5, max: 10080, default: 10080 },
      maxLoginAttempts: { type: Number, min: 3, max: 10, default: 5 },
      lockoutDurationMinutes: { type: Number, min: 5, max: 60, default: 15 },
      mfaRequired: { type: Boolean, default: false },
    },
    notifications: {
      emailEnabled: { type: Boolean, default: false },
      systemEnabled: { type: Boolean, default: true },
      billingEnabled: { type: Boolean, default: true },
      securityAlertsEnabled: { type: Boolean, default: true },
      organizationEnabled: { type: Boolean, default: true },
    },
    billing: {
      defaultCurrency: { type: String, enum: ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'], default: 'INR' },
      taxEnabled: { type: Boolean, default: false },
      taxRatePercent: { type: Number, min: 0, max: 100, default: 0 },
      invoicePrefix: { type: String, default: 'LG' },
      invoiceDueDays: { type: Number, min: 1, max: 120, default: 30 },
      billingCycle: { type: String, enum: ['monthly', 'quarterly', 'yearly'], default: 'monthly' },
    },
    system: {
      maintenanceMode: { type: Boolean, default: false },
      defaultPaginationSize: { type: Number, min: 10, max: 100, default: 20 },
      displayDensity: { type: String, enum: ['comfortable', 'compact'], default: 'comfortable' },
    },
    updatedBy: { type: String, required: true, default: 'system' },
  },
  { timestamps: true, minimize: false },
)

export const PlatformSettings = model<PlatformSettingsRecord>('PlatformSettings', platformSettingsSchema)
