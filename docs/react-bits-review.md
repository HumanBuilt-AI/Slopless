# Motion review for Slopless

I reviewed the library, reference details, upload, brief, direction editor, picker and Quick start in Chrome before exploring the [React Bits catalog](https://reactbits.dev/). I checked the library at 1440 and 390 pixels wide and exercised the main layouts from 320 to 1792 pixels.

The reference images already carry most of the visual weight. Their colors and framing matter when designers compare them. The slowly drifting background and the opening fan of artwork give the app movement before anyone interacts. The best opportunities are small cues that identify a control or explain a change of state.

## Included in this draft

| In Slopless | React Bits reference | Adaptation |
| --- | --- | --- |
| Primary actions such as Add reference and Save direction | [Specular Button](https://reactbits.dev/components/specular-button) | A two-pixel highlight follows the mouse on the rim of the frosted button. The label and button position stay fixed. The highlight fades during a press and is absent from destructive, disabled and touch controls. |
| Page background, switched off in `src/app/background.ts` | [Grainient](https://www.reactbits.dev/backgrounds/grainient) | The site is plain black for now. When switched on, a dimmed gradient from deep blue to teal drifts under a moving grain, at the demo's own settings. A passing mouse stirs it and a click turns it. Touch does neither. |
| Grid and list switch, Discover sources and Settings tabs | [Gooey Nav](https://www.reactbits.dev/components/gooey-nav) | The selected pill breaks into drops that pour into the new choice. Selection changes immediately. Labels invert as drops pass behind them. The resting pill keeps its shape and color. |
| Projects list in the sidebar and phone menu | [Branched Menu](https://www.reactbits.dev/micro/branched-menu) | Projects branch from a trunk under their heading, and an orange line traces to the open one. Project colors and counts stay. Phone rows are taller for touch. With reduced motion, the list folds and the line moves immediately. |

None of these add an animation package. The drops are adapted from React Bits and drawn on a small WebGL canvas that runs only while the pill is moving. Without WebGL, the pill glides instead. The background pauses in a hidden tab, and a plain CSS gradient replaces it without WebGL. With reduced motion, the backdrop stays still, the rim stays static and the pills change immediately. With reduced transparency, solid surfaces replace the glass primary fill.

## Other candidates

| Candidate | Decision |
| --- | --- |
| [Source Stack](https://reactbits.dev/micro/source-stack) | Revisit for a compact view of reference reports if they become visible in the app. The current brief has at most three references. Keeping all three reasons visible makes comparison easy. |
| [Blur Text](https://reactbits.dev/text-animations/blur-text) | The Quick start fan already introduces the page. Keep its heading sharp from the first frame. Avoid replaying reveals on project names as people navigate. |
| [Glare Hover](https://reactbits.dev/animations/glare-hover) | A sweep across an entire screenshot would alter the colors a designer is inspecting. Keep reflected light on controls. |
| [Glass Surface](https://reactbits.dev/components/glass-surface) | Reserve refraction for a future experiment on an isolated surface. Bending the imagery below the picker would interfere with reading and judging crops. |
| [Fade Content](https://reactbits.dev/animations/fade-content) | Keep search results and feedback visible immediately, even during fast filtering. |

## How to review

1. Move the mouse across Add reference. Check the rim, then activate the same button with the keyboard and dismiss the dialog with Escape.
2. Switch between grid and list by mouse and keyboard. The selected icon, focus and layout should agree. Inspect a portrait alongside a landscape image.
3. Turn on reduced motion and repeat. Turn on reduced transparency and check the buttons over both light and dark areas of the background.
4. At phone width, confirm the primary action remains visible, a selected reference can be removed from the tray and the gallery can scroll without hover effects.
