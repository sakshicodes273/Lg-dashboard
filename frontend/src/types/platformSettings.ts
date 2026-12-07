export type PlatformSettingsCategory = 'general' | 'security' | 'notifications' | 'billing' | 'system'

export interface PlatformSettings {
  general: {
    platformName: string
    logoUrl: string
    description: string
    supportEmail: string
    contactInformation: string
    timeZone: string
    dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY'
    defaultLanguage: 'en' | 'hi'
  }
  security: {
    passwordMinLength: number
    sessionTimeoutMinutes: number
    maxLoginAttempts: number
    lockoutDurationMinutes: number
    mfaRequired: boolean
  }
  notifications: {
    emailEnabled: boolean
    systemEnabled: boolean
    billingEnabled: boolean
    securityAlertsEnabled: boolean
    organizationEnabled: boolean
  }
  billing: {
    defaultCurrency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD'
    taxEnabled: boolean
    taxRatePercent: number
    invoicePrefix: string
    invoiceDueDays: number
    billingCycle: 'monthly' | 'quarterly' | 'yearly'
  }
  system: {
    maintenanceMode: boolean
    defaultPaginationSize: number
    displayDensity: 'comfortable' | 'compact'
  }
}

export interface PlatformSettingsMetadata {
  updatedAt: string | null
  capabilities: {
    emailNotifications: boolean
    multiFactorAuthentication: boolean
    paymentProvider: boolean
  }
  supportedFeatures: string[]
  systemStatus: string
  paymentConfigurationStatus: string
}

export interface PlatformSettingsResponse {
  settings: PlatformSettings
  metadata: PlatformSettingsMetadata
}
