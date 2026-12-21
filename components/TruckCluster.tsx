'use client'
import Link from 'next/link'
import type React from 'react'

// ── Needle gauge (semicircle, 0 → 1) ──────────────────────────────────────────
export function Gauge({ value, label, readout, zones = 'good-high' }: {
  value: number; label: string; readout: string; zones?: 'good-high'
}) {
  const v = Math.max(0, Math.min(1, isFinite(value) ? value : 0))
  const cx = 60, cy = 60, r = 46
  const pt = (f: number, rad = r) => {
    const a = Math.PI * (1 - f)
    return [cx + rad * Math.cos(a), cy - rad * Math.sin(a)]
  }
  const arc = (f0: number, f1: number) => {
    const [x0, y0] = pt(f0), [x1, y1] = pt(f1)
    return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`
  }
  const [nx, ny] = pt(v, r - 8)
  const needleColor = v < 0.33 ? '#ef4444' : v < 0.66 ? '#f59e0b' : '#22c55e'
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 120 72" className="w-full max-w-[150px]">
        {/* red / amber / green zones */}
        <path d={arc(0, 0.33)} stroke="#7f1d1d" strokeWidth="7" fill="none" />
        <path d={arc(0.335, 0.66)} stroke="#78350f" strokeWidth="7" fill="none" />
        <path d={arc(0.665, 1)} stroke="#14532d" strokeWidth="7" fill="none" />
        {/* lit portion */}
        {v > 0.005 && <path d={arc(0, v)} stroke={needleColor} strokeWidth="7" fill="none" strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 3px ${needleColor})` }} />}
        {/* ticks */}
        {Array.from({ length: 11 }, (_, i) => {
          const [x0, y0] = pt(i / 10, r - 7), [x1, y1] = pt(i / 10, r - (i % 5 === 0 ? 14 : 11))
          return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#a1a1aa" strokeWidth={i % 5 === 0 ? 1.6 : 0.8} />
        })}
        {/* needle */}
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#f4f4f5" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="4.5" fill="#27272a" stroke="#f4f4f5" strokeWidth="1.5" />
      </svg>
      <p className="font-mono text-lg font-bold text-zinc-100 -mt-1 leading-none">{readout}</p>
      <p className="text-[10px] uppercase tracking-widest text-zinc-400 mt-1">{label}</p>
    </div>
  )
}

// ── Warning light ─────────────────────────────────────────────────────────────
export type LightLevel = 'off' | 'amber' | 'red'
// Classic dashboard oil-pressure lamp (oil can with a drip)
export function OilCanIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 40" className={className} fill="currentColor" aria-label="Aceite">
      {/* spout */}
      <path d="M44 15 L61 9 L62 12 L47 21 Z" />
      {/* body */}
      <path d="M14 14 H40 L47 21 L41 32 H14 Z" />
      {/* cap */}
      <rect x="22" y="9" width="8" height="5" rx="1" />
      <rect x="19" y="7" width="14" height="3" rx="1.5" />
      {/* handle */}
      <path d="M14 16 H8 A5 5 0 0 0 3 21 V26 H7 V21 A1 1 0 0 1 8 20 H14 Z" />
      {/* drip */}
      <path d="M61 17 C61 17 58 21.5 58 23.5 A3 3 0 0 0 64 23.5 C64 21.5 61 17 61 17 Z" />
    </svg>
  )
}

