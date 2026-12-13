# DESIGN.md

Design interfaces that are easy to use, distinctive in appearance, and reliable in production. Use this guide for websites, apps, dashboards, stores, portfolios, and interactive experiences.

## How to use this guide

Read the brief and inspect the existing screens, components, tokens, and content before designing. Reuse established patterns when they serve the task. Give new projects a clear visual direction and give existing projects a coherent extension of their current design.

Before implementing a screen, identify the user’s goal, the primary action, the reading order, the required states, and what changes on narrow screens. For a signature effect, define its purpose, trigger, resting state, interruption behavior, and reduced-motion version.

Prioritize truthful behavior, accessibility, and task completion. Choose visual techniques that support the product and its audience. Use the libraries below as a menu.

| Surface | Design priority | Motion direction |
| --- | --- | --- |
| Landing page or editorial site | Clear offer, strong composition, meaningful imagery, a visible next action | One signature moment can carry a key page |
| Store or product page | Product evidence, useful comparison, pricing clarity, purchase confidence | Variant changes, gallery feedback, and clear cart states |
| App, dashboard, or admin | Scannability, useful density, predictable workflows, keyboard access | Fast feedback, stable layouts, and quiet repeated actions |
| Portfolio, campaign, or exhibit | Distinct art direction, sequencing, and exploration | Expressive scenes with direct navigation and lightweight alternatives |

## UX laws and design principles

Treat these as practical heuristics. Validate consequential choices with the actual audience and task.

| Principle | Application |
| --- | --- |
| Fitts’s law | Give important controls generous hit areas and place actions near their targets. Expand the clickable area around small icons without overlapping neighboring controls. |
| Hick’s law | Group comparable choices, make their differences visible, and progressively disclose advanced options. Keep frequent actions easy to discover. |
| Miller’s law and chunking | Group related information into meaningful units. Keep important context visible across steps. Determine group size from the task and content. |
| Doherty threshold | Acknowledge interaction promptly. Use roughly 400 ms as a feedback heuristic. If work takes longer, show a clear pending state and genuine progress where measurable. |
| Postel’s law as an input heuristic | Accept harmless input variations when the meaning is clear. Normalize output consistently, clarify ambiguity, and enforce validation at the correct boundaries. |
| Jakob’s law | Use familiar navigation, search, forms, and control behavior. Give the product its own character through type, composition, imagery, and feedback. |
| Frequency of use | Keep repeated actions close, visible, stable, and fast. Put less common settings where users can still find them. Separate destructive actions from everyday actions. |
| Aesthetic-usability effect | Use polish to make the interface approachable. Verify comprehension, task speed, and recovery through realistic use. |
| Law of proximity | Keep labels, values, and related actions close. Use larger gaps between distinct groups. |
| Law of similarity | Make equivalent controls look related. Use visual differences to communicate a meaningful difference in function or state. |
| Law of common region | Use a shared surface or border when enclosure helps people identify a group. |
| Uniform connectedness | Connect items visually when their relationship matters, as in dependencies, steppers, or diagrams. |
| Law of Prägnanz | Make shapes, layouts, and diagrams easy to recognize. Remove competing outlines and unnecessary detail. |
| Von Restorff effect | Reserve the strongest contrast, scale, or movement for what should stand out. |
| Serial position effect | Consider the beginning and end of a sequence when placing important items. Preserve the order users expect. |
| Zeigarnik effect | Give people a clear path back to unfinished work with saved drafts, context, and a visible next step. |
| Goal-gradient effect | Show accurate progress toward a meaningful completion point. Name the remaining work where possible. |
| Tesler’s law | Absorb avoidable user effort through safe defaults, calculations, and reusable preferences. Keep consequential decisions visible. |
| Recognition over recall | Show clear labels, relevant examples, recent choices, and available actions at the point of use. |
| Paradox of the active user | Expect people to start their task immediately. Put guidance where the need arises and make optional onboarding skippable. |
| Cognitive load | Reduce simultaneous decisions, interruptions, and re-entry. Keep current state and the next action clear. |
| Default effect | Use safe, reversible defaults. Explain meaningful consequences and require deliberate consent where appropriate. |
| Peak-end rule | Give key moments and endings care. Provide a receipt, next step, confirmation, or reliable recovery path. |
| Pareto principle | Prioritize the changes that affect the most frequent or highest-impact tasks. Treat 80/20 as a heuristic. |
| Occam’s razor | Choose the simplest layout, flow, or explanation that covers the real requirements. |
| Parkinson’s law | Keep work scopes concrete and show credible effort estimates. Use time limits when the task genuinely has one. |

