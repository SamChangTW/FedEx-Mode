# Design System: FedEx Commercial Invoice v3 — Ops
**Project ID:** 4500581439297923640

## 1. Visual Theme & Atmosphere
Precision mobile logistics tool in the unified **FedEx Ops** visual family (matching sister app AS Parcel Navigator). Crafted for couriers and shippers capturing FedEx air waybills, verifying commercial invoice fields, and exporting print-ready PDF invoices on the move. Utilitarian, disciplined, high-legibility Swiss industrial layout—crisp monochrome SVG line icons, zero emoji chrome, clear 3-step visual rhythm, and instant toggling between dark loading-dock mode and outdoor daylight high-contrast mode.

## 2. Color Palette & Roles

### Primary Mode: Slate Charcoal Dark (Default)
* **Deep Slate Charcoal (`#111113`)**: Primary canvas background.
* **Obsidian Zinc (`#18181B`)**: Sticky top header, step indicator strip, and recessed preview containers.
* **Elevated Graphite (`#1E1E22`)**: Primary step cards (`1. Capture & OCR`, `2. Invoice Fields`, `3. Export & Share`).
* **Deep Pitch (`#141416`)**: Form inputs, textareas, camera capture dropzone, and collapsible Gemini API key drawer.
* **Warm Brass Amber (`#D4A853`)**: Primary call-to-action buttons (with Deep Slate Charcoal `#111113` ink), active step markers, left card accent bars, and focus rings.
* **Soft Gold (`#E8C573`)**: Status highlights, Gemini Vision active badge, sender preset tags, and secondary interactive links.
* **Warm Ivory (`#F0EDE8`)**: Primary headings, field values, and card titles (14.5:1 contrast).
* **Stone Mist (`#C4BFB6`)**: Form field labels, helper notes, and secondary button text (9.3:1 contrast).
* **Slate Ash (`#928D85`)**: Subtitles, timestamps, and placeholder guidance (5.1:1 WCAG AA+).
* **Emerald Signal (`#5CB97E`)**: OCR success states, draft saved indicator, and PDF export completion.
* **Coral Alert (`#F08A8A`)**: Required field indicators, validation alerts, and clear/destructive actions.
* **Hairline Glass (`rgba(255, 255, 255, 0.08)`)**: Crisp 1px card and input dividers.

### Secondary Mode: Outdoor Daylight High-Contrast
* **Warm Alabaster (`#F5F3EE`)**: Sun-readable outer canvas.
* **Crisp White (`#FFFFFF`)**: Elevated cards bordered by Stone Hairline (`#D6D1C7`).
* **Deep Obsidian (`#141416`)**: High-contrast headings and input text (18.4:1 contrast).
* **Deep Burnished Gold (`#85590A`)**: Accent badges, links, and active status text on white cards (6.3:1 contrast).
* **Warm Brass Amber (`#D4A853`)**: Preserved for primary CTA buttons with `#111113` ink for family brand continuity.
* **Forest Signal (`#1E7442`)** & **Crimson Alert (`#B42318`)**: Daylight-legible status and error accents.

## 3. Typography Rules
* **Font Family**: `'Noto Sans TC'`, `'Inter'`, `system-ui`, `sans-serif`, with `font-variant-numeric: tabular-nums` for AWB tracking numbers, dates, weights, piece counts, and USD customs values.
* **Step Card Headings**: Bold (`700`), `0.98rem`, prefixed with a numbered pill badge and Warm Brass Amber accent bar.
* **Form Labels**: Semi-bold (`600`), `0.78rem`, clear contrast with crimson/coral asterisk for required fields (`AWB`, `Sender`, `Recipient`, `Description`).
* **Form Inputs**: `1rem` (`16px`) minimum font size to prevent iOS Safari focus zoom, comfortable `46px` input height.

## 4. Component Stylings
* **Icons**: Clean `1.75px` stroke monochrome SVG line icons throughout—never emoji—for camera, photo gallery, sparkles/AI settings, save preset, PDF document, share sheet, and sun/moon theme toggle.
* **Sticky Header**: Left side has a compact amber-tinted invoice mark icon, title "商業發票 OCR", and auto-injected version subtitle; right side has a compact tactile theme toggle pill ("暗黑 / 日光").
* **Gemini Mode Bar**: Clean inline bar inside Step 1 showing current mode pill ("Gemini 3.8 Vision" or "本地離線 OCR") and expandable settings drawer for local BYOK API key management with a subtle privacy notice.
* **Camera Capture Dropzone**: Tactile dashed-amber dropzone ("拍攝提單／發票標籤") paired with a subtle "從相簿選取" secondary action and a collapsible captured-photo reference preview so users can verify AWB and address side-by-side.
* **Sender Preset Strip**: Compact action strip at the top of Step 2 allowing one-tap "套用常用寄件人" or "存為常用寄件人", plus a quiet "草稿已自動保存" indicator.
* **Structured 2-Column Field Grid**: Responsive grid pairing related metadata (`AWB + 發票日期`, `國家 + 郵遞區號`, `金額 USD + 重量 + 件數`) while keeping Sender, Recipient, Addresses, and Goods Description full-width.
* **Export & Share Action Bar**: Primary Warm Brass Amber button "生成商業發票 PDF" paired with a secondary "分享 PDF" button (Web Share API) and compact template toggle ("使用 FedEx 官方版型背景疊字").

## 5. Layout Principles
* **Mobile-First Single Column**: Centered `max-width: 480px` layout with `14px` horizontal padding, generous `14px` vertical card rhythm, zero horizontal overflow on `375px–430px` viewports.
* **Touch Ergonomics**: Primary CTA buttons full-width (`50px` height); all tappable controls ≥ `44px` hit target; `env(safe-area-inset-bottom)` footer breathing room.
