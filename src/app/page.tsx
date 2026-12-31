'use client'
import { CreativeHistory } from './creative-history'
import { track, useSearchTracking } from './analytics'
import { flushSync } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Play,
  Star,
  Plus,
  Search,
  ArrowLeft,
  ArrowUpDown,
  LayoutGrid,
  Rows3,
  FileText,
  Menu,
  X,
  Check,
  ChevronDown,
  Pencil,
  FolderPlus,
  ArrowDownToLine,
  LoaderCircle,
  PanelLeft,
  Images,
  Monitor,
  SearchX,
  Sparkle,
} from 'lucide-react'
import { purposeLines, type Reference } from '@/lib/model'
import { DirectionFlow, Directions, ProjectDirection } from './directions'
import { SpinUp } from './spin-up'
import { PointOfView } from './point-of-view'
import { FlipCard } from './FlipCard'
import { ReferenceBack } from './reference-back'
import { ProjectFolders } from './project-folders'
import { AiTools } from './ai-tools'
import { AccountMenu } from './account-menu'
import { about } from './panel-about'
import { connectedAgents } from './agent-grants'
import { useAgents } from './use-agents'
import { AppIcon, type AppIconName } from './app-icon'
import { SidebarMenu } from './sidebar-menu'
import { SidebarProjects, useProjectsOpen } from './sidebar-projects'
import { SidebarResize, useSidebarWidth } from './sidebar-resize'
import { GooeyNav } from './GooeyNav'
import { studioEnabled } from '@/lib/features'
import { StudioProjects } from './studio-projects'
import { SavedBriefs, SavedBriefView } from './saved-briefs'
import type { BriefSummary, SavedBrief } from '@/lib/briefs'
import { GutCheck } from './gut-check'
import { GetStarted, SetupReminder, SidebarReplay, useSetupReplay } from './get-started'
import { setupProgress } from '@/lib/setup'
import { useSetup } from './use-setup'
import { Discover } from './discover'
import { currentSettings, resolveDirection, type Direction, type Settings } from '@/lib/directions'
import { digitalGuidelines, guidelines, printGuidelines, socialGuidelines } from '@/lib/brief'
import { ActionButton, Brand, Modal, Artwork, ProjectDot } from './shared'
import { AccountSettings, Avatar, useProfile } from './account'
import { Invitations, leaveGuest } from './guest'
import { AuthGate } from './auth'
import { api, cloud, message, type State } from './client'
import { Brief, Editor, EditProject, NewProject, type BriefChoices, type Draft } from './forms'
import { Connection, Consent } from './connection'
import { Helper, HelperSwitch, useHelperShown } from './helper'

type Panel =
  | 'gut'
  | 'manage'
  | 'upload'
  | 'edit'
  | 'project'
  | 'brief'
  | 'saved-brief'
  | 'connect'
  | 'settings'
  | 'menu'
const titles = {
  gut: 'Gut Check',
  upload: 'Add reference',
  edit: 'Reference details',
  project: 'New project',
  manage: 'Edit project',
  brief: 'Build a brief',
  'saved-brief': 'Saved brief',
  connect: 'Connect AI tools',
  settings: cloud ? 'Settings' : 'Workspace',
  menu: 'Navigation',
}
const lines: Partial<Record<Panel, string>> = { ...about, 'saved-brief': about.savedBrief }
const icons: Partial<Record<Panel, AppIconName>> = {
  gut: 'lemon',
  upload: 'add',
  edit: 'library',
  project: 'folder',
  manage: 'folder',
  brief: 'brief',
  'saved-brief': 'brief',
  connect: 'plug',
  settings: 'gear',
}
type View =
  'history' | 'pov' | 'guide' | 'directions' | 'discover' | 'all' | 'starred' | 'rules' | 'project'

const checks = [...guidelines, ...printGuidelines, ...socialGuidelines, ...digitalGuidelines]

// Keep portrait and landscape shots in the same row without cutting off their edges.
// Limit extreme aspect ratios so long pages and wide banners remain easy to open.
function previewSize(item: Reference) {
  const ratio = item.width / item.height
  return { '--ratio': Math.max(0.72, Math.min(1.85, ratio)) } as CSSProperties
}

export default function Page() {
  if (!cloud) return <Workspace user="local" />
  return (
    <AuthGate>
      {(email, authorization) =>
        authorization ? <Consent id={authorization} /> : <Workspace key={email} user={email} />
      }
    </AuthGate>
  )
}