## Behavioral psychology

Use behavioral principles to support outcomes users choose. Keep terms and incentives visible. Measure comprehension, task success, and unwanted outcomes alongside engagement.

| Principle | Application |
| --- | --- |
| Variable reward | Offer optional discoveries, creative variation, or pleasant surprises. Keep promised benefits predictable and avoid compulsive or paid reward loops. |
| Loss aversion | Explain what a destructive action would remove. Preserve drafts and offer undo when feasible. |
| Price anchoring | Use a genuine reference price, comparable billing periods, and clear units. |
| Reciprocity | Give users something useful up front, such as a working sample or preview, with clear terms. |
| FOMO | Use urgency only when a deadline or opportunity is real. State the date, time, or relevant condition plainly. |
| Scarcity | Show verified stock, capacity, or availability. Remove stale claims and never reset a supposedly fixed countdown. |
| IKEA effect | Let users personalize a template or build a starting artifact. Make their contribution useful and editable. |
| Decoy effect | Account for how adjacent tiers frame a comparison. Give every listed option a valid purpose and make trade-offs visible. |
| Commitment and consistency | Offer small, voluntary steps aligned with a stated goal. Make commitments editable or withdrawable. |
| Endowed progress effect | Carry forward genuine completed work or disclose real starter credit. Keep progress and totals accurate. |
| Curiosity gap | Preview a useful answer or example and deliver it where promised. Keep essential terms visible. |
| Framing effect | Explain choices in comparable units and plain language. Include material costs and consequences. |
| Loading the trigger | Connect a user-selected cue to an intended action, such as a reminder after setting a goal. Let users control timing and opt out. |
| Fresh start effect | Offer a clear restart after a pause or at a natural milestone. Preserve history and avoid shame. |
| Tamagotchi effect | Use a companion or evolving visual when care is part of the experience. Avoid guilt-based reminders or punitive absence mechanics. |
| Status | Recognize meaningful achievements. Give users control over public visibility. |
| Social proof | Use attributable, verified reviews, customer examples, or counts with permission and context. |
| Social currency | Make shareable artifacts useful in their own right. Preview what will be shared and keep private details private by default. |
| Identity-based habits | Let users define their own aspiration. Tie it to small repeatable actions and make it easy to revise. |

## Composition, typography, and copy

- Start with the content. Make the subject and primary action clear in the resting frame. Use relevant photography, art, product screens, or diagrams as evidence.
- Use a consistent grid. Align related text on the baseline where useful and give deliberately asymmetric compositions a visible alignment reference.
- Left-align long text in left-to-right languages and align to the reading start in other scripts. Use regular-weight body copy and a comfortable line length.
- Use tight headline line height where it improves the display composition. Check wrapped lines, descenders, and accented characters.
- Try a bottom-heavy hero when it fits the artwork. A short title can occupy roughly the lower half of a poster-like frame. Keep the crop readable and let content flow naturally on mobile.
- Give headings more space above than below. For tightly related items, try a gap around the height of the small text and adjust by eye.
- Give landing pages enough side padding for readable edges. Use more compact spacing for dense work surfaces where the task benefits.
- Right-align comparable numeric columns in left-to-right layouts. Use tabular figures and consistent units and precision.
- Use sentence case and explicit action names such as “Download report,” “Save changes,” or “Compare plans.”
- Use persistent labels on fields. Reserve placeholders for optional examples. Keep hints and validation close to the relevant field.
- Separate Delete from Save through position and visual weight. Give primary landing-page CTAs larger hit areas and sufficient space.
- Add a useful CTA to empty states when there is a clear next action. “Create project,” “Clear filters,” and “Request access” address different kinds of emptiness.
- Slightly tint grays blue when the palette is cool. Use a warmer tint where the art direction calls for it. Keep each semantic color role in one coherent hue family.
- Tint text on colored surfaces only if it stays readable. Mute large saturated areas in dark mode and preserve clear status and focus colors.
- Layer a close contact shadow with a softer ambient shadow when height matters. Keep light direction and elevation consistent.
- Test real content, long names, localization, missing images, large numbers, and empty lists. Use established type, spacing, and color tokens.

