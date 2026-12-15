'use client'
import { useCallback, useRef, useState } from 'react'

type Options = { okText?: string; cancelText?: string; danger?: boolean }

// In-page replacement for window.confirm(), which some browsers block or auto-cancel.
// Usage:  const [ask, confirmDialog] = useConfirm()
//         if (!(await ask('¿Borrar?', { danger: true }))) return
//         ...and render {confirmDialog} somewhere in the page.
export function useConfirm(): [(message: string, opts?: Options) => Promise<boolean>, React.ReactNode] {
  const [state, setState] = useState<{ message: string; opts: Options } | null>(null)
  const resolver = useRef<((ok: boolean) => void) | null>(null)

  const ask = useCallback((message: string, opts: Options = {}) => {
    resolver.current?.(false) // close any earlier, unanswered dialog
    setState({ message, opts })
    return new Promise<boolean>((resolve) => { resolver.current = resolve })
  }, [])

  function close(ok: boolean) {
    resolver.current?.(ok)
    resolver.current = null
    setState(null)
  }

  const dialog = state ? (
    <div className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center p-4" onClick={() => close(false)}>
      <div className="bg-white w-full max-w-sm rounded-2xl p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <p className="text-base text-gray-900 whitespace-pre-line mb-5">{state.message}</p>
        <div className="flex gap-2">
          <button onClick={() => close(false)} className="flex-1 border border-gray-300 rounded-lg py-2.5 text-sm font-medium">
            {state.opts.cancelText || 'Cancelar'}
          </button>
          <button onClick={() => close(true)} autoFocus
            className={`flex-1 rounded-lg py-2.5 text-sm font-semibold ${state.opts.danger ? 'bg-red-600 text-white' : 'bg-yellow-500 text-black'}`}>
            {state.opts.okText || 'Sí'}
          </button>
        </div>
      </div>
    </div>
  ) : null

  return [ask, dialog]
}
