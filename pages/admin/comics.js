import { useMemo, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { isAuthenticated } from '@/lib/admin-auth'
import { comedians } from '@/data/comedians'
import { pastShowcases } from '@/data/bookings'

const DAY_MS = 86400000

// Gate on the server so the page (and its data) only renders for a logged-in admin.
export function getServerSideProps({ req }) {
  if (!isAuthenticated(req)) {
    return { redirect: { destination: '/admin', permanent: false } }
  }

  const datesByName = {}
  for (const { name } of comedians) datesByName[name] = []
  for (const show of pastShowcases) {
    for (const name of show.performers) (datesByName[name] ||= []).push(show.date)
  }

  const comics = Object.entries(datesByName).map(([name, dates]) => ({
    name,
    dates: dates.sort().reverse(),
  }))

  return { props: { comics, today: new Date().toISOString().slice(0, 10) } }
}

const toUTC = (iso) => Date.parse(`${iso}T00:00:00Z`)
const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY_MS)

function monthsBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return (by - ay) * 12 + (bm - am) - (bd < ad ? 1 : 0)
}

function formatAgo(date, today) {
  const days = daysBetween(date, today)
  if (days < 0) return 'upcoming'
  if (days < 45) return `${days} day${days === 1 ? '' : 's'} ago`
  const months = monthsBetween(date, today)
  const years = Math.floor(months / 12)
  const rem = months % 12
  if (!years) return `${months} mo ago`
  return `${years} yr${rem ? ` ${rem} mo` : ''} ago`
}

const formatDate = (iso) =>
  new Date(toUTC(iso)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

const SORTS = {
  longest: { label: 'Longest since last booked', fn: (a, b) => a.last.localeCompare(b.last) },
  recent: { label: 'Most recently booked', fn: (a, b) => b.last.localeCompare(a.last) },
  count: { label: 'Most bookings', fn: (a, b) => b.dates.length - a.dates.length || a.last.localeCompare(b.last) },
  name: { label: 'Name', fn: (a, b) => a.name.localeCompare(b.name) },
}

const MIN_MONTHS = [0, 3, 6, 9, 12, 18]

export default function ComicsPage({ comics, today }) {
  const [sort, setSort] = useState('longest')
  const [minMonths, setMinMonths] = useState(0)
  const [query, setQuery] = useState('')
  const [showUndated, setShowUndated] = useState(true)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return comics
      // Comics with no dates on record sort as if booked longest ago.
      .map(c => ({ ...c, last: c.dates[0] || '' }))
      .filter(c => !q || c.name.toLowerCase().includes(q))
      .filter(c => showUndated || c.last)
      .filter(c => !c.last || monthsBetween(c.last, today) >= minMonths)
      .sort(SORTS[sort].fn)
  }, [comics, today, sort, minMonths, query, showUndated])

  const select = 'border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-comedy-purple'

  return (
    <>
      <Head>
        <title>Comic Bookings - Admin - Tavi Comedy</title>
        <meta name="robots" content="noindex" />
      </Head>
      <main className="min-h-screen bg-gray-50">
        <div className="max-w-3xl mx-auto px-4 py-8">
          <div className="flex items-start justify-between mb-6 gap-3">
            <div>
              <h1 className="text-2xl font-bold">Comic Bookings</h1>
              <p className="text-sm text-gray-500 mt-1">
                {pastShowcases.length} showcases on record, {comics.length} comics
              </p>
            </div>
            <Link href="/admin" className="text-sm text-gray-500 hover:text-gray-700 shrink-0">
              Guest list
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-4">
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search"
              className={`${select} flex-1 min-w-[10rem]`}
            />
            <select value={sort} onChange={e => setSort(e.target.value)} className={select}>
              {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
            </select>
            <select value={minMonths} onChange={e => setMinMonths(Number(e.target.value))} className={select}>
              {MIN_MONTHS.map(m => (
                <option key={m} value={m}>{m ? `Not booked in ${m}+ months` : 'Any last booking'}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input type="checkbox" checked={showUndated} onChange={e => setShowUndated(e.target.checked)} />
              Include comics with no dates
            </label>
          </div>

          <p className="text-sm text-gray-500 mb-2">{rows.length} shown</p>

          <ul className="space-y-2">
            {rows.map(c => (
              <li key={c.name} className="bg-white rounded-lg border border-gray-200 px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{c.name}</span>
                  <span className="text-sm text-gray-500 shrink-0">
                    {c.last ? `Last: ${formatAgo(c.last, today)}` : 'No dates on record'}
                    {c.dates.length > 1 && ` · ${c.dates.length} shows`}
                  </span>
                </div>
                {c.dates.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {c.dates.map(d => (
                      <span key={d} className="text-xs bg-gray-100 text-gray-700 rounded px-2 py-1">
                        {formatDate(d)} <span className="text-gray-400">({formatAgo(d, today)})</span>
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </main>
    </>
  )
}
