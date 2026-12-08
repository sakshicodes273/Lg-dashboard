import type { Response } from 'express'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js'
import {
  PlatformSettings,
  platformSettingsKey,
  type BillingPlatformSettings,
  type GeneralPlatformSettings,
  type NotificationPlatformSettings,
  type PlatformSettingsRecord,
  type SecurityPlatformSettings,
  type SystemPlatformSettings,
} from '../models/PlatformSettings.js'
import { recordAuditEvent } from '../services/auditLogService.js'

const categories = ['general', 'security', 'notifications', 'billing', 'system'] as const
type SettingsCategory = typeof categories[number]

const defaults: Omit<PlatformSettingsRecord, 'key' | 'updatedBy' | 'createdAt' | 'updatedAt'> = {
  general: {
    platformName: 'LedgerGuard',
    logoUrl: '',
    description: 'Secure financial operations for every organization.',
    supportEmail: '',
    contactInformation: '',
    timeZone: 'Asia/Kolkata',
    dateFormat: 'DD/MM/YYYY',
    defaultLanguage: 'en',
  },
  security: {
    passwordMinLength: 10,
    sessionTimeoutMinutes: 10080,
    maxLoginAttempts: 5,
    lockoutDurationMinutes: 15,
    mfaRequired: false,
  },
  notifications: {
    emailEnabled: false,
    systemEnabled: true,
    billingEnabled: true,
    securityAlertsEnabled: true,
    organizationEnabled: true,
  },
  billing: {
    defaultCurrency: 'INR',
    taxEnabled: false,
    taxRatePercent: 0,
    invoicePrefix: 'LG',
    invoiceDueDays: 30,
    billingCycle: 'monthly',
  },
  system: {
    maintenanceMode: false,
    defaultPaginationSize: 20,
    displayDensity: 'comfortable',
  },
}

const capabilities = {
  emailNotifications: false,
  multiFactorAuthentication: false,
  paymentProvider: false,
}

class InvalidSettingsRequestError extends Error {}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readBody(value: unknown): Record<string, unknown> {
  if (!isObject(value)) throw new InvalidSettingsRequestError('A JSON settings object is required')
  const keys = Object.keys(value)
  if (keys.length === 0) throw new InvalidSettingsRequestError('At least one supported setting is required')
  return value
}

function requireOnlyFields(body: Record<string, unknown>, fields: readonly string[]): void {
  const unsupported = Object.keys(body).find((field) => !fields.includes(field))
  if (unsupported) throw new InvalidSettingsRequestError(`Unsupported setting: ${unsupported}`)
}

function stringField(body: Record<string, unknown>, name: string, maximum: number, minimum = 0): string {
  const value = body[name]
  if (typeof value !== 'string') throw new InvalidSettingsRequestError(`${name} must be a string`)
  const trimmed = value.trim()
  if (trimmed.length < minimum || trimmed.length > maximum) {
    throw new InvalidSettingsRequestError(`${name} must be between ${minimum} and ${maximum} characters`)
  }
  return trimmed
}

function booleanField(body: Record<string, unknown>, name: string): boolean {
  const value = body[name]
  if (typeof value !== 'boolean') throw new InvalidSettingsRequestError(`${name} must be a boolean`)
  return value
}

function integerField(body: Record<string, unknown>, name: string, minimum: number, maximum: number): number {
  const value = body[name]
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new InvalidSettingsRequestError(`${name} must be a whole number between ${minimum} and ${maximum}`)
  }
  return value
}

function enumField<T extends string>(
  body: Record<string, unknown>,
  name: string,
  options: readonly T[],
): T {
  const value = body[name]
  if (typeof value !== 'string' || !options.includes(value as T)) {
    throw new InvalidSettingsRequestError(`${name} must be one of: ${options.join(', ')}`)
  }
  return value as T
}

