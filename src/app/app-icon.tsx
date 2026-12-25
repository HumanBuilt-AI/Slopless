import { LineIcon } from './line-icon'
import { PaperIcon, type PaperIconName } from './paper-icon'

export type AppIconName = PaperIconName

// Both icon sets have the same names. Change this to 'paper' to bring back the cut-paper icons.
const iconSet = 'line' as 'line' | 'paper'

export function AppIcon({ name }: { name: AppIconName }) {
  return iconSet === 'paper' ? <PaperIcon name={name} /> : <LineIcon name={name} />
}
