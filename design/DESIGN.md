# Rise Design System

> Warm, calm, reassuring — like a soft blanket at the end of the day. Rise is opened half-asleep at 23:40 and at 07:31: every screen must be legible in two seconds and leave you feeling looked after.

Tokens live in [`design-tokens.json`](design-tokens.json) (source of truth) and are mirrored in [`apps/mobile/src/theme/tokens.ts`](../apps/mobile/src/theme/tokens.ts). Components live in [`apps/mobile/src/components/ui`](../apps/mobile/src/components/ui). Screens never use raw hex values, font sizes or spacing numbers.

## Principles

1. **One focal point per screen.** On Home it is the wake-up time. Everything else is supporting detail.
2. **Explain, don't decorate.** Every number Rise shows can be traced to its source (event, route, routine, preference). Visual weight follows importance, not novelty.
3. **Accent is a signal.** Sage means *on track / active*; lavender means *night / sleep*. If everything is green, nothing is.
4. **Honest states.** A notification is never styled as a guaranteed alarm. Unknown, stale, failed and needs-permission states are first-class designs, not afterthoughts.
5. **Warmth over sterility.** Cream instead of white-grey, espresso instead of black, a serif for the moments that matter (times, greetings), soft shadows instead of hard lines, and words that sound like a kind friend ("Good evening", "You can rest easy").
6. **Quiet motion.** Motion confirms an action (≤320 ms); it never performs. Reduce Motion swaps movement for fades.

## Color

Two themes: **Linen** (light) and **Candlelight** (dark). Neutrals are warm in both; dark mode is warm charcoal, never blue-black.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | #FBF7F1 | #1A1715 | App background |
| `surface` | #FFFDF9 | #24201D | Cards, sheets, tab bar |
| `surfaceMuted` | #F4EEE5 | #2C2724 | Inset groups, skeletons, segmented track |
| `border` / `borderStrong` | #EEE6DB / #E1D6C8 | #37312C / #453E38 | Dividers, dark-mode card edges / inputs |
| `text` | #2E2924 | #F3ECE4 | Primary text (espresso / warm ivory) |
| `textSecondary` | #6F675F | #B3A99E | Secondary body text (AA) |
| `textTertiary` | #8E857B | #8C8379 | Large or non-essential text only |
| `accent` / `accentInk` / `accentSoft` | #8FA68E / #4F6B53 / #E8EEE2 | #A9BFA6 / #B5CBB1 / #263026 | Sage: on track, active, gentle prompts |
| `lavender` / `lavenderInk` / `lavenderSoft` | #C5BEDF / #6B5FA3 / #F0ECF6 | #BDB4E0 / #C3BBE6 / #2C2838 | Sleep, bedtime, night |
| `peach` / `peachInk` / `peachSoft` | #F2C9A5 / #9A5B2E / #FBEBDD | #E9B48A / #F0C29C / #3A2C22 | Sunrise: the wake-up hero and morning moments |
| `danger` / `warning` (+ `Soft`) | #B24A3E / #8A6420 | #E38375 / #E0B160 | Errors / attention |
| `inverse` / `onInverse` | #2E2924 / #FFFDF9 | #F3ECE4 / #1A1715 | Primary button |

**Accessibility.** Every text token passes WCAG AA on the surface it is used on: `textSecondary` 5.2:1 on `bg`, `accentInk` 5.5:1 on `bg` and 5.0:1 on `accentSoft`, `peachInk` 4.6:1 on `peachSoft`, `lavenderInk` 4.8:1 on `lavenderSoft`. `accent`, `peach` and `lavender` are fills only. `textTertiary` (3.4:1) is for large or non-essential text.

## Typography (Bricolage Grotesque + Nunito)

**Bricolage Grotesque** gives Rise its voice: the wake-up time, greetings and screen titles. It is a grotesque with a bit of quirk in its curves, so big numbers feel warm instead of clinical. **Nunito** carries everything you read: rounded terminals, open shapes, easy on half-asleep eyes.

| Style | Font | Size/LH | Notes |
|---|---|---|---|
| `display` | Bricolage Grotesque Bold | 72/78, −2.5 tracking | Wake time only. Tabular numerals. |
| `title1` | Bricolage Grotesque Bold | 32/37 | Greetings, screen titles |
| `title2` | Bricolage Grotesque SemiBold | 22/27 | Card times (bedtime, leave by) |
| `headline` | Nunito Bold | 17/22 | Row titles |
| `body` | Nunito Regular | 16/23 | Default |
| `callout` | Nunito Regular | 14/20 | Supporting text |
| `footnote` | Nunito Regular | 13/18 | Metadata, explanations |
| `caption` | Nunito SemiBold | 12/16 | Labels, pills |
| `section` | Nunito SemiBold | 15/20 | Section headings, sentence case (never shouty uppercase) |

## Sol, the mascot

Sol is a small sun who lives in the app (`apps/mobile/src/components/Sol.tsx`). Sol is built from plain views, with no images and no native modules, and is always decorative: the screen says the same thing in text.

