'use client'
import Link from 'next/link'
import type React from 'react'

// Kenworth-at-night look: black panel, red-backlit round gauges, red needles,
// green LCD windows, blue stereo display.

const RED = '#ff2d2d'
const clamp01 = (v: number) => Math.max(0, Math.min(1, isFinite(v) ? v : 0))

// ── Round gauge with red glowing bezel ────────────────────────────────────────
// Sweep of 270°, from lower-left (0) to lower-right (1), like a real dash gauge.
export function RoundGauge({ value, size = 'big', ticks = [0, 25, 50, 75, 100], label, lcd, sub }: {
  value: number; size?: 'big' | 'small'; ticks?: (number | string)[]; label: string; lcd?: string; sub?: string
}) {
  const v = clamp01(value)
  const big = size === 'big'
  const S = 120, c = 60, R = 54
  const START = 225, SWEEP = 270 // degrees, measured clockwise from 12 o'clock
  const at = (f: number, r: number) => {
    const a = ((START + SWEEP * f) % 360) * Math.PI / 180
    return [c + r * Math.sin(a), c - r * Math.cos(a)]
  }
  const n = ticks.length - 1
  const minor = n * 5
  const [nx, ny] = at(v, big ? 44 : 42)
  const [tx, ty] = at(v, -8)
  return (
    <div className="flex flex-col items-center min-w-0">
      <svg viewBox={`0 0 ${S} ${S}`} className={big ? 'w-full max-w-[170px]' : 'w-full max-w-[84px]'}>
        <defs>
          <radialGradient id="face" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#1a0606" />
            <stop offset="70%" stopColor="#070101" />
            <stop offset="100%" stopColor="#000" />
          </radialGradient>
        </defs>
        {/* glowing red bezel */}
        <circle cx={c} cy={c} r={R + 3} fill="none" stroke={RED} strokeWidth="2.5" opacity="0.9"
          style={{ filter: `drop-shadow(0 0 5px ${RED}) drop-shadow(0 0 10px rgba(255,0,0,0.6))` }} />
        <circle cx={c} cy={c} r={R} fill="url(#face)" />
        {/* minor + major ticks */}
        {Array.from({ length: minor + 1 }, (_, i) => {
          const f = i / minor, major = i % 5 === 0
          const [x0, y0] = at(f, R - 4), [x1, y1] = at(f, R - (major ? 12 : 8))
          return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#f5f5f5" strokeWidth={major ? 2 : 1} opacity={major ? 1 : 0.8} />
        })}
        {/* numbers */}
        {ticks.map((t, i) => {
          const [x, y] = at(i / n, R - (big ? 22 : 24))
          return <text key={i} x={x} y={y + (big ? 3.5 : 4)} textAnchor="middle" fontSize={big ? 10 : 12} fontWeight="700"
            fill="#f5f5f5" fontFamily="Arial, Helvetica, sans-serif">{t}</text>
        })}
        {/* label on the face */}
        {!big && <text x={c} y={c + 26} textAnchor="middle" fontSize="11" fontWeight="700" fill="#f5f5f5"
          fontFamily="Arial, Helvetica, sans-serif" letterSpacing="0.5">{label}</text>}
        {/* green LCD window */}
        {big && lcd && (
          <g>
            <rect x={c - 22} y={c + 29} width="44" height="18" rx="3" fill="#021a06" stroke="#0b3d12" />
            <text x={c} y={c + 42} textAnchor="middle" fontSize={lcd.length > 8 ? 9 : 11} fontWeight="700" fill="#4dff6a"
              fontFamily="ui-monospace, Menlo, monospace" style={{ filter: 'drop-shadow(0 0 3px #22ff44)' }}>{lcd}</text>
          </g>
        )}
        {/* red needle */}
        <line x1={tx} y1={ty} x2={nx} y2={ny} stroke={RED} strokeWidth={big ? 3.2 : 3.6} strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 3px ${RED})` }} />
        <circle cx={c} cy={c} r={big ? 7 : 8} fill="#120303" stroke={RED} strokeWidth="1.5" />
      </svg>
      {big && <p className="text-[10px] uppercase tracking-widest text-red-300/80 mt-1">{label}</p>}
      {sub && <p className={`font-mono font-bold text-zinc-100 leading-tight ${big ? 'text-sm' : 'text-[11px]'} whitespace-nowrap`}>{sub}</p>}
    </div>
  )
}

// ── Classic dashboard oil-pressure lamp (oil can with a drip) ─────────────────
export function OilCanIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 40" className={className} fill="currentColor" aria-label="Aceite">
      <path d="M44 15 L61 9 L62 12 L47 21 Z" />
      <path d="M14 14 H40 L47 21 L41 32 H14 Z" />
      <rect x="22" y="9" width="8" height="5" rx="1" />
      <rect x="19" y="7" width="14" height="3" rx="1.5" />
      <path d="M14 16 H8 A5 5 0 0 0 3 21 V26 H7 V21 A1 1 0 0 1 8 20 H14 Z" />
      <path d="M61 17 C61 17 58 21.5 58 23.5 A3 3 0 0 0 64 23.5 C64 21.5 61 17 61 17 Z" />
    </svg>
  )
}

// ── Telltale (warning light): just a glowing symbol, like a real dash ─────────
export type LightLevel = 'off' | 'amber' | 'red'
export function WarningLight({ icon, label, level, title, offColor }: { icon: React.ReactNode; label: string; level: LightLevel; title?: string; offColor?: string }) {
  const color = level === 'red' ? '#ff3b30' : level === 'amber' ? '#ffb000' : (offColor || '#3f3f46')
  return (
    <div className="flex flex-col items-center gap-0.5 min-w-0" title={title}>
      <div className={`h-8 flex items-center justify-center text-2xl ${level === 'red' ? 'animate-pulse' : ''}`}
        style={{ color, filter: level === 'off' ? (offColor ? `drop-shadow(0 0 5px ${offColor})` : 'grayscale(1) brightness(0.45)') : `drop-shadow(0 0 6px ${color})` }}>
        {icon}
      </div>
      <p className="text-[9px] uppercase tracking-wide truncate max-w-[64px]" style={{ color: level === 'off' ? (offColor || '#52525b') : color }}>{label}</p>
    </div>
  )
}

// ── Blue stereo-style display ─────────────────────────────────────────────────
function Stereo({ owed, unpaidCount }: { owed: string; unpaidCount: number }) {
  return (
    <Link href="/invoices" className="flex items-center gap-3 rounded-lg px-3 py-2 mb-4 border border-zinc-800 bg-gradient-to-b from-zinc-900 to-black active:opacity-80">
      {/* knob */}
      <div className="w-10 h-10 rounded-full flex-shrink-0 border-2 border-sky-400 bg-black"
        style={{ boxShadow: '0 0 8px #38bdf8, inset 0 0 6px #0ea5e9' }} />
      <div className="flex-1 min-w-0 rounded bg-[#030b14] border border-sky-900 px-2 py-1">
        <p className="text-[9px] uppercase tracking-[0.2em] text-sky-400/70">Te deben · {unpaidCount} sin pagar</p>
        <p className="font-mono text-xl font-bold tracking-wider text-sky-100 truncate"
          style={{ textShadow: '0 0 6px #38bdf8, 0 0 12px #0284c7' }}>{owed}</p>
      </div>
      <span className="text-sky-400 text-xl flex-shrink-0" style={{ textShadow: '0 0 6px #38bdf8' }}>›</span>
    </Link>
  )
}

// ── The whole instrument cluster ──────────────────────────────────────────────
export function TruckCluster(props: {
  owed: string; unpaidCount: number
  marginPct: number; collectedPct: number
  incomeMonth: string; expMonth: string; profitYear: string; profitYearNegative: boolean
  monthName: string; year: string; loadsMonth: number
  // 0 → 1 needle positions for the small gauges
  incomeMonthPct?: number; expMonthPct?: number; profitYearPct?: number
  lights: { icon: React.ReactNode; label: string; level: LightLevel; title?: string; offColor?: string }[]
}) {
  return (
    <div className="rounded-3xl p-4 mb-6 text-zinc-100 shadow-2xl border border-zinc-800"
      style={{ background: 'radial-gradient(ellipse at 50% 30%, #0c0c0c 0%, #050505 60%, #000 100%)' }}>

      {/* Warning lights */}
      <div className="flex justify-around mb-3">
        {props.lights.map((l, i) => <WarningLight key={i} {...l} />)}
      </div>

      {/* Stereo display */}
      <Stereo owed={props.owed} unpaidCount={props.unpaidCount} />

      {/* Two big gauges */}
      <div className="grid grid-cols-2 gap-4">
        <RoundGauge value={props.marginPct} label={`Margen ${props.monthName}`} lcd={`${Math.round(Math.max(0, props.marginPct) * 100)}%`} />
        <RoundGauge value={props.collectedPct} label="Cobrado" lcd={`${Math.round(props.collectedPct * 100)}%`} />
      </div>

      {/* Row of small gauges */}
      <div className="grid grid-cols-4 gap-2 mt-4">
        <RoundGauge size="small" value={props.incomeMonthPct ?? 0.5} ticks={['', '', '']} label="INGR" sub={props.incomeMonth} />
        <RoundGauge size="small" value={props.expMonthPct ?? 0} ticks={['', '', '']} label="GASTO" sub={props.expMonth} />
        <RoundGauge size="small" value={props.profitYearPct ?? 0.5} ticks={['', '', '']} label={props.year} sub={props.profitYear} />
        <RoundGauge size="small" value={Math.min(1, props.loadsMonth / 40)} ticks={['', '', '']} label="LOADS" sub={String(props.loadsMonth)} />
      </div>
      <div className="grid grid-cols-4 gap-2 mt-0.5 text-center">
        <p className="text-[9px] uppercase tracking-wide text-red-300/70">Ingresos {props.monthName}</p>
        <p className="text-[9px] uppercase tracking-wide text-red-300/70">Gastos {props.monthName}</p>
        <p className="text-[9px] uppercase tracking-wide text-red-300/70">Ganancia {props.year}</p>
        <p className="text-[9px] uppercase tracking-wide text-red-300/70">Loads {props.monthName}</p>
      </div>
    </div>
  )
}