function Workspace({ user }: { user: string }) {
  const guest = user === 'Guest'
  const account = useProfile(guest)
  const [helperShown, showHelper] = useHelperShown()
  const [flow, setFlow] = useState<{ tour: boolean; editing?: Direction }>()
  const [spinning, spinFrom] = useState<{ project: string }>()
  const [override, prefer] = useState('')
  const seen = 'slopless-guide-v1-' + user
  const [lib, save] = useState<State>(),
    [error, fail] = useState(''),
    [notice, say] = useState('')
  const setup = useSetup(lib?.setupScope ?? user)
  const [briefReference, setBriefReference] = useState<Reference>()
  const [briefChoices, setBriefChoices] = useState<BriefChoices>()
  const [selectedTab, switchTab] = useState<'references' | 'briefs' | 'studio'>('references')
  const tab = !studioEnabled && selectedTab === 'studio' ? 'references' : selectedTab
  const [openBrief, setOpenBrief] = useState<BriefSummary>()
  const [startingPoint, startFrom] = useState<SavedBrief>()
  const [poster, showPoster] = useState('')
  const [view, show] = useState<View>('all'),
    [project, choose] = useState(''),
    [query, search] = useState(''),
    [sort, order] = useState('Newest first'),
    [list, rows] = useState(false)
  const replay = useSetupReplay(view === 'guide')
  useSearchTracking(query, 'library')
  const backButton = useRef<HTMLButtonElement>(null)
  const collection = useRef<HTMLDivElement>(null)
  function switchLayout(next: boolean) {
    if (next === list) return
    const root = collection.current
    if (
      !root ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !root.getAnimations ||
      !Element.prototype.animate
    ) {
      rows(next)
      return
    }

    // Capture the current visual position even when reversing mid-transition.
    const thumbs = Array.from(root.querySelectorAll<HTMLElement>('.thumb, .folder-stack'))
    const before = thumbs.map((thumb) => thumb.getBoundingClientRect())
    root.getAnimations({ subtree: true }).forEach((animation) => {
      if (animation.id === 'reference-layout') animation.cancel()
    })
    flushSync(() => rows(next))
    const after = thumbs.map((thumb) => thumb.getBoundingClientRect())
    const onScreen = (box: DOMRect) => box.bottom > 0 && box.top < innerHeight
    thumbs.forEach((thumb, index) => {
      const from = before[index]
      const to = after[index]
      if (!to.width || !to.height || (!onScreen(from) && !onScreen(to))) return
      const dx = from.left - to.left + (from.width - to.width) / 2
      const dy = from.top - to.top + (from.height - to.height) / 2
      // Scale uniformly so portrait and landscape artwork never stretches.
      const image = thumb.querySelector('img')
      const ratio = image?.naturalWidth ? image.naturalWidth / image.naturalHeight : 1
      const fittedWidth = (box: DOMRect) => Math.min(box.width, box.height * ratio)
      const scale = fittedWidth(from) / fittedWidth(to)
      const transform = `translate(${dx}px, ${dy}px) scale(${scale})`
      thumb.animate([{ transform }, { transform: 'none' }], {
        id: 'reference-layout',
        duration: 310,
        easing: 'cubic-bezier(.22, 1, .36, 1)',
      })
      thumb
        .closest('article')
        ?.querySelectorAll('.caption, .tags, .favorite')
        .forEach((el) => {
          el.animate([{ opacity: 0 }, {}], {
            id: 'reference-layout',
            delay: 70,
            duration: 190,
            fill: 'backwards',
          })
        })
    })
  }
  const [projectsOpen, showProjects] = useProjectsOpen(user)
  const [sidebarWidth, resizeSidebar] = useSidebarWidth()
  const sidebar = useRef<HTMLElement>(null)
  const [hideSidebar, setHideSidebar] = useState(false)
  const railButton = useRef<HTMLButtonElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  function toggleSidebar(hidden: boolean) {
    setHideSidebar(hidden)
    requestAnimationFrame(() => (hidden ? expandButton : railButton).current?.focus())
  }
  const [panel, open] = useState<Panel>(),
    [selected, select] = useState<Reference>()
  const [draft, prepare] = useState<Draft>({
    note: '',
    source: '',
    project: '',
  })
  // Guests and local libraries have no agent sign-ins. The connect panel keeps its own list while open,
  // so closing it reloads this one.
  const signIns = !!cloud && !guest
  const agents = useAgents(signIns && panel !== 'connect')
  const [drag, over] = useState(false),
    [confirmClear, askClear] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const load = useCallback(async () => {
    try {
      const library: State = await api()
      save(library)
      fail('')
      const token = new URLSearchParams(location.hash.slice(1)).get('upload')
      const splash = new URLSearchParams(location.search).get('splash')
      if (
        !token &&
        (splash === 'classic' ||
          splash === 'transform' ||
          (!library.settings.revision && !localStorage.getItem(seen)))
      )
        setFlow({ tour: true })
      if (token) {
        setFlow(undefined)
        const invite = await api({ action: 'upload-info', token })
        prepare({ ...invite, token })
        open('upload')
      }
    } catch (e) {
      fail(message(e))
    }
  }, [seen])
  useEffect(() => {
    load()
    function refreshUpload() {
      if (location.hash.startsWith('#upload=')) load()
    }
    window.addEventListener('hashchange', refreshUpload)
    return () => window.removeEventListener('hashchange', refreshUpload)
  }, [load])
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => say(''), 2700)
    return () => clearTimeout(timeout)
  }, [notice])
  const current = project || lib?.projects[0] || ''
  function close() {
    prefer('')
    setBriefReference(undefined)
    setOpenBrief(undefined)
    startFrom(undefined)
    askClear(false)
    if (draft.token) history.replaceState(null, '', location.pathname)
    open(undefined)
    select(undefined)
    prepare({ project: '', note: '', source: '' })
  }
  function go(v: View, p = '', tab: 'references' | 'briefs' = 'references') {
    show(v)
    switchTab(tab)
    choose(p)
    search('')
    close()
    window.scrollTo(0, 0)
  }
  function openReference(r: Reference) {
    select(r)
    open('edit')
  }
  function add(files?: File[], source = '', title?: string) {
    prepare({ project: current, note: '', source, files, title, showSource: view === 'discover' })
    open(current ? 'upload' : 'project')
  }
  useEffect(() => {
    if (flow || spinning) return
    function key(e: KeyboardEvent) {
      if (
        !panel &&
        ((e.key === '/' &&
          !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName || '')) ||
          ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'))
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    function paste(e: ClipboardEvent) {
      if (!panel && e.clipboardData?.files.length) add(Array.from(e.clipboardData.files))
    }
    window.addEventListener('keydown', key)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('paste', paste)
    }
  })
  if (!lib)
    return (
      <div className="center">
        {error ? (
          <div className="stack">
            <p role="alert">{error}</p>
            <button className="btn" onClick={load}>
              Retry
            </button>
          </div>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </div>
    )
  const { references, projects } = lib
  function updateSettings(settings: Settings) {
    save((prev) => (prev ? { ...prev, settings } : prev))
  }
  function begin(tour: boolean, editing?: Direction) {
    close()
    setFlow({ tour, editing })
    window.scrollTo(0, 0)
  }
  function spin(project = '') {
    close()
    spinFrom({ project })
    window.scrollTo(0, 0)
  }
  function exitFlow() {
    localStorage.setItem(seen, 'yes')
    setFlow(undefined)
    window.scrollTo(0, 0)
  }
  const gut = (
    <GutCheck preview={lib.gutPreview} user={user} settings={lib.settings} save={updateSettings} />
  )
  const gutPanel = panel === 'gut' && (
    <Modal title={titles.gut} about={about.gut} icon={icons.gut} wide close={close}>
      {gut}
    </Modal>
  )
  if (flow)
    return (
      <>
        {gutPanel}
        <DirectionFlow
          library={lib}
          gutCheck={() => open('gut')}
          tour={flow.tour}
          onBrief={setup.onBrief}
          updateLibrary={save}
          editing={flow.editing}
          save={(settings) => {
            updateSettings(settings)
            if (!flow.tour) say('Directions saved')
          }}
          exit={exitFlow}
          connect={() => {
            exitFlow()
            open('connect')
          }}
        />
      </>
    )
  if (spinning)
    return (
      <SpinUp
        library={lib}
        project={spinning.project}
        updateLibrary={(change) => save((prev) => prev && change(prev))}
        exit={() => {
          spinFrom(undefined)
          window.scrollTo(0, 0)
        }}
        review={(draft, back) => (
          <DirectionFlow
            key={draft.id}
            library={lib}
            gutCheck={() => {}}
            tour={false}
            spun={{ draft, project: spinning.project, back }}
            onBrief={setup.onBrief}
            updateLibrary={save}
            save={(settings) => {
              updateSettings(settings)
              say('Profile saved')
            }}
            exit={() => {
              spinFrom(undefined)
              window.scrollTo(0, 0)
            }}
            connect={() => {}}
          />
        )}
      />
    )
  if (view === 'pov')
    return (
      <>
        {gutPanel}
        <PointOfView
          library={lib}
          author={account.profile?.display_name}
          id={poster}
          choose={showPoster}
          exit={() => go('directions')}
          browse={() => go('all')}
          gutCheck={() => open('gut')}
          edit={(d) => begin(false, d)}
        />
      </>
    )
  const progress = setupProgress(references, lib.settings, setup.previewed)
  const setupActions = [
    () => add(),
    () => begin(false, progress.direction),
    () => {
      setBriefReference(
        progress.personal.find((r) => r.project === project) ?? progress.personal[0],
      )
      open('brief')
    },
  ]
  const playing = replay.frame !== null && progress.next === -1
  const settingUp = !setup.dismissed && progress.next !== -1
  const reminder = playing || settingUp
  const title =
    view === 'history'
      ? 'Work'
      : view === 'guide'
        ? 'Get started'
        : view === 'directions' || view === 'rules'
          ? 'Directions'
          : view === 'discover'
            ? 'Discover'
            : view === 'project'
              ? project
              : 'Library'
  // Pages that share a sidebar row switch between their parts with these.
  const parts: [View, string, number][] | false =
    view === 'all' || view === 'starred'
      ? references.length > 0 && [
          ['all', 'All', references.length],
          ['starred', 'Starred', references.filter((r) => r.starred).length],
        ]
      : (view === 'directions' || view === 'rules') && [
          ['directions', 'Directions', lib.settings.directions.length],
          ['rules', 'Design checks', checks.length],
        ]
  const projectBriefs = view === 'project' ? lib.briefs?.filter((b) => b.project === project) : null
  const folders = view === 'all' && projects.length > 1 && !query.trim()
  const refs = references.filter((r) =>
    view === 'starred' ? r.starred : view === 'project' ? r.project === project : true,
  )
  const visible = refs
    .filter((r) =>
      query
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .every((t) =>
          [
            r.title,
            r.note,
            ...purposeLines(r.purpose),
            r.project,
            r.source,
            r.description,
            ...r.tags,
          ]
            .join(' ')
            .toLowerCase()
            .includes(t),
        ),
    )
    .sort((a, b) =>
      sort === 'Name A–Z'
        ? a.title.localeCompare(b.title)
        : sort === 'Oldest first'
          ? a.created.localeCompare(b.created)
          : b.created.localeCompare(a.created),
    )
  function done(refs: Reference[], result?: 'deleted' | 'partial') {
    const deleted = result === 'deleted'
    const ids = new Set(refs.map((r) => r.id))
    save((prev) => {
      if (!prev) return prev
      const rest = prev.references.filter((x) => !ids.has(x.id))
      const next = { ...prev, references: deleted ? rest : [...refs, ...rest] }
      return { ...next, settings: currentSettings(prev.settings, next) }
    })
    if (result === 'partial') return
    if (panel === 'upload' && (view !== 'guide' || draft.token)) {
      go('project', refs[0].project)
    } else close()
    say(
      deleted
        ? 'Reference deleted'
        : panel === 'edit'
          ? 'Changes saved'
          : refs.length > 1
            ? `${refs.length} references saved`
            : 'Reference saved',
    )
  }
  function updateBriefs(change: (briefs: BriefSummary[]) => BriefSummary[]) {
    save((prev) => prev && { ...prev, briefs: change(prev.briefs ?? []) })
  }
  async function star(r: Reference) {
    try {
      const updated = await api({ action: 'edit', id: r.id, changes: { starred: !r.starred } })
      if (updated.starred) track('reference_starred')
      save((prev) =>
        prev
          ? { ...prev, references: prev.references.map((x) => (x.id === updated.id ? updated : x)) }
          : prev,
      )
    } catch (e) {
      fail(message(e))
    }
  }
  const helperSwitch = <HelperSwitch shown={helperShown} onChange={showHelper} />
  const exportNotes = (
    <button
      className="btn"
      onClick={() => {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(
          new Blob([JSON.stringify({ projects, references, settings: lib.settings }, null, 2)], {
            type: 'application/json',
          }),
        )
        link.download = 'slopless-notes.json'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      }}
    >
      <ArrowDownToLine />
      Export notes and metadata
    </button>
  )
  const navigation = (
    <nav aria-label="Main">
      <SidebarMenu>
        <button
          aria-current={view === 'all' || view === 'starred' ? 'page' : undefined}
          onClick={() => go('all')}
        >
          <AppIcon name="library" />
          Library<span>{references.length}</span>
        </button>
        <button
          aria-current={view === 'discover' ? 'page' : undefined}
          onClick={() => go('discover')}
        >
          <AppIcon name="compass" />
          Discover
        </button>
        <button onClick={() => open('gut')}>
          <AppIcon name="lemon" />
          Gut Check
        </button>
        <button
          aria-current={view === 'directions' || view === 'rules' ? 'page' : undefined}
          onClick={() => go('directions')}
        >
          <AppIcon name="signpost" />
          Directions<span>{lib.settings.directions.length}</span>
        </button>
        {!guest && (
          <button
            aria-current={view === 'history' ? 'page' : undefined}
            onClick={() => go('history')}
          >
            <AppIcon name="history" />
            Work
          </button>
        )}
        <SidebarProjects
          open={projectsOpen}
          toggle={showProjects}
          create={() => open('project')}
          branches={
            projects.length
              ? projects.map((p, i) => ({
                  id: p,
                  label: p,
                  icon: <ProjectDot i={i} />,
                  count: references.filter((x) => x.project === p).length,
                  current: project === p,
                  select: () => go('project', p),
                }))
              : [
                  {
                    id: '',
                    label: 'Create a project',
                    icon: <AppIcon name="folder" />,
                    select: () => open('project'),
                  },
                ]
          }
        />
        {(settingUp || view === 'guide') && (
          <button
            className="guide-link"
            aria-current={view === 'guide' ? 'page' : undefined}
            onClick={() => go('guide')}
          >
            <AppIcon name="rocket" />
            Get started
          </button>
        )}
        {playing && <SidebarReplay replay={replay} />}
        {!setup.dismissed && view !== 'guide' && (
          <SetupReminder progress={progress} actions={setupActions} />
        )}
        {!signIns && (
          <div className="lower">
            <button onClick={() => open('connect')}>
              <AppIcon name="plug" />
              Connect AI tools{lib.keyActive && <i className="active-key" />}
            </button>
          </div>
        )}
      </SidebarMenu>
      {signIns && (
        <AiTools agents={agents} brief={() => open('brief')} manage={() => open('connect')} />
      )}
      <AccountMenu
        label={cloud ? 'Your account' : 'Workspace'}
        items={[
          {
            label: cloud ? 'Account settings' : 'Workspace settings',
            icon: 'gear',
            select: () => open('settings'),
          },
          { label: 'Get started', icon: 'rocket', select: () => go('guide') },
          { label: 'Replay the tour', icon: 'play', select: () => begin(true) },
        ]}
      >
        {cloud ? (
          <Avatar profile={account.profile} email={user} />
        ) : (
          <span className="avatar">
            <Monitor />
          </span>
        )}
        <b>
          {cloud
            ? guest
              ? 'Guest library'
              : account.profile?.display_name || 'My account'
            : 'Workspace'}
          <em>{guest ? 'Temporary access' : cloud ? user : 'On this device'}</em>
        </b>
      </AccountMenu>
    </nav>
  )
  return (
    <div
      className={hideSidebar ? 'shell focused' : 'shell'}
      style={
        { '--rail-width': sidebarWidth ? sidebarWidth + 'px' : undefined } as React.CSSProperties
      }
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          if (!panel) over(true)
        }
      }}
      onDrop={(e) => {
        e.preventDefault()
        over(false)
        if (!panel && e.dataTransfer.files.length) add(Array.from(e.dataTransfer.files))
      }}
    >
      {drag && (
        <div className="overlay" onDragLeave={() => over(false)}>
          Drop an image or short video to add it
        </div>
      )}
      <aside id="library-sidebar" ref={sidebar} data-setup={reminder || undefined}>
        <div className="rail-top">
          <Brand home={() => begin(true)} />
          <button
            className="icon"
            aria-label="Hide sidebar"
            title="Hide sidebar"
            aria-controls="library-sidebar"
            aria-expanded="true"
            ref={railButton}
            onClick={() => toggleSidebar(true)}
          >
            <PanelLeft />
          </button>
        </div>
        {navigation}
      </aside>
      <SidebarResize sidebar={sidebar} resize={resizeSidebar} />
      <div className="mobile">
        <Brand home={() => begin(true)} />
        <button className="icon" aria-label="Open navigation" onClick={() => open('menu')}>
          <Menu />
        </button>
      </div>
      <main>
        <header className="heading">
          <div className="page-title">
            {hideSidebar && (
              <button
                className="icon show-sidebar"
                aria-label="Show sidebar"
                title="Show sidebar"
                aria-controls="library-sidebar"
                aria-expanded="false"
                ref={expandButton}
                onClick={() => toggleSidebar(false)}
              >
                <PanelLeft />
              </button>
            )}
            {view === 'project' && (
              <button
                className="icon back-to-folders"
                ref={backButton}
                aria-label="Back to Library"
                title="Library"
                onClick={() => {
                  go('all')
                  requestAnimationFrame(() => {
                    const target =
                      document.getElementById(`project-folder-${projects.indexOf(project)}`) ??
                      input.current
                    target?.focus()
                  })
                }}
              >
                <ArrowLeft />
              </button>
            )}
            <h1>{title}</h1>
            {view === 'project' && (
              <button
                className="icon edit-project"
                title="Edit project"
                aria-label="Edit project"
                onClick={() => open('manage')}
              >
                <Pencil />
              </button>
            )}
          </div>
          {view === 'all' && (
            <button className="btn new-project" onClick={() => open('project')}>
              <FolderPlus /> New project
            </button>
          )}
          {view !== 'guide' && view !== 'history' && (
            <div className="actions">
              <button className="btn" onClick={() => open('brief')}>
                <FileText />
                Build brief
              </button>
              {view === 'directions' || view === 'rules' ? (
                <>
                  <button
                    className="btn"
                    disabled={lib.settings.directions.length >= 32}
                    onClick={() => begin(false)}
                  >
                    <Plus />
                    New direction
                  </button>
                  <ActionButton
                    disabled={lib.settings.directions.length >= 32}
                    onClick={() => spin()}
                  >
                    <Sparkle />
                    Spin up a profile
                  </ActionButton>
                </>
              ) : (
                <ActionButton onClick={() => add()}>
                  <Plus />
                  Add reference
                </ActionButton>
              )}
            </div>
          )}
        </header>
        {error && (
          <div className="line">
            <p role="alert">{error}</p>
            <button
              className="icon"
              aria-label="Dismiss error"
              onClick={() => {
                fail('')
                if (location.hash.startsWith('#upload='))
                  history.replaceState(null, '', location.pathname)
              }}
            >
              <X />
            </button>
          </div>
        )}
        {view === 'project' && (
          <div key={'settings:' + project} hidden={tab === 'studio'}>
            <ProjectDirection
              library={lib}
              project={project}
              spinUp={
                refs.length && lib.settings.directions.length < 32 ? () => spin(project) : undefined
              }
              save={(settings) => {
                updateSettings(settings)
                say('Design direction saved')
              }}
            />
          </div>
        )}
        {parts && (
          <GooeyNav key={title} className="page-tabs" label={title + ' views'} active={view}>
            {parts.map(([part, label, count]) => (
              <button key={part} aria-pressed={view === part} onClick={() => show(part)}>
                {label}
                <span>{count}</span>
              </button>
            ))}
          </GooeyNav>
        )}
        {projectBriefs && (
          <GooeyNav className="page-tabs" label="Project contents" active={tab}>
            <button aria-pressed={tab === 'references'} onClick={() => switchTab('references')}>
              References<span>{refs.length}</span>
            </button>
            <button aria-pressed={tab === 'briefs'} onClick={() => switchTab('briefs')}>
              Briefs<span>{projectBriefs.length}</span>
            </button>
            {studioEnabled && (
              <button aria-pressed={tab === 'studio'} onClick={() => switchTab('studio')}>
                Studio
              </button>
            )}
          </GooeyNav>
        )}
        {view === 'history' ? (
          <CreativeHistory projects={lib.projects} />
        ) : view === 'guide' ? (
          <GetStarted
            replay={replay}
            progress={progress}
            hidden={setup.dismissed}
            dismiss={setup.dismiss}
            actions={setupActions}
            avatar={!!account.profile?.avatar}
            account={() => open('settings')}
            gutSaved={!!lib.settings.gutCheck}
            gutCheck={() => open('gut')}
            directions={() => go('directions')}
            connect={() => open('connect')}
          />
        ) : view === 'directions' ? (
          <Directions
            library={lib}
            author={account.profile?.display_name}
            pointOfView={(id) => {
              showPoster(id)
              go('pov')
            }}
            gutCheck={() => open('gut')}
            edit={(d) => begin(false, d)}
            brief={(name) => {
              prefer(name)
              open('brief')
            }}
          />
        ) : view === 'discover' ? (
          <Discover
            references={lib.references}
            add={(file, source, title) => add(file ? [file] : undefined, source, title)}
          />
        ) : studioEnabled && projectBriefs && tab === 'studio' ? (
          <StudioProjects
            key={'studio:' + project}
            library={lib}
            briefs={projectBriefs}
            build={() => open('brief')}
          />
        ) : projectBriefs && tab === 'briefs' ? (
          <SavedBriefs
            briefs={projectBriefs}
            library={lib}
            open={(brief) => {
              setOpenBrief(brief)
              open('saved-brief')
            }}
            build={() => open('brief')}
          />
        ) : view === 'rules' ? (
          <div className="rules">
            <p>
              Each brief includes a short set of checks based on the task. Your project requirements
              and design system take priority.
            </p>
            {checks.map((g, i) => (
              <article key={g.name}>
                <small>{String(i + 1).padStart(2, '0')}</small>
                <div>
                  <h3>{g.name}</h3>
                  <p>{g.advice}</p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <>
            <div className="controls" hidden={!folders && !refs.length && !query}>
              <div className="search">
                <Search />
                <input
                  type="search"
                  ref={input}
                  aria-label="Search references"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Search references"
                />
                {query ? (
                  <button className="icon" aria-label="Clear search" onClick={() => search('')}>
                    <X />
                  </button>
                ) : (
                  <kbd>/</kbd>
                )}
              </div>
              <label className="sort" title={sort}>
                <ArrowUpDown />
                <span>{sort}</span>
                <ChevronDown />
                <select
                  aria-label="Sort references"
                  value={sort}
                  onChange={(e) => order(e.target.value)}
                >
                  <option>Newest first</option>
                  <option>Oldest first</option>
                  <option>Name A–Z</option>
                </select>
              </label>
              <GooeyNav className="toggle" label="Reference layout" active={list ? 'list' : 'grid'}>
                <button
                  className="icon"
                  title="Grid view"
                  aria-label="Grid view"
                  aria-pressed={!list}
                  onClick={() => switchLayout(false)}
                >
                  <LayoutGrid />
                </button>
                <button
                  className="icon"
                  title="List view"
                  aria-label="List view"
                  aria-pressed={list}
                  onClick={() => switchLayout(true)}
                >
                  <Rows3 />
                </button>
              </GooeyNav>
            </div>
            {folders ? (
              <ProjectFolders
                ref={collection}
                references={visible}
                projects={projects}
                alphabetical={sort === 'Name A–Z'}
                list={list}
                open={(name) => {
                  go('project', name)
                  requestAnimationFrame(() => backButton.current?.focus())
                }}
              />
            ) : (
              <div
                ref={collection}
                className={list ? 'collection list' : 'collection gallery library-grid'}
              >
                {visible.map((r) => (
                  <article key={r.id} style={list ? undefined : previewSize(r)}>
                    <FlipCard
                      label={r.title}
                      flat={list}
                      onFlatClick={() => openReference(r)}
                      front={
                        <>
                          <Artwork item={r} />
                          {r.clip && (
                            <span className="clip-tag">
                              <Play fill="currentColor" aria-hidden="true" />
                              {r.clip === 'gif' ? 'GIF' : 'Video'}
                            </span>
                          )}
                          {r.logo && !r.clip && <span className="clip-tag logo-tag">Logo</span>}
                        </>
                      }
                      back={<ReferenceBack item={r} open={() => openReference(r)} />}
                    />
                    <button
                      className="ref"
                      title={r.title}
                      aria-label={'Open ' + r.title}
                      onClick={() => openReference(r)}
                    >
                      <div className="caption">
                        <h3>{r.title}</h3>
                        <div className="metadata">
                          {project && r.note ? (
                            r.note
                          ) : (
                            <>
                              <ProjectDot i={projects.indexOf(r.project)} />
                              {r.project}
                            </>
                          )}
                        </div>
                      </div>
                      {list && <span className="tags">{r.tags.slice(0, 2).join(' · ')}</span>}
                    </button>
                    <button
                      aria-label={(r.starred ? 'Unstar ' : 'Star ') + r.title}
                      aria-pressed={r.starred}
                      className="icon favorite"
                      onClick={() => star(r)}
                    >
                      <Star fill={r.starred ? 'currentColor' : 'none'} />
                    </button>
                  </article>
                ))}
              </div>
            )}
            {!folders && !visible.length && (
              <div className="empty">
                {query ? <SearchX /> : view === 'starred' ? <Star /> : <Images />}
                <h2>
                  {query
                    ? 'No matches'
                    : view === 'starred'
                      ? 'No starred references'
                      : current
                        ? 'Add your first reference'
                        : 'Start your first collection'}
                </h2>
                <p>
                  {query
                    ? 'Try a title, tag or note.'
                    : view === 'starred'
                      ? 'Use the star beside a reference to save it here.'
                      : current
                        ? 'Drop an image or short video here, paste it or choose a file.'
                        : 'Create a project to keep your screenshots and notes together.'}
                </p>
                <button
                  className="btn"
                  onClick={() => (query ? search('') : view === 'starred' ? go('all') : add())}
                >
                  {query
                    ? 'Clear search'
                    : view === 'starred'
                      ? 'Browse all references'
                      : current
                        ? 'Choose a file'
                        : 'Create a project'}
                </button>
              </div>
            )}
          </>
        )}
      </main>
      {helperShown && <Helper view={view === 'history' ? 'all' : view} ai={lib.vision} />}
      {notice && (
        <div role="status" className="toast">
          <Check />
          {notice}
        </div>
      )}
      {panel && (
        <Modal
          key={panel}
          title={titles[panel]}
          about={lines[panel]}
          icon={icons[panel]}
          close={close}
          wide={panel === 'gut' || panel === 'upload' || panel === 'edit'}
        >
          {panel === 'gut' && gut}
          {panel === 'menu' && navigation}
          {guest && (panel === 'settings' || panel === 'connect') && (
            <div className="stack pad">
              <h3>Guest library</h3>
              <p>
                Guest access lasts until your invitation expires. MCP requires an account. Leaving
                this session will disconnect you from this library.
              </p>
              {panel === 'settings' && helperSwitch}
              {exportNotes}
              <button
                onClick={() => {
                  if (confirm('Leave this guest library? You won’t be able to reopen it.'))
                    leaveGuest().catch(() => say('Couldn’t leave. Try again.'))
                }}
              >
                Leave guest session
              </button>
            </div>
          )}
          {panel === 'settings' && cloud && !guest && (
            <AccountSettings
              account={account}
              email={user}
              onSaved={() => {
                close()
                say('Profile saved')
              }}
            >
              {helperSwitch}
              {exportNotes}
              <Invitations />
            </AccountSettings>
          )}
          {panel === 'settings' && !cloud && (
            <div className="pad stack">
              <h3>Local workspace</h3>
              <p>
                Your uploads and edits are saved on this Mac. You can browse sample designs in
                Discover.
              </p>
              <p className="helper">
                {lib.vision
                  ? 'OpenAI can describe an image when you choose it during upload or in the editor.'
                  : 'Local color analysis is active. Configure OPENAI_API_KEY to enable optional image descriptions.'}
              </p>
              {helperSwitch}
              {references.some((r) => r.example) &&
                (confirmClear ? (
                  <div className="stack">
                    <p>
                      This permanently removes the starter references, including your edits to them,
                      and any empty starter projects. Your own uploads stay in the library.
                    </p>
                    <div className="line">
                      <button className="btn" onClick={() => askClear(false)}>
                        Cancel
                      </button>
                      <button
                        className="btn primary danger-bg"
                        onClick={async () => {
                          try {
                            const refreshed = await api({ action: 'clear-examples' })
                            save({ ...lib, ...refreshed })
                            go('all')
                            say('Examples removed')
                          } catch (e) {
                            close()
                            fail(message(e))
                          }
                        }}
                      >
                        Remove examples
                      </button>
                    </div>
                  </div>
                ) : (
                  <button className="btn" onClick={() => askClear(true)}>
                    Clear starter examples
                  </button>
                ))}
              {exportNotes}
            </div>
          )}
          {panel === 'manage' && (
            <EditProject
              project={project}
              library={lib}
              close={close}
              done={({ cleanupPending, ...next }, name) => {
                save({ ...lib, ...next })
                if (name) go('project', name)
                else go('all')
                say(
                  cleanupPending
                    ? 'Project deleted. Image cleanup will retry on reload.'
                    : name
                      ? 'Project renamed'
                      : 'Project deleted',
                )
              }}
            />
          )}
          {panel === 'project' && (
            <NewProject
              done={(name) => {
                save({ ...lib, projects: [...projects, name] })
                showProjects(true)
                if (!current || draft.files?.length) {
                  if (view !== 'guide') {
                    choose(name)
                    show('project')
                  }
                  prepare({ ...draft, project: name })
                  open('upload')
                } else go('project', name)
              }}
            />
          )}
          {panel === 'brief' && (
            <Brief
              library={lib}
              start={briefReference?.project ?? project}
              initial={override}
              reference={briefReference}
              saved={briefChoices}
              from={startingPoint}
              onChoices={setBriefChoices}
              onBrief={setup.onBrief}
              onSaved={(brief) =>
                updateBriefs((all) =>
                  all.some((b) => b.id === brief.id)
                    ? all.map((b) => (b.id === brief.id ? brief : b))
                    : [brief, ...all],
                )
              }
              openProject={(name) => go('project', name, 'briefs')}
              agents={connectedAgents(
                agents.grants ?? [],
                agents.activity?.used,
                agents.activity?.briefs,
                agents.keys ?? [],
              ).map((agent) => agent.name)}
            />
          )}
          {panel === 'saved-brief' && openBrief && (
            <SavedBriefView
              summary={openBrief}
              library={lib}
              renamed={(title) => {
                setOpenBrief({ ...openBrief, title })
                updateBriefs((all) => all.map((b) => (b.id === openBrief.id ? { ...b, title } : b)))
              }}
              removed={() => {
                updateBriefs((all) => all.filter((b) => b.id !== openBrief.id))
                close()
                say('Brief deleted')
              }}
              reuse={(brief) => {
                startFrom(brief)
                open('brief')
              }}
            />
          )}
          {panel === 'connect' && !guest && (
            <Connection
              active={lib.keyActive}
              defaultName={resolveDirection(lib.settings, '').direction.name}
              setActive={(keyActive) => save({ ...lib, keyActive })}
            />
          )}
          {(panel === 'edit' || panel === 'upload') && (
            <Editor
              onProjectCreated={(name) =>
                save((prev) => prev && { ...prev, projects: [...prev.projects, name] })
              }
              draft={draft}
              item={selected}
              library={lib}
              done={done}
              described={(ref) => {
                select(ref)
                save(
                  (prev) =>
                    prev && {
                      ...prev,
                      references: prev.references.map((r) => (r.id === ref.id ? ref : r)),
                    },
                )
                say('Description added')
              }}
              close={close}
            />
          )}
        </Modal>
      )}
    </div>
  )
}