## Color palettes

The first two colors are the primary pair. The third is optional and should appear in small amounts. Hex values are starting swatches. Assign semantic tokens for backgrounds, foregrounds, links, borders, focus, and status. Verify readable combinations in each theme.

| Primary A | Primary B | Optional accent |
| --- | --- | --- |
| Whitewash `#F6F4EC` | Olive green `#47532D` | Bougainvillea pink `#C52B68` |
| Deep plum `#341C36` | Rice white `#F6F0E4` | Matcha green `#91A85D` |
| Butter yellow `#F9E39A` | Chocolate `#3C241F` | Cobalt `#234DD8` |
| Deep sea blue `#0C3149` | Foam white `#F2F7F4` | Sunset orange `#EB673D` |
| Rose marble `#E8C9CC` | Oxblood `#681F2B` | Jade green `#358568` |
| Lemon yellow `#F4E34C` | Charcoal `#252525` | Electric lavender `#A67AF4` |
| Cream paper `#F3E8D3` | Riso teal `#176B6C` | Fluorescent pink `#FF478F` |
| Raw clay `#C78364` | Iranian brown `#4A2F2A` | Turquoise `#43C4BB` |
| Petrol blue `#154B56` | Ivory `#FAF1DD` | Saffron gold `#DEA227` |
| Old paper `#EADBBE` | Deep umber `#453024` | Morph blue `#4E7DDD` |
| Lake blue `#3979A5` | Navy `#182A48` | Sun yellow `#F6CF45` |
| Deep teal `#073C3C` | Bone `#EEE6D3` | Magenta `#CC3682` |
| Ice blue `#DDECF7` | Navy `#142643` | Cherry red `#B8253A` |
| White `#FFFFFF` | Graphite `#27292C` | Signal red `#D92D2B` |
| Porcelain `#F4F1EB` | Fir `#203B34` | Copper `#AC5F40` |
| Pale lilac `#EAE1F0` | Aubergine ink `#302036` | Citron `#C4D942` |
| Sandstone `#DFC5A8` | Ink blue `#233747` | Marigold `#F3A426` |
| Silver mist `#E6EAED` | Carbon `#171D24` | Vermilion `#E84932` |

## Art direction, graphic references, and backgrounds

Choose a pairing that fits the subject. Give it a coherent typographic treatment, crop, light direction, and texture. Study references for composition and reproduction. Create original artwork or use appropriately licensed assets.

| Pairing | Application |
| --- | --- |
| Botanical prints and holographic foil | Use a specimen crop as the subject. Reserve foil for marks, seals, or small details. |
| NASA photos and liquid chrome | Pair an archival space image with one reflective object. Verify image rights and keep labels on readable surfaces. |
| Japanese ink paintings and frosted glass | Use negative space and brush rhythm. Localize the glass and give it a solid fallback. |
| Cyanotypes and vellum | Pair photographic blue with translucent annotations for an atlas, archive, or exhibit. |
| Risograph prints and stamped aluminum | Combine printed color variation with precise, machined details for a music or publishing project. |
| Linen scans and enamel signage | Pair tactile neutrals with crisp painted lettering for hospitality or wayfinding. |
| Architectural photography and red lacquer | Use structured crops and a small band of vivid color to mark actions or chapters. |
| Topographic maps and smoked acrylic | Let contours structure the composition and use depth to mark a single interactive plane. |
| Ceramic glaze and letterpress | Pair material close-ups with generous type and a few tactile print details. |
| Analog waveforms and anodized aluminum | Use traces of real sound or equipment to give an instrument or audio project its rhythm. |

