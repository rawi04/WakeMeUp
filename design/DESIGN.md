# Rise Design System

> Calm, precise, quietly confident. Rise is opened half-asleep at 23:40 and at 07:31 — every screen must be legible in two seconds.

Tokens live in [`design-tokens.json`](design-tokens.json) (source of truth) and are mirrored in [`apps/mobile/src/theme/tokens.ts`](../apps/mobile/src/theme/tokens.ts). Components live in [`apps/mobile/src/components/ui`](../apps/mobile/src/components/ui). Screens never use raw hex values, font sizes or spacing numbers.

## Principles

1. **One focal point per screen.** On Home it is the wake-up time. Everything else is supporting detail.
2. **Explain, don't decorate.** Every number Rise shows can be traced to its source (event, route, routine, preference). Visual weight follows importance, not novelty.
3. **Accent is a signal.** Sage means *on track / active*; lavender means *night / sleep*. If everything is green, nothing is.
4. **Honest states.** A notification is never styled as a guaranteed alarm. Unknown, stale, failed and needs-permission states are first-class designs, not afterthoughts.
5. **Quiet motion.** Motion confirms an action (≤320 ms); it never performs. Reduce Motion swaps movement for fades.

## Color

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | #F8F8F6 | #171A19 | App background |
| `surface` | #FFFFFF | #1F2321 | Cards, sheets |
| `surfaceMuted` | #F0F1F0 | #262A28 | Inset groups, skeletons, segmented track |
| `border` / `borderStrong` | #E4E6E3 / #D5D8D4 | #2E3330 / #3A403C | 1 px card borders, dividers / inputs |
| `text` | #202321 | #ECEEEC | Primary text |
| `textSecondary` | #6E736F | #9BA19D | Secondary body text (AA) |
| `textTertiary` | #858A87 | #7C827E | Large or non-essential text only |
| `accent` | #91A995 | #A3BAA7 | Fills, progress, toggles, focus |
| `accentInk` | #55705A | #A3BAA7 | Accent-coloured **text and icons** |
| `lavender` / `lavenderInk` | #C5BEDF / #6B5FA3 | #B6AEDB | Sleep, bedtime, night briefing |
| `danger` / `warning` (+ `Soft`) | #B4483F / #8A6420 | #E07A70 / #D9A94F | Errors / attention |
| `inverse` / `onInverse` | #202321 / #FFF | #ECEEEC / #171A19 | Primary button |

**Accessibility decision.** The brand grey `#858A87` is 3.3:1 on `#F8F8F6` and sage `#91A995` is 2.4:1. Both fail WCAG AA for body text. They are kept for their intended roles (large or non-essential text; fills), and two "ink" tokens were added for text: `textSecondary #6E736F` (4.55:1) and `accentInk #55705A`. The primary button uses charcoal, not sage, so its label has 15.9:1 contrast.

## Typography (Inter)

| Style | Size/LH | Weight | Notes |
|---|---|---|---|
| `display` | 64/68 | SemiBold, −2 tracking | Wake time only. Tabular numerals. |
| `title1` | 28/34 | SemiBold | Screen titles |
| `title2` | 20/26 | SemiBold | Card titles, secondary times |
| `headline` | 16/22 | SemiBold | Row titles |
| `body` | 16/23 | Regular | Default |
| `callout` | 14/20 | Regular | Supporting text |
| `footnote` | 13/18 | Regular | Metadata, explanations |
| `caption` | 12/16 | Medium | Labels, pills |

All text supports Dynamic Type (`allowFontScaling`, capped at 1.6× for `display` so the time never wraps).

## Space, shape, motion

- **Spacing:** 4-pt scale `0 4 8 12 16 20 24 32 40 56`. Screen gutter is 20. Card padding is 16 to 20. Section gap is 32.
- **Radius:** `sm 8` (pills, inputs), `md 12` (rows, buttons), `lg 16` (cards), `xl 22` (hero card). Corners are continuous on iOS.
- **Borders over shadows:** cards use a 1 px `border` with no shadow. Elevation is reserved for sheets.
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

Sizes are `md` (50) and `sm` (38). States are default, pressed (opacity 0.85 plus 0.98 scale), disabled (40% opacity, not focusable as an action) and loading (spinner replaces the label; the width is kept and the button is disabled).
Accessibility: `role="button"`, the label equals the visible text, and `accessibilityState.busy` is set while loading.

### Card
A surface with a 1 px border, `lg` radius and 16 to 20 padding. The `tone` prop (`default | accent | lavender | warning | danger`) only changes the background to the matching `*Soft` token. It is pressable when `onPress` is given, which adds a chevron affordance.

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