function parseGeneral(body: Record<string, unknown>): Partial<GeneralPlatformSettings> {
  const fields = [
    'platformName', 'logoUrl', 'description', 'supportEmail', 'contactInformation',
    'timeZone', 'dateFormat', 'defaultLanguage',
  ] as const
  requireOnlyFields(body, fields)
  const result: Partial<GeneralPlatformSettings> = {}
  if ('platformName' in body) result.platformName = stringField(body, 'platformName', 80, 2)
  if ('logoUrl' in body) {
    const logoUrl = stringField(body, 'logoUrl', 500)
    if (logoUrl && !(/^https:\/\/[^\s]+$/i.test(logoUrl) || /^\/(?!\/)[^\s]*$/.test(logoUrl))) {
      throw new InvalidSettingsRequestError('logoUrl must use HTTPS or a root-relative path')
    }
    result.logoUrl = logoUrl
  }
  if ('description' in body) result.description = stringField(body, 'description', 500)
  if ('supportEmail' in body) {
    const supportEmail = stringField(body, 'supportEmail', 254)
    if (supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
      throw new InvalidSettingsRequestError('supportEmail must be a valid email address')
    }
    result.supportEmail = supportEmail.toLowerCase()
  }
  if ('contactInformation' in body) result.contactInformation = stringField(body, 'contactInformation', 200)
  if ('timeZone' in body) {
    const timeZone = stringField(body, 'timeZone', 100, 1)
    try {
      new Intl.DateTimeFormat('en', { timeZone })
    } catch {
      throw new InvalidSettingsRequestError('timeZone must be a valid IANA time zone')
    }
    result.timeZone = timeZone
  }
  if ('dateFormat' in body) result.dateFormat = enumField<GeneralPlatformSettings['dateFormat']>(body, 'dateFormat', ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'])
  if ('defaultLanguage' in body) result.defaultLanguage = enumField<GeneralPlatformSettings['defaultLanguage']>(body, 'defaultLanguage', ['en', 'hi'])
  return result
}

function parseSecurity(body: Record<string, unknown>): Partial<SecurityPlatformSettings> {
  const fields = ['passwordMinLength', 'sessionTimeoutMinutes', 'maxLoginAttempts', 'lockoutDurationMinutes', 'mfaRequired']
  requireOnlyFields(body, fields)
  const result: Partial<SecurityPlatformSettings> = {}
  if ('passwordMinLength' in body) result.passwordMinLength = integerField(body, 'passwordMinLength', 10, 128)
  if ('sessionTimeoutMinutes' in body) result.sessionTimeoutMinutes = integerField(body, 'sessionTimeoutMinutes', 5, 10080)
  if ('maxLoginAttempts' in body) result.maxLoginAttempts = integerField(body, 'maxLoginAttempts', 3, 10)
  if ('lockoutDurationMinutes' in body) result.lockoutDurationMinutes = integerField(body, 'lockoutDurationMinutes', 5, 60)
  if ('mfaRequired' in body) {
    result.mfaRequired = booleanField(body, 'mfaRequired')
    if (result.mfaRequired) {
      throw new InvalidSettingsRequestError('Multi-factor authentication cannot be required until an MFA provider is configured')
    }
  }
  return result
}

function parseNotifications(body: Record<string, unknown>): Partial<NotificationPlatformSettings> {
  const fields = ['emailEnabled', 'systemEnabled', 'billingEnabled', 'securityAlertsEnabled', 'organizationEnabled']
  requireOnlyFields(body, fields)
  const result: Partial<NotificationPlatformSettings> = {}
  if ('emailEnabled' in body) {
    result.emailEnabled = booleanField(body, 'emailEnabled')
    if (result.emailEnabled) {
      throw new InvalidSettingsRequestError('Email notifications cannot be enabled until an email delivery provider is configured')
    }
  }
  if ('systemEnabled' in body) result.systemEnabled = booleanField(body, 'systemEnabled')
  if ('billingEnabled' in body) result.billingEnabled = booleanField(body, 'billingEnabled')
  if ('securityAlertsEnabled' in body) result.securityAlertsEnabled = booleanField(body, 'securityAlertsEnabled')
  if ('organizationEnabled' in body) result.organizationEnabled = booleanField(body, 'organizationEnabled')
  return result
}

function parseBilling(body: Record<string, unknown>): Partial<BillingPlatformSettings> {
  const fields = ['defaultCurrency', 'taxEnabled', 'taxRatePercent', 'invoicePrefix', 'invoiceDueDays', 'billingCycle']
  requireOnlyFields(body, fields)
  const result: Partial<BillingPlatformSettings> = {}
  if ('defaultCurrency' in body) result.defaultCurrency = enumField<BillingPlatformSettings['defaultCurrency']>(body, 'defaultCurrency', ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'])
  if ('taxEnabled' in body) result.taxEnabled = booleanField(body, 'taxEnabled')
  if ('taxRatePercent' in body) {
    const rate = body.taxRatePercent
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new InvalidSettingsRequestError('taxRatePercent must be a number between 0 and 100')
    }
    result.taxRatePercent = Math.round(rate * 100) / 100
  }
  if ('taxEnabled' in body || 'taxRatePercent' in body) {
    if (!('taxEnabled' in body && 'taxRatePercent' in body)) {
      throw new InvalidSettingsRequestError('taxEnabled and taxRatePercent must be updated together')
    }
    if (result.taxEnabled === true && (result.taxRatePercent ?? 0) <= 0) {
      throw new InvalidSettingsRequestError('A tax rate greater than zero is required when tax is enabled')
    }
  }
  if ('invoicePrefix' in body) {
    const prefix = stringField(body, 'invoicePrefix', 10, 1).toUpperCase()
    if (!/^[A-Z0-9-]+$/.test(prefix)) {
      throw new InvalidSettingsRequestError('invoicePrefix may contain only letters, numbers, and hyphens')
    }
    result.invoicePrefix = prefix
  }
  if ('invoiceDueDays' in body) result.invoiceDueDays = integerField(body, 'invoiceDueDays', 1, 120)
  if ('billingCycle' in body) result.billingCycle = enumField<BillingPlatformSettings['billingCycle']>(body, 'billingCycle', ['monthly', 'quarterly', 'yearly'])
  return result
}

function parseSystem(body: Record<string, unknown>): Partial<SystemPlatformSettings> {
  const fields = ['maintenanceMode', 'defaultPaginationSize', 'displayDensity']
  requireOnlyFields(body, fields)
  const result: Partial<SystemPlatformSettings> = {}
  if ('maintenanceMode' in body) result.maintenanceMode = booleanField(body, 'maintenanceMode')
  if ('defaultPaginationSize' in body) result.defaultPaginationSize = integerField(body, 'defaultPaginationSize', 10, 100)
  if ('displayDensity' in body) result.displayDensity = enumField<SystemPlatformSettings['displayDensity']>(body, 'displayDensity', ['comfortable', 'compact'])
  return result
}

const parsers: Record<SettingsCategory, (body: Record<string, unknown>) => Record<string, unknown>> = {
  general: parseGeneral,
  security: parseSecurity,
  notifications: parseNotifications,
  billing: parseBilling,
  system: parseSystem,
}

function settingsResponse(record?: Partial<PlatformSettingsRecord> | null) {
  return {
    general: { ...defaults.general, ...record?.general },
    security: { ...defaults.security, ...record?.security, mfaRequired: false },
    notifications: { ...defaults.notifications, ...record?.notifications, emailEnabled: false },
    billing: { ...defaults.billing, ...record?.billing },
    system: { ...defaults.system, ...record?.system },
    metadata: {
      updatedAt: record?.updatedAt ?? null,
      capabilities,
      supportedFeatures: ['Organizations', 'Role management', 'Billing ledger', 'In-app notifications'],
      systemStatus: 'Operational' as const,
      paymentConfigurationStatus: 'Not configured' as const,
    },
  }
}

function handleInvalid(error: unknown, res: Response): boolean {
  if (!(error instanceof InvalidSettingsRequestError)) return false
  res.status(400).json({ message: error.message })
  return true
}

export async function getPlatformSettings(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const record = await PlatformSettings.findOne({ key: platformSettingsKey }).lean().exec()
  res.json({ settings: settingsResponse(record) })
}

export async function updatePlatformSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
  const category = req.params.category
  if (typeof category !== 'string' || !categories.includes(category as SettingsCategory)) {
    res.status(404).json({ message: 'Settings category was not found' })
    return
  }

  try {
    const parsed = parsers[category as SettingsCategory](readBody(req.body))
    const fields = Object.keys(parsed)
    if (fields.length === 0) throw new InvalidSettingsRequestError('At least one supported setting is required')
    const set: Record<string, unknown> = {
      updatedBy: req.auth?.userId,
    }
    fields.forEach((field) => { set[`${category}.${field}`] = parsed[field] })

    const record = await PlatformSettings.findOneAndUpdate(
      { key: platformSettingsKey },
      { $set: set },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean().exec()

    await recordAuditEvent({
      actorUserId: req.auth?.userId,
      actorRole: req.auth?.role,
      action: 'platform_settings_updated',
      module: 'platform_settings',
      affectedSettingsCategory: category as SettingsCategory,
      changedSettingsFields: fields.map((field) => `${category}.${field}`),
    })
    res.json({ settings: settingsResponse(record) })
  } catch (error) {
    if (!handleInvalid(error, res)) throw error
  }
}