### Reference shelf

- **Technology and objects.** Y2K Sony ads, Y2K clear plastic, Dieter Rams’s Braun products, and VHS tape covers. Study materials, labeling, product lighting, and color blocks.
- **Print and illustration.** Mexico ’68 optical art, Patrick Nagel, psychedelic pop ads, Koichi Sato gradients, French Open posters, vintage matchbooks, one-color perfume ads, and Italian Futurist ads. Study line rhythm, silhouettes, color limits, type, and crop.
- **Architecture and atmosphere.** Googie signs, dark Deco, jet-age airline posters, and mission control rooms. Study wayfinding, geometry, perspective, and legible signage.
- **Institutional graphics.** NASA’s Graphics Standards Manual, annual report covers, 1950s *Fortune* covers, and moody corporate futurism. Study precise grids, hierarchies, restrained typography, and industrial images.

### Background treatments

- **Tactile and printed.** Felt texture, speckled graphite, grass texture, paper texture, halftone, grainy gradients, and stippled gradients.
- **Optical and atmospheric.** Fluted glass, thermal gradients, water ripples, cloud-sky imagery, lens distortion, blurred photos, and iridescent shapes.
- **Structured and illustrative.** Single-hue landscapes, blueprint grids, contour lines, square dot grids, pixel mosaics, ASCII and pixels, and impressionist paintings.
- **Dithered images.** Use only for deliberate archival, print, or pixel-art treatment. Keep a clean source image available.

Let one treatment lead a section. Check the crop and text contrast at several widths. Use an opaque surface or a scrim where a background would interfere with reading.

## Animation principles

| Principle | Interface application |
| --- | --- |
| Squash and stretch | Give a soft object a slight deformation under pressure or on landing. Keep text and hit areas stable. |
| Anticipation and wind-up | Use a short preparatory cue before a larger move. Acknowledge the initiating action immediately. |
| Staging the focus | Move the thing that matters. Keep competing content quiet and the reading order intact. |
| Straight ahead and pose-to-pose | Define clear start, key, and end poses for UI. Use continuous motion for organic effects such as water or particles. |
| Follow-through and overlapping action | Allow a small secondary element to settle after the main object. Keep the interface usable throughout. |
| Slow in and slow out | Ease visible objects into and out of travel. Give the end pose enough time to register. |
| Moving in arcs | Use shallow arcs for objects traveling between meaningful positions. Keep focus and control geometry stable. |
| Secondary action | Add a supporting cue, such as a tightening shadow on landing. Keep it subordinate to the main action. |
| Timing, spacing, and snappy swaps | Make routine transitions short. Swap related labels or icons in the same slot and keep the new state readable. |
| Exaggeration and fallback | Use a brief overshoot for a rare milestone or deliberate demo. Provide a still version carrying the same information. |
| Solid drawing and 3D | Preserve perspective, volume, lighting, and shadows across poses. Check the resting silhouette from relevant angles. |
| Appeal | Use consistent timing and deliberate resting states. Let the object’s character come through in how it moves and settles. |

### Practical animation rules