| Mood | Looks | Where |
|---|---|---|
| `sleeping` | Closed eyes, a drifting "z", slow breathing | Home card before the alarm, empty states |
| `awake` | Open eyes that blink, rays turning slowly | Wake-up screen |
| `happy` | Smiling eyes, open grin | Onboarding, Home card after the wake time |

Rules: one Sol per screen, never on top of text, and motion stops when Reduce Motion is on. Sol speaks in the first person only in onboarding ("Hi, I'm Sol").

All text supports Dynamic Type (`allowFontScaling`, capped at 1.6× for `display` so the time never wraps).

## Space, shape, motion

- **Spacing:** 4-pt scale `0 4 8 12 16 20 24 32 40 56`. Screen gutter is 20. Card padding is 20. Sections breathe: 32 between them.
- **Radius:** `sm 10` (inputs), `md 16` (rows), `lg 22` (cards), `xl 30` (hero card), `pill` (buttons, pills). Corners are continuous on iOS. Nothing sharp.
- **Soft shadows over lines:** in light mode, white cards float on linen with a low, warm shadow (`shadow.soft`) and no outline. In dark mode, shadows are invisible, so cards use a hairline `border` instead. Tinted cards (sage, lavender, peach) need neither.
- **Touch:** minimum 44×44. Rows are at least 52 tall.
- **Motion:** `fast 120` (press feedback), `base 200` (state changes), `slow 320` (screen-level). The standard easing is `cubic-bezier(.2,0,0,1)`.
- **Haptics:** selection tick for steppers and toggles, success for "Plan confirmed", warning for failed scheduling. Never on scroll.

## Components

### Button
| Variant | Use when |
|---|---|
| `primary` (inverse fill) | The single main action on a screen ("Confirm tomorrow", "Continue") |
| `secondary` (surface + border) | Alternative actions |
| `ghost` | Tertiary, inline ("Skip for now") |
| `danger` | Destructive actions, always behind a confirmation |

Buttons are fully rounded pills. Sizes are `md` (54) and `sm` (40). States are default, pressed (opacity 0.85 plus 0.98 scale), disabled (40% opacity, not focusable as an action) and loading (spinner replaces the label; the width is kept and the button is disabled).
Accessibility: `role="button"`, the label equals the visible text, and `accessibilityState.busy` is set while loading.

### Card
A warm surface with `lg` radius, 20 padding and a soft shadow (light) or hairline border (dark). The `tone` prop (`default | accent | lavender | peach | warning | danger`) swaps the background for the matching `*Soft` token. The Home wake-up card uses `peach` with a decorative rising-sun glow. It is pressable when `onPress` is given, which adds a chevron affordance.

### ListRow
Title, optional subtitle, optional leading icon and an optional trailing value or control. Rows are at least 52 tall. Pressable rows show the pressed background `surfaceMuted`. They are grouped inside a `Card` with hairline dividers.

### Stepper (duration input)
It shows a value in minutes with − and + controls (step 5 by default, clamped between min and max). The value is formatted as "1 h 15 min". Accessibility: `role="adjustable"`, with `increment` and `decrement` actions, so VoiceOver swipe up and down works.

### TimeField
It shows an `HH:mm` value and opens the native time picker. The 24 h or 12 h format follows the device locale.

### StatusPill (alarm status)
| Status | Tone | Label |
|---|---|---|
| scheduled | accent | Alarm set |
| requires_confirmation | warning | Needs confirmation |
| requires_permission | warning | Permission needed |
| failed | danger | Not scheduled |
| disabled | neutral | Off |
| active | lavender | Ringing |
The colour is never the only signal: each pill has an icon glyph and a text label.

### Feedback
- **EmptyState:** title, one sentence and at most one action.
- **Banner:** inline, toned, with an optional action (e.g. "Calendar unreachable — showing last sync from 22:14. Retry").
- **Skeleton:** `surfaceMuted` blocks that match the final layout and gently pulse; static under Reduce Motion.

## Patterns

- **Wake hero** (Home): the label "Tomorrow", the `display` time, the alarm status pill and one sentence of reason ("Lecture at 09:00 · leave 08:15"). Tapping it opens the explanation.
- **Explanation timeline:** a vertical list of steps from the commitment back to the wake time. Each step shows −minutes, the resulting time and its source ("route estimate", "your default"). This is what makes Rise trustworthy.
- **Forms:** changes apply immediately, with no save button, except routine editing, which has explicit Save / Discard. Validation is inline and appears under the field.
- **Permissions:** an explanation card comes before any system prompt. A denied state keeps a path forward ("Open Settings").
- **Destructive actions:** a confirmation dialog whose verb repeats the action ("Delete routine").

## Do / Don't

| Do | Don't |
|---|---|
| Show where a number came from | Show a time without its basis |
| Use `accentInk` for green text | Put sage `#91A995` text on light backgrounds |
| Use one primary button per screen | Stack several filled buttons |
| Label notification-based alarms "Needs confirmation" | Call a notification an alarm |
| Use tabular numerals for times | Let times jitter as digits change |
