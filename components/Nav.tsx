'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { clsx } from 'clsx'
import { useEffect, useState } from 'react'
import { getBusiness, DEFAULT_BUSINESS } from '@/lib/settings'

const links = [
  { href: '/', label: 'Dashboard' },
  { href: '/invoices', label: 'Invoices' },
  { href: '/customers', label: 'Customers' },
  { href: '/expenses', label: 'Expenses' },
  { href: '/reports', label: 'Reports' },
  { href: '/settings', label: 'Settings' },
]

// Side view of a dump truck, used as faded art behind the menu
function DumpTruck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 110" className={className} fill="currentColor" aria-hidden="true">
      {/* dump bed, tilted up */}
      <path d="M20 58 L118 18 L132 52 L40 78 Z" />
      <path d="M22 60 L36 80 L44 78 L30 58 Z" opacity=".6" />
      {/* frame */}
      <rect x="18" y="74" width="190" height="9" rx="2" />
      {/* cab */}
      <path d="M150 74 V40 Q150 32 158 32 H190 Q198 32 202 40 L214 60 Q218 64 218 70 V74 Z" />
      <path d="M160 38 H188 L198 56 H160 Z" fill="#0e0e10" opacity=".9" />
      {/* stack */}
      <rect x="143" y="14" width="5" height="60" rx="2" />
      {/* wheels */}
      <circle cx="48" cy="88" r="14" /><circle cx="82" cy="88" r="14" /><circle cx="192" cy="88" r="14" />
      <circle cx="48" cy="88" r="5" fill="#0e0e10" /><circle cx="82" cy="88" r="5" fill="#0e0e10" /><circle cx="192" cy="88" r="5" fill="#0e0e10" />
    </svg>
  )
}

export default function Nav() {
  const path = usePathname()
  const [name, setName] = useState(DEFAULT_BUSINESS.name)
  useEffect(() => { getBusiness().then((b) => setName(b.name)) }, [])
  // The public invoice page is for customers — no app nav there
  if (path?.startsWith('/invoice/')) return null

  const current =
    links.find((l) => l.href === path)?.label ||
    (path?.startsWith('/update') ? 'Update' : path?.startsWith('/bols/new') ? 'New Invoice' : path?.startsWith('/bols') ? 'Invoice' : '')

  return (
    <nav className="relative overflow-hidden bg-[#0e0e10] text-white border-b border-[#ff3b30]/40">
      {/* Faded art: trucks + current page name */}
      <DumpTruck className="absolute -right-6 top-2 w-56 text-white/[0.06] pointer-events-none" />
      <DumpTruck className="absolute right-40 top-10 w-32 text-white/[0.04] -scale-x-100 pointer-events-none hidden sm:block" />
      {current && (
        <span className="absolute right-3 bottom-1 text-4xl sm:text-5xl font-black uppercase tracking-widest text-white/[0.08] pointer-events-none select-none whitespace-nowrap">
          {current}
        </span>
      )}

      <div className="relative max-w-5xl mx-auto px-4 pt-3 pb-3">
        <div className="flex items-center justify-between gap-3 mb-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full border-2 border-[#ff3b30] text-[#ff3b30] flex items-center justify-center shadow-[0_0_10px_rgba(255,59,48,.45)]">
              <DumpTruck className="w-6" />
            </span>
            <span>
              <span className="block font-bold text-lg tracking-[0.18em] uppercase leading-none">{name}</span>
              <span className="block h-0.5 w-16 bg-[#ff3b30] mt-1.5 shadow-[0_0_6px_#ff3b30]" />
            </span>
          </Link>
          <Link href="/bols/new" className="bg-[#ff3b30] hover:bg-red-500 text-white text-sm font-bold px-3 py-1.5 rounded-lg whitespace-nowrap">
            + Invoice
          </Link>
        </div>
        <div className="flex gap-1 flex-wrap">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={clsx(
                'px-3 py-1.5 rounded-md text-sm font-medium',
                path === l.href ? 'bg-[#ff3b30] text-white' : 'text-gray-300 hover:bg-white/10'
              )}
            >
              {l.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  )
}
