---
version: alpha
name: Spotify Dark Pulse
description: A high-contrast, media-first dark system with a restrained grayscale base and vivid green accent.
colors:
  primary: "#1ED760"
  secondary: "#FFFFFF"
  tertiary: "#000000"
  neutral: "#121212"
  surface: "#1F1F1F"
  on-surface: "#B3B3B3"
  error: "#E91429"
  border: "#374151"
  muted: "#7C7C7C"
  inverse: "#FFFFFF"
  shadow: "#000000"
typography:
  headline-display:
    fontFamily: SpotifyMixUITitle
    fontSize: 32px
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: 0px
  headline-lg:
    fontFamily: SpotifyMixUITitle
    fontSize: 24px
    fontWeight: 400
    lineHeight: 29px
    letterSpacing: 0px
  headline-md:
    fontFamily: SpotifyMixUITitle
    fontSize: 22px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  headline-sm:
    fontFamily: SpotifyMixUI
    fontSize: 20px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: SpotifyMixUI
    fontSize: 18px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: SpotifyMixUI
    fontSize: 16px
    fontWeight: 400
    lineHeight: normal
    letterSpacing: 0px
  body-md:
    fontFamily: SpotifyMixUI
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0px
  body-sm:
    fontFamily: SpotifyMixUI
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: 0px
  label-lg:
    fontFamily: SpotifyMixUI
    fontSize: 16px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: 0px
  label-md:
    fontFamily: SpotifyMixUI
    fontSize: 14px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: 0px
  label-sm:
    fontFamily: SpotifyMixUI
    fontSize: 12px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: 0px
  nav-link:
    fontFamily: SpotifyMixUI
    fontSize: 16px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: 0px
  caption:
    fontFamily: SpotifyMixUI
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: 0px
rounded:
  none: 0px
  sm: 4px
  md: 8px
  lg: 16px
  xl: 24px
  full: 9999px
spacing:
  xs: 6px
  sm: 16px
  md: 24px
  lg: 40px
  xl: 96px
  section: 48px
  gutter: 16px
components:
  button-primary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.tertiary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.full}"
    padding: 8px 32px
    height: 48px
  button-primary-hover:
    backgroundColor: "#F2F2F2"
    textColor: "{colors.tertiary}"
    rounded: "{rounded.full}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.secondary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.full}"
    padding: 8px 32px
    height: 48px
  button-secondary-hover:
    backgroundColor: "#262626"
    textColor: "{colors.secondary}"
    rounded: "{rounded.full}"
  button-link:
    backgroundColor: "transparent"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.none}"
    padding: 0px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: 16px
  card-raised:
    backgroundColor: "#1A1A1A"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: 16px
  input:
    backgroundColor: "#2A2A2A"
    textColor: "{colors.inverse}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.full}"
    padding: 12px 16px
    height: 56px
  chip:
    backgroundColor: "#2D2D2D"
    textColor: "{colors.inverse}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: 6px 12px
  avatar:
    rounded: "{rounded.full}"
  footer-bar:
    backgroundColor: "#8E4FD8"
    textColor: "{colors.inverse}"
    height: 64px
  sidebar:
    backgroundColor: "#121212"
    textColor: "{colors.on-surface}"
---

# Spotify Dark Pulse

## Overview
Spotify’s interface feels energetic, modern, and content-dense, but never cluttered. The dark theme creates a low-light listening environment that lets album art, artist imagery, and selected states carry the visual excitement. The tone is confident and utilitarian: the UI stays quiet while the media library and playback discovery do the talking.

