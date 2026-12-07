import { createContext } from 'react'

/** Where a page's help button goes when the phone's top bar names the page (`Layout` sets it);
 * `null` keeps it in the page's own header. */
export const TopBarSlotContext = createContext<HTMLElement | null>(null)
