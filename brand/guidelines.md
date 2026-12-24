# Soundbite brand guidelines

This is the source of truth for how Soundbite looks and sounds, for people and AI tools. [`tokens.css`](tokens.css) holds the same values for code. Change the two together, and never type a colour by hand.

**Where it applies today:** the landing page, the studio, and the episode editor. The quote cards and clips people download keep their own styles until they're restyled. New pages follow this file.

## The idea

**A dark room, and one line that matters.** Still lines of ice-white light fill a dark room. One of them glows yellow: the moment worth sharing. Waveforms are drawn with the same lines.

It has the hush of a museum after hours and the charge of a main stage just before it starts. Serious, premium and a little bit electric.

If in doubt, take something out.

## At a glance

| Always | Never |
| --- | --- |
| A dark room, white words, ice buttons | Yellow as a fill or a button |
| Waveforms and charts in lines of light | Falling streaks or rain |
| One light yellow line per screen | Lines behind words |
| Geist Light for big type and numbers | More colours than ice and one yellow |
| People in dark rooms, lit from one side | Urgency, countdowns or promised results |
| Limits and costs said up front | Anyone who looks under 18 |

## Colour

| Name | Value | Token | Job |
| --- | --- | --- | --- |
| Night | `#0d1013` | `--night` | The room. Every page starts here |
| Deep | `#090b0d` | `--deep` | Behind the lines, when they fill a whole panel |
| Panel | `#151a1f` | `--panel` | Cards and panels |
| Ice | `#cdeaff` | `--ice` | The light: lines, buttons, links |
| Light yellow | `#ffdc5c` | `--light` | One line per screen: what matters |
| White | `#ffffff` | `--white` | Words and numbers |
| Soft | `#aab4bd` | `--muted` | Captions and labels |
| Hairline | `#252c33` | `--hairline` | Borders and dividers |
| Unlit | `#2a333b` | `--unlit` | The part of a progress bar still to go |
| Ready | `#3fd08a` | `--ready` | Something worked. Always with an icon or a word |
| Failed | `#ff6b7d` | `--failed` | Something didn't. Always with an icon or a word |

- Buttons are ice with night text. A second button is an ice outline with ice text.
- Yellow is one thin line. It's never a fill, a button or a background.
- Green and red report a state. They never decorate, and never carry meaning by colour alone.
- Documents and legal pages can be black on white.
- Every text colour passes WCAG AA. On night: white 19.1, ice 15.3, yellow 14.2, green 9.6, soft 9.1, red 7.0. Night on ice is 15.3.

## Type

One family, Geist, free under the SIL Open Font License. Light is thin and precise, like the lines. It should feel technical, clear and calm.

| Use | Weight | Size / line height |
| --- | --- | --- |
| Hero | Light 300 | Up to 76 / 78, smaller in a column or on a phone |
| Title | Light 300 | 40 / 44, smaller on a phone |
| Big number | Light 300 | 48 / 52 |
| Body | Regular 400 | 16 / 24 |
| Button | Medium 500 | 15 |

- Big type is set slightly tight: `--tracking-display`, -0.02em.
- Tabular figures on every number, so times don't jump as they tick.
- Sentence case everywhere. No all caps.

## The lines

Still, vertical lines of ice-white light, with one in light yellow. They're the room, the waveform and the progress bar.