export function WarningLight({ icon, label, level, title }: { icon: React.ReactNode; label: string; level: LightLevel; title?: string }) {
  const style =
    level === 'red' ? 'bg-red-600/90 shadow-[0_0_12px_rgba(239,68,68,0.9)] animate-pulse' :
    level === 'amber' ? 'bg-amber-500/90 shadow-[0_0_10px_rgba(245,158,11,0.8)]' :
    'bg-zinc-800 opacity-40 grayscale'
  return (
    <div className="flex flex-col items-center gap-1 min-w-0" title={title}>
      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl ${style}`}>{icon}</div>
      <p className={`text-[9px] uppercase tracking-wide truncate max-w-[64px] ${level === 'off' ? 'text-zinc-500' : 'text-zinc-200'}`}>{label}</p>
    </div>
  )
}

// ── Odometer digits ───────────────────────────────────────────────────────────
export function Odometer({ value, digits = 4 }: { value: number; digits?: number }) {
  const s = String(Math.max(0, Math.round(value))).padStart(digits, '0')
  return (
    <div className="flex gap-0.5">
      {s.split('').map((d, i) => (
        <span key={i} className="w-5 h-7 flex items-center justify-center bg-zinc-950 border border-zinc-700 rounded-sm font-mono text-base font-bold text-zinc-100 shadow-inner">{d}</span>
      ))}
    </div>
  )
}

// ── Digital readout (amber LCD) ───────────────────────────────────────────────
export function Lcd({ label, value, tone = 'amber' }: { label: string; value: string; tone?: 'amber' | 'green' | 'red' }) {
  const color = tone === 'green' ? 'text-green-400' : tone === 'red' ? 'text-red-400' : 'text-amber-400'
  return (
    <div className="bg-black/60 border border-zinc-800 rounded-md px-2 py-1.5 min-w-0">
      <p className="text-[9px] uppercase tracking-widest text-zinc-500 truncate">{label}</p>
      <p className={`font-mono ${value.length > 10 ? 'text-[11px]' : 'text-sm'} font-bold ${color} whitespace-nowrap`} style={{ textShadow: '0 0 6px currentColor' }}>{value}</p>
    </div>
  )
}

// ── The whole instrument cluster ──────────────────────────────────────────────
export function TruckCluster(props: {
  owed: string; unpaidCount: number
  marginPct: number; collectedPct: number
  incomeMonth: string; expMonth: string; profitYear: string; profitYearNegative: boolean
  monthName: string; year: string; loadsMonth: number
  lights: { icon: React.ReactNode; label: string; level: LightLevel; title?: string }[]
}) {
  return (
    <div className="rounded-3xl p-4 mb-6 text-zinc-100 shadow-xl border-4 border-zinc-700"
      style={{ background: 'radial-gradient(ellipse at 50% 0%, #3f3f46 0%, #18181b 55%, #09090b 100%)' }}>

      {/* Warning lights */}
      <div className="flex justify-around mb-4">
        {props.lights.map((l, i) => <WarningLight key={i} {...l} />)}
      </div>

      {/* Gauges + center LCD */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <Gauge value={props.marginPct} label={`Margen ${props.monthName}`} readout={`${Math.round(Math.max(0, props.marginPct) * 100)}%`} />
        <Link href="/invoices" className="flex flex-col items-center bg-black/70 border border-amber-900/60 rounded-xl px-3 py-2 hover:border-amber-600">
          <p className="text-[9px] uppercase tracking-widest text-amber-200/70">Te deben</p>
          <p className="font-mono text-xl font-bold text-amber-400 leading-tight" style={{ textShadow: '0 0 8px rgba(251,191,36,0.8)' }}>{props.owed}</p>
          <p className="text-[9px] text-amber-200/60">{props.unpaidCount} sin pagar ›</p>
        </Link>
        <Gauge value={props.collectedPct} label="Cobrado" readout={`${Math.round(props.collectedPct * 100)}%`} />
      </div>

      {/* Digital readouts + odometer */}
      <div className="grid grid-cols-3 gap-1.5 mt-4">
        <Lcd label={`Ingresos ${props.monthName}`} value={props.incomeMonth} tone="green" />
        <Lcd label={`Gastos ${props.monthName}`} value={props.expMonth} tone="red" />
        <Lcd label={`Ganancia ${props.year}`} value={props.profitYear} tone={props.profitYearNegative ? 'red' : 'green'} />
      </div>
      <div className="flex items-center justify-center gap-2 mt-3">
        <p className="text-[10px] uppercase tracking-widest text-zinc-400">Loads {props.monthName}</p>
        <Odometer value={props.loadsMonth} />
      </div>
    </div>
  )
}
