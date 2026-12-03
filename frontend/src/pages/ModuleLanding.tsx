import { CircleHelp } from 'lucide-react'
import type { NavigationItem } from '../navigation'

export function ModuleLanding({ module }: { module: NavigationItem }) {
  return (
    <section className="module-landing">
      <div className="module-landing-icon"><module.icon size={21} /></div>
      <span className="section-label">LEDGERGUARD WORKSPACE</span>
      <h1>{module.label}</h1>
      <p>This module is part of the panel navigation, but its workflow is not configured yet.</p>
      <div className="module-landing-note">
        <CircleHelp size={17} />
        <span>No financial, customer, or operational data is displayed here until this module is connected to its supported service.</span>
      </div>
      <p className="module-landing-link">Contact your organization administrator for module availability.</p>
    </section>
  )
}
