import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { useLocation } from 'react-router-dom'
import { useBreakpointBand } from '../../hooks/useBreakpointBand'
import { HelpContext, type HelpContextValue, type HelpView } from './useHelp'

interface HelpState {
  pathname: string
  open: boolean
  selected: HelpView | null
}

/** The help panel's state, none of it in the address or stored (F047). Mounted by `Layout`. */
export function HelpProvider({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  // Below `lg` the panel blocks the page, so it is in the way once the user moves on.
  const blocking = useBreakpointBand() !== 'desktop'
  const [state, setState] = useState<HelpState>({ pathname, open: false, selected: null })
  if (state.pathname !== pathname) {
    setState({ pathname, open: state.open && !blocking, selected: null })
  }

  const trigger = useRef<HTMLElement | null>(null)
  const returnFocus = useRef(false)
  // In an effect, so it runs after the overlay's focus trap has let go. Not after a change of page.
  useEffect(() => {
    if (state.open || !returnFocus.current) return
    returnFocus.current = false
    trigger.current?.focus()
  }, [state.open])

  const value = useMemo<HelpContextValue>(
    () => ({
      open: state.open,
      selected: state.selected,
      openHelp: (element) => {
        trigger.current = element ?? null
        setState((previous) => ({ ...previous, open: true, selected: null }))
      },
      close: () => {
        returnFocus.current = true
        setState((previous) => ({ ...previous, open: false }))
      },
      select: (selected) => setState((previous) => ({ ...previous, selected })),
    }),
    [state.open, state.selected],
  )

  return <HelpContext value={value}>{children}</HelpContext>
}
