# 10 · Design critique, December 2026: seven faults and one block

Maxwell asked for a critique of the live design and then said "Build fixes and order" (2026-12-24). This brief records
the eight things that were approved and built. It overrides the earlier briefs where they disagree. Everything else in
the critique (a shorter hero, a shorter vine, the size of long paragraphs, Vision and Mission on About only) is
**not** approved: do not build it from here.

## C1 · The loader shows once, and nobody loses their place
- The loader plays once a visit, on Home, only when the page opens at its top. Never on a reload, on Back, with a
  `#` in the address or after a language switch. It lets go after 7 s at most, whatever has loaded.
- A reader who reloads, comes Back or switches language returns to the same section, the same share of the way
  through it. The place is kept as section and share, not pixels: the two languages are not the same length, and the
  pins make the page longer after it has loaded.
- The first wheel, touch, click or key settles it, also when it came before the scripts did: after that only the
  reader moves the page. Each entry in the browser's history has its own place, so a page visited twice has two.
- Code: `src/lib/first-visit.ts` (runs before the first paint), `src/lib/return-spot.ts`, `HeroLoader`. Check:
  `node scripts/qa-return.mjs`.

## C2 · The Collections row holds only what it shows
- The row is the intro and the products. How to order is not in it (C8). The pinned box clips and cannot be scrolled
  sideways by keyboard focus.

## C3 · One film at a time
- The film nearest the screen downloads first and the next waits for it. A film is given up only after 6 s without a
  single new byte, and a download that is given up is cut off. Nothing is fetched twice. A film already on its way
  when the reader moves on is left to finish, until it is three screens behind.

## C4 · The word and the seed do not overlap
- In portrait, on every tier but Full, the hero's GIEO stands above the seed: its feet near 48 % of the screen, where
  the film puts the seed's tip. On Full the live seed and the vine decide.

## C5 · Short phones
- An iPhone in Safari shows about 390×664. There the weave film takes 48svh and the lotus 34svh, sliding up to their
  full share at 760 px of height, so the product names, the button and the pillar text have room.
- The Collections row pins on any screen at least 600 px tall with its browser bar showing (`svh`, so a bar that
  slides away never changes the layout), and on any screen from 1024 px wide. On a wide window
  under 640 px tall the intro shows no cloth, so its text fits.

## C6 · The hero can be read without scrolling
- Its lines are always in the page for a screen reader. They hide by opacity only, take no clicks while hidden, and
  keyboard focus on a hero button brings the page to the line it stands in. A click does not, and neither does the
  window coming back to the front.

## C7 · Contact and wrong addresses
- The form is titled "Write to us / Viết cho chúng mình". Its button says what it does: "Open in your email app / Mở
  trong ứng dụng email". Many computers have no email app and no script can tell, so the address stands under the
  button with a copy button. No email field: the visitor's own app puts their address on the message.
- A wrong address shows one line and two links (Home, Collections) in both languages: the address does not tell which
  one the reader speaks. Each link names its language (`/vi`, not `/`), whatever the browser asked for last. The
  static build writes it as `404.html`.

## C8 · How to order
- One block under the photographs on Collections: the heading, one sentence, "Message GIEO on Instagram" and "Email
  GIEO" (subject "Nối Nếp"). No price, no delivery time, no stock: GIEO has given none (`00-open-questions.md` #16).
- All its words, the form's and the wrong-address page's are `DRAFT` until GIEO reads them.