- **They keep their place,** except on [the curtain](#the-curtain). Nothing falls, scrolls or flashes. The glow may breathe slowly: 5 seconds for the yellow line, 7 for the ice. It stops when someone asks for reduced motion.
- **Ice is always light.** Lines are about 1px wide and 18px apart, never flat blocks.
- **Yellow is about 2px wide,** with a soft glow. It marks one thing per screen, like the playhead. The one in the logo doesn't count. On a long page, only the section in the middle of the screen has its yellow line lit, and the others wait in ice.

Never put them:

- Behind words, numbers or limits
- At a slant, or as rain or falling streaks
- In any colour but ice and the one yellow

## The curtain

On the landing page the lines gather into one wide wall of light, under one heavy black beam and over a dark floor. It's an episode smeared by time: the footage and the loudness of the speech, too blurred to read. Where someone points, it comes into focus: one whole, sharp face at a time, never see-through, with its waveform and controls underneath.

- **It's always the episode.** Bright is loud, dark is a pause, and the footage cuts when the speaker changes. Never fill it with noise that means nothing.
- **It moves like heavy cloth.** It may sway, ripple and part, and its lines may bend while they're blurred. In focus, they're upright and still. Nothing falls or flashes.
- **It's the one place light is a surface.** Everywhere else, lines stay thin and apart.
- **It stays ice.** The one yellow is the thin playhead moving through the waveform in focus.
- **It never puts words in anyone's mouth.** The sample is footage, sound and a timecode. No invented quotes, captions, titles or show names.
- **What's cut out becomes the clip.** Two thin ice marks hug its waveform, never the picture, and the same picture grows into the clip as the curtain parts. Its light gathers behind the clip and on the floor. The clip looks like a real export, so it has no yellow line.
- **Found moments are marked the same way.** In the whole episode's waveform, ice marks hug each one. The chosen one is bigger and brighter, and the yellow line plays through it.
- **Words stay on the beam or the floor,** never on the curtain.
- With reduced motion it holds still, already in focus on one moment.

## Waveforms, charts and progress

- One ice line per moment, as tall as the sound. The current moment is the yellow line.
- No fills, no grid and no glow on the numbers. The room stays dark and the data glows.
- Progress is a row of short lines: ice for done, unlit for the rest.
- Numbers are Geist Light with tabular figures.

## Logo

- The name is Soundbite, set in Geist Light, beside the mark in `apps/web/src/components/Logo.vue`.
- The mark is a small waveform: seven thin lines of uneven length, six in ice and the tallest in light yellow. It looks the same everywhere, the studio included.
- White on night, night on ice, or black on white for paperwork.
- Clear space is the height of the S on every side.
- The name is never smaller than 15px tall on screen or 4mm in print.
- An app icon or avatar is the lines with one in yellow, and no letters.

## Layout and components

- One message per screen: one headline and one main button.
- Show the product big, with real screens and real numbers.
- Buttons have 8px corners, panels 12px. Outlines are 1.5px.
- Spacing sits on a 4px grid. Touch targets are at least 44px.
- Hairlines separate things.
- Everything works at 390px wide with no sideways scroll.

## Photography

People in dark rooms, lit from one side. Silhouettes among lines of light, faces lit by a phone, crowds at a stage. Calm, never partying.

- One light source: the lines, a phone or a stage
- Lots of dark space, and small people in big rooms
- Dark, simple clothes
- Never money, cars, champagne or flexing
- Never falling rain or streaks
- Never anyone who looks under 18

Use our own photos, licensed ones, or generated photos of invented people. Never pass a generated person off as a real customer, guest or show. The two podcasters on the landing page are generated. Label the file as AI made, and never retouch or crop out a mark the generator left.

## How we write

Plain, short and straight.

- Short sentences, one idea each.
- Exact numbers: "5 uploads every 30 days", not "generous limits".
- Say a limit as plainly as a feature, and before someone runs into it.
- No jargon without a one-line explanation.
- No urgency, no hype and no promised results.

| Say | Not |
| --- | --- |
| Upload an episode. Get quotes, clips and captions. | Supercharge your content engine! |
| You can finish 5 uploads every 30 days. | Limits may apply. |
| Your episode is ready. | Woohoo! Your viral moments await! |

## Hard moments

When something goes wrong, say three things: what happened, what to do next and what's safe. No error codes, no "oops" and no blame.

> The upload stopped at 64%. Your file is still on your device. Check your connection and upload it again.

## Posters, merch and social

- Start from night, with the lines, one of them yellow, and the name in white on a plain dark patch.
- A post has one short message, clear of the lines.
- Merch carries the name and the lines, and never a call to sign up.
- Where a set has several pieces, the yellow line can fall in a different place on each.

## Before you ship

1. Are all colours, fonts and corners from `tokens.css`?
2. Apart from the logo, is there one yellow line on the screen, and does it mark what matters?
3. Are the lines clear of every word?
4. Is there one headline and one main button?
5. Does every state have a word or an icon as well as a colour?
6. Does it work at 390px, by keyboard and with reduced motion?
