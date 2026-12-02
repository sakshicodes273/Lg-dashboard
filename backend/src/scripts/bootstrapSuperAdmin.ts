import 'dotenv/config'
import { closeDatabase, connectDatabase } from '../config/database.js'
import { User } from '../models/User.js'

async function bootstrapSuperAdmin(): Promise<void> {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('SUPER_ADMIN_EMAIL must be a valid email address')
  }

  await connectDatabase()
  try {
    const user = await User.findOne({ email })
    if (!user) {
      throw new Error('Create the account through registration before promoting it to Super Admin')
    }
    if (user.role === 'SUPER_ADMIN' && !user.organizationId) {
      console.info(`Super Admin is already provisioned for ${email}`)
      return
    }

    user.role = 'SUPER_ADMIN'
    user.organizationId = undefined
    await user.save()
    console.info(`Provisioned Super Admin access for ${email}`)
  } finally {
    await closeDatabase()
  }
}

bootstrapSuperAdmin().catch((error: unknown) => {
  console.error('Unable to provision Super Admin:', error)
  process.exitCode = 1
})
