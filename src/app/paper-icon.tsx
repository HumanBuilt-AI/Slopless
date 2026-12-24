// Navigation icons built from stacked sheets of cut paper, each sheet with its own shadow.
// The pictures are 128px so they stay sharp at 32px on high-density screens.
export type PaperIconName =
  | 'library'
  | 'star'
  | 'compass'
  | 'lemon'
  | 'clapper'
  | 'signpost'
  | 'rules'
  | 'folder'
  | 'rocket'
  | 'play'
  | 'plug'

export function PaperIcon({ name }: { name: PaperIconName }) {
  return (
    <img
      className="paper-icon"
      src={`/paper/${name}.webp`}
      width={32}
      height={32}
      alt=""
      draggable={false}
    />
  )
}
