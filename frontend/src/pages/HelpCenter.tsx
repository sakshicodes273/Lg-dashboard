import { useMemo, useState } from 'react'
import { BookOpen, Search } from 'lucide-react'
import { Link } from 'react-router-dom'

const helpArticles = [
  {
    title: 'Why is a billing transaction still pending?',
    category: 'Billing',
    content: 'Creating a ledger transaction records a pending item only. The current application does not charge a payment method; a configured payment integration must update transaction status.',
    to: '/organization/billing',
    link: 'Open billing ledger',
  },
  {
    title: 'What does the Resources page manage?',
    category: 'Resources',
    content: 'The resource catalog is separate from historical usage records. Editing or removing a catalog entry does not change usage or billing history.',
    to: '/organization/resources',
    link: 'Open resources',
  },
  {
    title: 'How do I export resource analytics?',
    category: 'Analytics',
    content: 'Use the resource analytics CSV export with filters to narrow the results. An export is limited to 10,000 matching rows; select a smaller date range or resource filter if the limit is exceeded.',
  },
  {
    title: 'Why is utilization unavailable?',
    category: 'Analytics',
    content: 'Utilization requires capacity telemetry, which is not currently integrated. Usage amounts and costs are shown from recorded usage data without inventing capacity figures.',
  },
  {
    title: 'How is organization data protected?',
    category: 'Security',
    content: 'Protected organization APIs derive the current organization from the authenticated user record. Organization identifiers supplied by the browser do not select a tenant.',
  },
  {
    title: 'Who can change the organization profile?',
    category: 'Workspace',
    content: 'Organization Admins can update the organization name and optional India business/contact details. GSTIN, PAN, and PIN code formats are checked when provided. Other organization roles can review profile details but cannot change them.',
    to: '/organization/settings',
    link: 'Open organization settings',
  },
  {
    title: 'How do I add someone to my organization?',
    category: 'Workspace',
    content: 'Organization Admins can create an invitation from Member Invitations. Copy the generated link and send it directly to the invitee; LedgerGuard does not send invitation emails. Links expire after seven days and can be accepted once.',
    to: '/organization/team/invitations',
    link: 'Manage member invitations',
  },
  {
    title: 'Who can manage team membership?',
    category: 'Workspace',
    content: 'Organization members can view their organization directory. Only Organization Admins can change a member role or remove a member. At least one Organization Admin must remain in the organization.',
    to: '/organization/team',
    link: 'Open team members',
  },
]

export function HelpCenter() {
  const [search, setSearch] = useState('')
  const articles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return helpArticles
    return helpArticles.filter((article) =>
      `${article.title} ${article.category} ${article.content}`.toLocaleLowerCase().includes(query),
    )
  }, [search])

  return (
    <>
      <div className="page-heading">
        <div><span className="section-label">LEDGERGUARD HELP</span><h1>Help center</h1><p>Answers about workspace membership, billing ledger, resources, and analytics.</p></div>
      </div>
      <div className="analytics-toolbar help-search-toolbar">
        <div className="analytics-toolbar-title"><BookOpen size={16} /> Search help articles</div>
        <label className="platform-search" htmlFor="help-search"><Search size={15} /><input id="help-search" aria-label="Search help articles" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search a topic" /></label>
      </div>
      {articles.length === 0
        ? <div className="empty-state">No help articles match “{search}”. Try a different search.</div>
        : <div className="help-article-list">
          {articles.map((article) => (
            <details className="chart-panel help-article" key={article.title}>
              <summary><span><small>{article.category}</small><strong>{article.title}</strong></span></summary>
              <p>{article.content}</p>
              {article.to && article.link && <Link to={article.to}>{article.link}</Link>}
            </details>
          ))}
        </div>}
      <p className="help-support-note">Support ticket submission is not configured in this version; this page provides guidance for features currently available in LedgerGuard.</p>
    </>
  )
}
