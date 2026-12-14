import { createContext, useContext } from 'react'
import type { TopicId } from '../../help/topics'

/** What the panel shows: a topic's article or the list of topics. */
export type HelpView = TopicId | 'index'

export interface HelpContextValue {
  open: boolean
  /** What was chosen in the panel; `null` follows the page. */
  selected: HelpView | null
  /** `trigger` gets the focus back when the panel is closed. */
  openHelp: (trigger?: HTMLElement) => void
  close: () => void
  select: (view: HelpView) => void
}

export const HelpContext = createContext<HelpContextValue | null>(null)

/** `null` outside the shell (onboarding, a page rendered on its own), where there is no help. */
export function useHelp(): HelpContextValue | null {
  return useContext(HelpContext)
}