- Try a `0.97` press scale on a button’s inner layer. Keep the button’s hit area stable. Avoid animating ordinary UI from scale zero.
- Start around 90–150 ms for press or icon feedback, 140–220 ms for popovers or toasts, and 220–400 ms for spatial transitions. Tune to the task and travel distance.
- Use a quick ease-out for entrances and simple fading exits. For a directional dismissal, test a short ease-in. Use ease-in-out for objects moving between visible positions. Try a custom curve only if it improves the movement.
- Make a tooltip reached directly from another tooltip appear immediately. Animate popovers from the actual placement edge after collision handling.
- Skip decorative keypress animations and avoid animating frequent controls on every use.
- Hover the parent and move the child. Keep a stable hitbox and enlarge small tap areas. Give touch and keyboard users an equivalent way to act.
- Swap elements in place. A brief blur can soften an icon change if the resting icons remain crisp. Use a short stagger for related elements without delaying content.
- Move along an arc where it clarifies the trajectory. Adjust scale and shadow consistently to show an object lifting or landing.
- Use tabular numerals and stable number widths. Roll changing digits when the change matters. Use a direct update for frequent values.
- Make transitions interruptible. Test rapid input, reversals, resizing, and navigation. Fix jitter by checking hitbox movement, transform origins, unstable sizing, and conflicting animations.

### High-craft microinteractions

| Interaction | Application |
| --- | --- |
| 3D tilt | Tilt an artwork or preview a few degrees. Keep labels and interactive controls still. Use a static resting pose on touch or with reduced motion. |
| Number pop-in | Emphasize a meaningful value change inside a fixed slot. Make the final number immediately available to assistive technology where relevant. |
| Text state swaps | Keep stable alignment between states such as “Save” and “Saving…”. Make the result readable at rest. |
| Confetti burst | Reserve one short, contained burst for a verified milestone. Pair it with a readable confirmation and a still version. |
| Gooey plus reveal | Use an optional liquid effect to reveal quick actions from a labeled trigger. Support normal open, close, and focus behavior. |
| Icon swap | Swap related icons in place. Keep the accessible name and state accurate. |
| Success check | Draw or swap in a check once the operation succeeds. Pair it with visible success text. |
| Avatar group hover | Fan avatars from a stable wrapper. Make names and group membership reachable by focus or tap. |
| Card stack hover | Lift or spread the artwork within a stable container. Provide a direct way to open the items. |
| Error state hover | Use hover or focus for supplemental detail. Keep the error and its recovery action visible without hover. |
| Input clear with dissolve | Clear the value immediately and keep focus in the field. Dissolve an outgoing icon or decorative layer. |
| Skeleton loader and reveal | Reserve content space. Use a static skeleton or subtle shimmer. Reveal data as soon as it arrives and offer recovery when it fails. |
| Text reveal | Use a brief mask on display text. Keep the real text available before the animation completes. |
| Shimmer text and organic shimmer | Use a localized sweep for a short display moment. Keep the resting state crisp and avoid continuous movement across reading text. |
| Toast open and close | Enter from a stable edge. Pause auto-dismiss on hover and focus. Keep actionable or critical messages available independently of the timer. |
| Dropdown menu morph | Morph a surface from its trigger. Preserve the correct keyboard pattern and focus behavior for the control. |
| Like button | Reflect the pressed state promptly. Use brief emphasis and reconcile failed saves. |
| Learn more hover | Use an underline or small visual response. Keep the link visible and usable with keyboard or touch. |
| Checkbox check | Draw the check after activation. Preserve checkbox semantics and distinguish unchecked, checked, and mixed states. |

### Motion techniques by purpose

- **Feedback.** Pop-in, overshoot, light swap, and a short impact shake on a decorative layer. Keep instructions and error text still.
- **Continuity.** Shape morph, shape transition, flip, mask transition, line draw, and motion trail. Keep a shared shape, edge, or position recognizable.
- **Quantity.** Count-up or rolling numbers. Settle on the real value and avoid simulated progress.
- **Atmosphere.** Particles, parallax, liquid transition, and liquid motion. Keep them bounded and give them a useful still state.
- **Typography.** Kinetic typography and typewriter effects for short display passages. Make the full text available immediately.
- **Disruption.** A single glitch burst for an intentional story beat. Keep meaning clear and avoid repeated high-contrast flashing.

## Signature website effects and components

