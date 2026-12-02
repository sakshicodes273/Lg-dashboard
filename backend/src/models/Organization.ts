import { model, Schema } from 'mongoose'
import { indiaStatesAndUnionTerritories } from '../constants/indiaStates.js'

export interface OrganizationRecord {
  name: string
  legalName?: string
  address?: string
  city?: string
  stateUt?: string
  pinCode?: string
  gstin?: string
  pan?: string
  contactPhone?: string
  organizationId: string
  status: 'active' | 'suspended'
  createdAt: Date
}

const organizationSchema = new Schema<OrganizationRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    legalName: { type: String, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 300 },
    city: { type: String, trim: true, maxlength: 100 },
    stateUt: { type: String, enum: [...indiaStatesAndUnionTerritories] },
    pinCode: { type: String, trim: true, match: /^[1-9]\d{5}$/ },
    gstin: { type: String, trim: true, uppercase: true, match: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/ },
    pan: { type: String, trim: true, uppercase: true, match: /^[A-Z]{5}[0-9]{4}[A-Z]$/ },
    contactPhone: { type: String, trim: true, maxlength: 32 },
    organizationId: { type: String, required: true, unique: true, index: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

export const Organization = model<OrganizationRecord>('Organization', organizationSchema)