## Colors
- **Primary (#1ED760):** The signature Spotify green used for emphasis, action, and strong affirmative states. It should be reserved for key moments so it remains instantly recognizable.
- **Secondary (#FFFFFF):** Pure white used for primary action buttons, active text, and high-contrast foreground elements against the dark canvas.
- **Tertiary (#000000):** Deep black used for iconography and text inside light controls, especially on white pill buttons.
- **Neutral (#121212):** The main page background and sidebar base. This near-black anchors the entire experience and makes media artwork pop.
- **Surface (#1F1F1F):** A slightly lifted dark surface for cards, panels, and grouped content blocks. It separates sections without breaking the dark atmosphere.
- **On-surface (#B3B3B3):** The default muted text color for metadata, supporting labels, and secondary navigation.
- **Border (#374151):** A subdued divider/border tone used sparingly to define cards, inputs, and structural edges.
- **Muted (#7C7C7C):** A softer gray for secondary outlines and inactive treatment, especially where a subtle frame is needed.
- **Error (#E91429):** Reserved for destructive, critical, or validation states; it should remain rare in a mostly positive media browsing context.
- **Inverse (#FFFFFF):** Reinforces readable light text on dark modules, badges, and dark controls.

## Typography
The system uses Spotify’s custom type family, with SpotifyMixUITitle for section headers and SpotifyMixUI for most navigation, labels, and body copy. Headings are intentionally light in weight at 400, which gives the UI a polished, editorial calm rather than a heavy corporate tone. Body text is compact and readable, with 16px as the main reading size and smaller 12–14px levels for metadata and supporting content. Buttons and nav links rely on bold 700 weights for quick scanning, while regular-weight labels keep lists and cards feeling relaxed and approachable. Letter spacing is neutral throughout, and the source does not rely on uppercase styling as a core convention.

## Layout
The layout is a fixed, dashboard-like grid with a persistent left sidebar and a wide content canvas to the right. Sections are stacked vertically with generous separation, using a rhythm closer to 40px and 96px than tight editorial gutters. Content cards and rows maintain consistent internal padding, while horizontally scrolling media rails create a dense but navigable browsing pattern. The overall spacing language favors clear grouping and breathing room around artwork rather than cramped lists.

## Elevation & Depth
Depth is subtle and mostly achieved through tonal contrast instead of heavy elevation. The dark background, slightly lighter surfaces, and occasional 1px borders create separation between regions without glossy effects. Shadows are used sparingly, mostly for floating or interactive elements, and the interface generally prefers flat, matte layers. Active focus is communicated through contrast, color, and pill-shaped control treatment rather than dramatic blur or depth stacks.

## Shapes
The shape language is soft and friendly, with consistent rounded corners across controls and cards. Pills and circular avatars dominate the interface, giving it a smooth, consumer-friendly feel. Larger modules use an 8px radius, while interactive buttons and chips lean fully rounded to reinforce the musical, lightweight personality. The result is approachable and recognizable, never sharp or mechanical.

## Components
Buttons are highly standardized. Use `button-primary` for the strongest call to action: white background, black text, 48px height, 8px vertical padding, 32px horizontal padding, and full rounding. Use `button-secondary` for dark-surface actions: transparent fill, white text, and a 1px muted outline, also fully rounded. Use `button-link` for low-emphasis text actions such as footer links or utility navigation; it should remain borderless and understated.

Cards should use `card` or `card-raised` depending on whether they sit directly on the page background or need a slightly lifted look. Keep card padding at 16px and use the muted on-surface text color for supporting copy. Inputs should feel pill-like, dark, and self-contained, using `input` with full rounding and a 56px height for search or filter fields. Search controls should stay visually quiet until focused, relying on iconography and contrast rather than decoration.

Chips and small tags should use `chip`, with compact padding and full rounding. Avatars, artist images, and circular media treatments should remain perfectly round to match the platform’s browsing style. Sidebar regions should use `sidebar` with the same dark base as the page, allowing navigation to blend into the overall environment rather than reading as a separate product shell. Footer promo bars can use `footer-bar`, which introduces a vivid accent band at the edge of the interface and acts as a strong conversion surface.

## Do's and Don'ts
- Do keep the interface dark, quiet, and content-first so album art and artist photography remain the focal point.
- Do use white or near-white text for primary actions and headings, and reserve `#B3B3B3` for secondary metadata.
- Do prefer rounded pills and soft corners for buttons, cards, and chips to match the brand’s friendly utility.
- Do use the green accent sparingly for positive or active emphasis, not as a general decorative color.
- Don't introduce heavy shadows, gradients, or glossy effects that fight the flat, matte aesthetic.
- Don't use sharp rectangles for primary controls when a pill or rounded card is available.
- Don't overuse borders; rely on tonal separation first and borders only when structural clarity is necessary.
- Don't make typography overly bold or tightly tracked; the current voice is calm, lightweight, and highly readable.