Choose an effect that demonstrates a product, explains a comparison, or contributes to the art direction. Give it a readable first frame, a clear resting state, and a still or linear alternative.

| Effect or component | Application |
| --- | --- |
| Exploded view | Separate a product into labeled parts. Provide a reset and a static diagram or parts list. |
| Before-and-after hero | Align comparison images. Provide keyboard controls and a way to see both states without dragging. |
| Liquid distortion and rift transition | Distort an image or open a seam between compositions. Keep text and navigation stable. Offer a sharp still or cut. |
| Spiral gallery and image accordion | Keep items in logical order and provide clear activation. Offer linear thumbnails on smaller screens. |
| Galaxy hover reveal and sky tear | Reveal a bounded scene or a second image layer. Supply a still or a deliberate trigger for touch. |
| Heat map reveal | Give data a legend and a text equivalent. Keep decorative heat effects distinct from measured data. |
| ASCII reveal, ASCII animation, and dot matrix reveal | Resolve the texture into a readable image. Preserve real labels and hide decorative character streams from assistive technology. |
| Eyes that follow you | Use a localized mascot interaction with subtle tracking. Return to a neutral gaze when idle or on touch. |
| Particle portrait and particle morph | Resolve particles into a meaningful image or silhouette. Provide the end image as a still. |
| 3D parallax | Use shallow visual planes and controlled travel. Keep the flat composition coherent. |
| Dither explosion and halftone hover | Localize the treatment to art-directed images. Preserve a clean source and stable reading surfaces. |
| Video ribbon | Sequence several story shots as a strip. Use poster frames and provide playback controls where needed. |
| Swimming pixel art and season swap | Give the illustration a calm rest frame. Let users select seasons when the change matters and keep controls stable. |
| Zoom into screen and walkthrough zoom | Move into an actual product detail and land on a useful view. Offer a direct link or linear walkthrough. |
| Record wall | Show a browsable collection of covers, records, or projects. Provide named items and a list view when density demands it. |
| Floral scramble | Recompose botanical fragments into a deliberate illustration. Preserve heading and content order. |
| Grid collage and wrapped grid | Arrange varied crops on shared edges. Maintain logical focus order and provide conventional navigation for wrapping galleries. |

### Scroll choreography

Preserve native scrolling. Keep content available before effects trigger and give reduced-motion users an equivalent linear layout.

| Technique | Application |
| --- | --- |
| Layered parallax | Use modest movement between image planes. Keep reading text, navigation, and focus stable. |
| Pinned heading | Pin only while the heading gives context to nearby content. Release before the next section and keep focused items visible. |
| 3D card zoom | Enlarge a card to reveal relevant detail. Keep type stable and provide the same information in the alternate layout. |
| Line-by-line reveal | Use for a short display passage. Keep the entire text present in the document. |
| Sideways text | Confine it to a short visual accent. Preserve ordinary reading order and prevent horizontal overflow. |
| Card-arc carousel | Use a shallow arc and explicit previous and next controls. Preserve logical keyboard navigation. |
| Fixed 3D model | Hold the model only during its relevant explanation. Load a poster first and make exploration optional. |
| Stacking cards | Keep headings and content reachable. Use a regular list when space or motion preferences require it. |
| Focus-frame slider | Move the frame between selected items. Indicate selection through labels and controls independent of motion. |
| Scroll-triggered demo | Synchronize to meaningful teaching steps. Give the user replay, skip, or an equivalent linear explanation. |

## Production interaction details

