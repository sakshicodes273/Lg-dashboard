import 'dotenv/config'
import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { closeDatabase, connectDatabase, getMongoUri } from '../config/database.js'
import { Organization } from '../models/Organization.js'
import { OrganizationInvitation } from '../models/OrganizationInvitation.js'
import { User } from '../models/User.js'

const memberRoles = [
  { role: 'BILLING_MANAGER', name: 'Aarav Kulkarni (Demo)', suffix: 'billing' },
  { role: 'DEVELOPER', name: 'Ananya Iyer (Demo)', suffix: 'developer' },
  { role: 'VIEWER', name: 'Rohan Mehta (Demo)', suffix: 'viewer' },
] as const

const invitationRole = 'DEVELOPER'
const invitationLifetimeMs = 7 * 24 * 60 * 60 * 1000

function isUuid(value: string): boolean {
  return /^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
}

async function getTargetOrganizationId(): Promise<string> {
  const configuredOrganizationId = process.env.SEED_ORGANIZATION_ID?.trim()
  if (configuredOrganizationId) {
    if (!isUuid(configuredOrganizationId)) {
      throw new Error('SEED_ORGANIZATION_ID must be a valid organization UUID')
    }
    if (!await Organization.exists({ organizationId: configuredOrganizationId })) {
      throw new Error('SEED_ORGANIZATION_ID does not match an existing organization')
    }
    return configuredOrganizationId
  }

  const organizations = await Organization.find()
    .select({ organizationId: 1, _id: 0 })
    .limit(2)
    .lean()
    .exec()
  if (organizations.length !== 1) {
    throw new Error('Set SEED_ORGANIZATION_ID when the database does not contain exactly one organization')
  }
  return organizations[0].organizationId
}

async function createDemoMembers(organizationId: string): Promise<number> {
  const prefix = organizationId.replaceAll('-', '').slice(0, 12)
  let created = 0

  for (const sample of memberRoles) {
    const email = `ledgerguard-demo-${prefix}-${sample.suffix}@example.test`
    const existing = await User.findOne({ email }).select('organizationId isDemoData').lean().exec()
    if (existing) {
      if (existing.organizationId !== organizationId || existing.isDemoData !== true) {
        throw new Error(`Refusing to overwrite an existing account at ${email}`)
      }
      await User.updateOne(
        { email, organizationId, isDemoData: true },
        { $set: { name: sample.name, role: sample.role } },
      ).exec()
      continue
    }

    await User.create({
      name: sample.name,
      email,
      password: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
      organizationId,
      role: sample.role,
      isDemoData: true,
    })
    created += 1
  }
  return created
}

async function createDemoInvitation(organizationId: string): Promise<string | null> {
  const prefix = organizationId.replaceAll('-', '').slice(0, 12)
  const email = `ledgerguard-demo-${prefix}-invite@example.test`
  if (await User.exists({ email })) {
    throw new Error(`A user already exists at ${email}; refusing to create a demo invitation`)
  }

  const now = new Date()
  const existing = await OrganizationInvitation.findOne({
    organizationId,
    email,
    isDemoData: true,
    status: 'pending',
    expiresAt: { $gt: now },
  }).select('_id').lean().exec()
  if (existing) return null

  const conflictingInvitation = await OrganizationInvitation.findOne({ organizationId, email })
    .select('isDemoData')
    .lean()
    .exec()
  if (conflictingInvitation && conflictingInvitation.isDemoData !== true) {
    throw new Error(`Refusing to overwrite an existing invitation for ${email}`)
  }

  const admin = await User.findOne({
    organizationId,
    role: { $in: ['ORG_ADMIN', 'owner', 'admin'] },
  }).select('_id').lean().exec()
  if (!admin) throw new Error('The selected organization must have an Organization Admin before seeding an invite')

  const token = randomBytes(32).toString('hex')
  await OrganizationInvitation.create({
    email,
    organizationId,
    role: invitationRole,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    invitedBy: String(admin._id),
    status: 'pending',
    expiresAt: new Date(now.getTime() + invitationLifetimeMs),
    isDemoData: true,
  })

  const link = new URL('/accept-invitation', 'http://localhost:5173')
  link.searchParams.set('token', token)
  return link.toString()
}

async function seedWorkspaceDemoData(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo workspace records when NODE_ENV is production')
  }

  const mongoHost = new URL(getMongoUri()).hostname.replace(/^\[|\]$/g, '')
  if (!['localhost', '127.0.0.1', '::1'].includes(mongoHost)) {
    throw new Error('Workspace demo records can only be seeded into a local MongoDB connection')
  }

  await connectDatabase()
  try {
    const organizationId = await getTargetOrganizationId()
    if (process.argv.includes('--clear')) {
      const [users, invitations] = await Promise.all([
        User.deleteMany({ organizationId, isDemoData: true }).exec(),
        OrganizationInvitation.deleteMany({ organizationId, isDemoData: true }).exec(),
      ])
      console.info(`Removed ${users.deletedCount} demo members and ${invitations.deletedCount} demo invitations. No billing or usage records were changed.`)
      return
    }

    const createdMembers = await createDemoMembers(organizationId)
    const invitationLink = await createDemoInvitation(organizationId)
    console.info(`Added ${createdMembers} demo members to organization ${organizationId}.`)
    if (invitationLink) {
      console.info(`Demo invitation link (shown once): ${invitationLink}`)
    } else {
      console.info('An active demo invitation already exists; its one-time link is not stored and cannot be displayed again.')
    }
    console.info('This command changed only workspace demo users/invitations; it did not create billing or usage records.')
  } finally {
    await closeDatabase()
  }
}

seedWorkspaceDemoData().catch((error: unknown) => {
  console.error('Unable to seed workspace demo data:', error)
  process.exitCode = 1
})
