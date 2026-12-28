// Navigation and panel icons built from stacked sheets of cut paper, each sheet with its own shadow.
// The pictures are 128px so they stay sharp at up to 40px on high-density screens.
export type PaperIconName =
  | 'library'
  | 'star'
  | 'compass'
  | 'lemon'
  | 'clapper'
  | 'signpost'
  | 'rules'
  | 'history'
  | 'folder'
  | 'rocket'
  | 'play'
  | 'plug'
  | 'add'
  | 'brief'
  | 'gear'

export function PaperIcon({ name }: { name: PaperIconName }) {
  return (
    <img
      className="paper-icon"
      src={`/paper/${name}.webp`}
      width={30}
      height={30}
      alt=""
      draggable={false}
    />
  )
}