| Detail | Rule |
| --- | --- |
| Disable on submit | Prevent repeat submissions while pending. Show honest feedback, preserve entries, and restore the action when recovery is possible. Use server-side duplicate protection where repeating an action has consequences. |
| Enter to submit | Use semantic forms and submit buttons. Preserve newlines in text areas and respect native text composition. |
| Validate on blur | Validate appropriate fields after interaction and again on submit. Clear errors when corrected. Keep server validation authoritative. |
| Error states | Explain what happened and how to recover. Associate errors with fields, preserve valid input, and give failures a retry path when appropriate. |
| Bigger hit areas | Aim for 44 × 44 CSS pixels on important touch controls. Test adjacent targets and check applicable WCAG target-size requirements. |
| No theme flash | Resolve saved or system theme before first paint using the project’s established approach. Check reloads, first visits, and hydration in both themes. |
| Image aspect ratios | Reserve intrinsic space. Set intentional crops and focal points and provide sources sized for the rendered viewport. |
| Scroll margin | Offset anchors for sticky headers with scroll margin or container scroll padding. Test deep links and keyboard focus. |
| Pause toasts on hover | Pause on keyboard focus too. Keep critical information available independently of toast duration. |
| Open Graph images | Create route-specific images where useful. Use readable crops and public asset URLs. Verify the actual sharing preview. |
| Loading and empty states | Distinguish first use, filtered emptiness, permission limits, and failures. Reserve space while loading and preserve work when possible. |
| Accessibility | Use semantic controls, visible focus, logical reading order, text alternatives, and reduced-motion support. Test keyboard and touch. Check WCAG 2.2 AA where applicable. |
| Performance | Prefer small assets and composited properties where practical. Defer heavy media or 3D, stop offscreen work, and check layout shifting and responsiveness under realistic conditions. |

## Reject generic AI design habits

- Remove arrows on every button, little dots between words, sparkle icons, and pulsing green dots. Use directional icons and status indicators when they communicate something specific.
- Remove redundant eyebrow labels, pills above headlines, and decorative numbering. Keep category labels and step numbers when they aid navigation or comprehension.
- Avoid automatic cream backgrounds, one italic word in every headline, and Instrument Serif as a default. Use these only when the project’s actual type and art direction call for them.
- Remove blurry glows behind the hero and arbitrary colored left borders. Create depth with imagery, lighting, material, or purposeful surface changes.
- Remove habitual card wrappers and default rows of three icon cards. Use the structure that fits the content, such as a list, comparison table, timeline, image sequence, or annotated product view.
- Cut filler uses of “quite” and “real,” formulaic two-word slogans, and invented statistics. Use specific claims you can support. Short labels are fine when they name a clear action.
- Remove repeated section fade-ins on scroll. Render the page in its normal flow. Keep scroll motion local to a sequence that earns it.
- Keep dithering off by default. Allow it as a localized reproduction effect for an explicit print, archival, or pixel-art direction. Keep type and controls clear.

## Review before shipping

- [ ] The first screen communicates the subject and the next useful action.
- [ ] The page has a coherent grid, type hierarchy, palette, and art direction.
- [ ] Copy, imagery, product claims, and data are genuine or explicitly marked as examples.
- [ ] Links and controls work through their normal entry points. Loading, empty, error, success, and recovery states are covered where relevant.
- [ ] Responsive layouts work at narrow mobile, tablet, and desktop widths. Enlarged text, long strings, and sticky headers have been checked.
- [ ] Keyboard and touch users can complete the task. Focus and contrast hold up in every supported theme.
- [ ] Reduced motion and static fallbacks preserve the content and its actions. Rapid input and interrupted animations leave the interface usable.
- [ ] Images have stable dimensions and intentional crops. Heavy scenes load at an appropriate time. Public pages have accurate share previews.
- [ ] The final screen reads clearly at rest and passes the rejection checks above.

## References

- [Laws of UX](https://lawsofux.com/)
- [Doherty threshold](https://lawsofux.com/doherty-threshold/)
- [Recognition and recall in user interfaces](https://www.nngroup.com/articles/recognition-and-recall/)
- [The 12 principles of animation](https://helpcentre.toonboom.com/hc/en-ca/articles/57087608774931-About-the-12-Principles-of-Animation)
- [Web Content Accessibility Guidelines 2.2](https://www.w3.org/TR/WCAG22/)
- [Core Web Vitals](https://web.dev/articles/vitals)