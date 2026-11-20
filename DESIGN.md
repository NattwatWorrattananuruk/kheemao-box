---
name: KheeMao Box
description: Tonight dashboard for a breath-checked key locker, built as event wristbands.
colors:
  ground: "#121318"
  panel: "#1a1c23"
  line: "#2a2d36"
  line-strong: "#3a3d48"
  tyvek: "#f1efe8"
  tyvek-ink: "#121318"
  tyvek-mute: "#5d5a52"
  tab-rule: "#b9b6ac"
  mute: "#8b8f9c"
  violet: "#6141ec"
  violet-ink: "#a08cff"
  clear: "#2fbf71"
  wait: "#f2a93b"
  over: "#e5484d"
  spent: "#3a3c44"
  spent-run: "#5b5e68"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.01em"
  verdict:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "46px"
    fontWeight: 700
    lineHeight: 1
  band-label:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
  section:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    letterSpacing: "0.12em"
  data:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 500
rounded:
  band: "6px"
  control: "8px"
  slot: "12px"
  panel: "14px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "22px"
  lg: "28px"
components:
  button-primary:
    backgroundColor: "{colors.violet}"
    textColor: "{colors.tyvek}"
    rounded: "{rounded.control}"
    height: "36px"
    padding: "0 14px"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.tyvek}"
    rounded: "{rounded.control}"
    height: "36px"
  wristband:
    backgroundColor: "{colors.tyvek}"
    textColor: "{colors.tyvek-ink}"
    rounded: "{rounded.band}"
    height: "38px"
  slot-held:
    backgroundColor: "rgba(97, 65, 236, 0.14)"
    textColor: "{colors.tyvek}"
    rounded: "{rounded.slot}"
---

# Design System: KheeMao Box

## Overview

An operator dashboard for a bar counter at night. Each guest is an **event wristband**: a tyvek strip on a now → +120 min scale whose coloured run is exactly the time until they are under the release limit. The look is dark and calm so the bands and the verdict carry the room. It is used on a laptop or tablet in dim light, and it has to read clearly from across a table during the course demo.

## Colors

### Primary
- **Violet** `#6141ec`: the rail, the primary action, held-slot tint. It is darker than the first sketch's `#6d4cff` so tyvek text on it passes 4.5:1. **Violet ink** `#a08cff` is the readable violet for lines and focus rings on the dark ground.

### State inks
- **Clear** `#2fbf71`: under the limit, latch open, healthy node.
- **Wait** `#f2a93b`: clear within an hour, simulated (SIM) or sample markers, "blow again".
- **Over** `#e5484d`: over the limit, more than an hour to clear, offline node.

### Neutral
- Ground `#121318`, panel `#1a1c23`, hairlines `#2a2d36` / `#3a3d48`, mute text `#8b8f9c`.
- Tyvek `#f1efe8` is the wristband material and the primary text colour. Collected guests turn to spent grey `#3a3c44`.

### Named Rules
- **State colour lives on the band run, the slot caption and the verdict word only.** Panels and chrome stay neutral.
- **Everything simulated says so.** SIM tags, the "Sample data from the simulator" badge and "sample values" headings show whenever `source === 'mock'`.

## Typography

Barlow Condensed is for things a person reads from a distance: the page title, tag names, band labels and the verdict. Barlow is for UI and prose. JetBrains Mono is only for measurements, tags, latency and percentages, always with tabular numerals.

### Hierarchy
- Verdict 46px / 700 condensed. Page title 34px / 700 condensed. Tag name 22px condensed. Band label 17px condensed.
- Section headings are 13px, 700 weight, uppercase with 0.12em tracking, and have the meta text inline beside them. There are no eyebrows.

## Layout

On desktop: a 76px violet rail, then the main column (simulator bar, breath-port panel, wristband roster), then a 340px side column (locker 2×2, nodes, metrics). Below 1240px the side column moves under the main column as three columns. Below 900px the breath panel stacks. Below 680px the rail becomes a sticky top bar and the roster moves above the breath panel, so the bands are in the first viewport.

## Elevation & Depth

The layout is flat. Elevation comes from a 1px border or a tint, never from a shadow. The one ring is a 2px clear-green outline on a band whose latch is open.

## Shapes

Bands are 6px rounded on the left only; the tear tab on the right is square, behind a 2px dashed rule. Controls are 8px, slots 12px, and the breath panel is 14px.

## Components

### Buttons
Primary is violet, 700 weight, with a leading Lucide icon. Secondary is panel-coloured with a strong hairline. The speed control is a segmented mono switch; the pressed state is tyvek on ink.

### Wristband (signature)
Grid: 200px for the identity (tag in condensed, slot and current ‰ in mono), then the strip. The run's width is `min(minutes, 120) / 120`, and its label sits inside when the run covers more than 42% of the strip, otherwise after it. States: over, soon, clear (6px green stub), unread (no run), open (green ring plus countdown), collected (spent grey, tab hidden).

### Breath-port panel
There are three SVG traces (MQ-3 ‰ with a dashed release limit, humidity, mic level), and a violet tint shades the samples taken while air was moving. The verdict column shows one word, one sentence of reason and action, and the top three classifier confidences.

### Navigation
The rail holds Lucide icons on 44px tiles. The active tile is tyvek with a violet icon.

## Do's and Don'ts

### Do:
- **Do** show time-to-clear as band length, computed from the cloud record's `bac`, `measured_at` and the elimination rate.
- **Do** label every simulated or sample number next to where it appears.
- **Do** keep motion to the verdict "print" (clip-path wipe and blur, 520ms ease-out) and the band width easing.

### Don't:
- **Don't** add KPI card rows or hero metrics; metrics are a ruled list in the side column.
- **Don't** pulse status dots; the live line states the packet age in words.
- **Don't** use state colours for decoration.
