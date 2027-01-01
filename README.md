# A music box of 2026

My GitHub year, punched into the paper strip of a hand-cranked music box. Turn the handle and each day passes under the comb. Days with contributions pluck steel teeth. Days without are blank paper, and you still have to crank through them.

![The music box on 6 December 2026](docs/cover.png)

Live: https://phluaan.github.io/music-box-2026/

You can drag the handle, pull the paper, press Play, or focus the handle and use the keyboard. You can also take the year away as a PDF to punch by hand, an SVG for a laser cutter, a WAV or a MIDI file, and you can load your own year.

## Running it

There is nothing to install or build. Open `index.html` from disk, or serve the folder:

```
python3 -m http.server 8000
```

It works from any subpath, such as GitHub Pages. After the first visit a small service worker keeps a copy, so it also works offline. The page loads nothing from other sites and has no analytics.

## The data

`data/phluaan-2026.json` holds 365 daily counts from my contribution calendar, read while signed in on 1 January 2027. The source address is in the file. The total is 1,851 contributions on 93 active days. The longest run without any is 44 days, from 13 July to 25 August. The two busiest days are 25 December (319) and 26 December (362).

If you open my profile you will see 236 contributions, not 1,851. The other 1,615 were made in private repositories, and GitHub shows those only to me. They are in the data as a number per day, with no repository names. The script below reads the public page, so for my name it returns the 236. To include your own private counts, turn on "Include private contributions on my profile" in your GitHub profile settings first.

## How a year becomes notes

The rules live in `js/mapping.js`, and the same year always gives the same strip.

1. A day is one square, 6 mm of paper. A week is seven squares, so the music is in 7/8.
2. A day gets as many holes as the square root of its count, rounded up. One contribution is 1 hole and 362 are 20.
3. A square holds four holes. A day that needs more takes more squares. 26 December takes five. Blank days always keep their full square.
4. Every week has a chord, which changes on Mondays and on the first of a month. The chart has a row for each month and uses C, Dm, Em, F, G and Am.
5. Monday to Sunday aim for C5, D5, E5, F5, G5, A5 and B5. The hole goes to the nearest note of the chord, leaning toward the previous note.
6. From three holes up, the chord's root or fifth goes in the bass. From five up, the day becomes a run across the comb, and long runs turn round and come back.
7. The same tooth is never used again within 7.25 mm (8 mm on the 15-note box), because a real star wheel needs that much paper to reset.
8. The last active day lands on C.

At the default speed of 18 mm per second my year lasts 2 minutes 11 seconds.

The sound is synthesised. A music box tooth is a bar fixed at one end, so its overtones sit at 6.27 and 17.55 times the fundamental. Each tooth gets those, a few cents of detuning, a pluck noise and a damper noise. The recording is mixed from the same arrays the page plays.

## Your own year

Press **Hear your own year** on the box and type a GitHub name. The strip is punched and starts to play. Nobody signs in, and only contributions that visitors to that profile can see are counted. The address changes to `?user=your-name`, so the song can be shared as a link.

GitHub's calendar can't be read from another website, so the page asks [github-contributions-api](https://github.com/grubersjoe/github-contributions-api), an open source service run by its author. It receives the name and nothing else from this page. If it is down, the script further down does the same job.

### Private days

GitHub shows private contributions only to the person who made them. "My work is mostly private" in the same box gives two ways to add them:

1. Turn on "Private contributions" under "Contribution settings" on your GitHub profile. Visitors, and so this page, then see a number per day without repository names. Type your name as usual.
2. Or keep them hidden. While signed in, open `https://github.com/users/your-name/contributions?from=2026-01-01&to=2026-12-31`, save the page from your browser, and choose the saved file. GitHub puts your private days in that page because you are signed in. The file is read in the tab and is not uploaded.

There is no "Sign in with GitHub" button. That needs a server holding a secret, and this is a static page. It will never ask for a password or a token either.

### From a script or your own numbers

```
node scripts/fetch-year.mjs your-name 2026
```

This needs Node 18 or later and no token. It writes `your-name-2026.json`, which you can load under "Play your own year". The page also accepts GitHub's GraphQL `contributionCalendar` response and plain lines like `2026-03-08,9`, so the counts can come from anything you log by day. Missing days count as zero. A file you load stays in your browser.

To host someone's year, put the file in `data/` and link to `?year=your-name-2026`.

## Printing a strip

1. Pick the comb that matches your box (30 or 15 notes) and download the PDF.
2. Print at 100 percent with "fit to page" off. Measure the 50 mm line on the page with a ruler before going on.
3. Use thick paper. Ordinary printer paper tends not to be picked up by the rollers.
4. Cut out and punch the test strip first. It should climb from the lowest tooth to the highest. If it goes down instead, feed the strip with the printed side facing the other way.
5. Punch the numbered pieces, glue each one over the tab of the piece before it, and cut the leading end at an angle.

One turn of a real crank moves about 6.6 mm, so the default speed means roughly 164 turns a minute. The handle on screen is geared down: one turn is one plain week.

### Strip measurements

| | 30 notes | 15 notes |
|---|---|---|
| Strip width | 70 mm | 41 mm |
| Edge to first row | 6 mm | 6 mm |
| Between rows | 2 mm | 2 mm |
| Hole | 1.8 mm | 1.8 mm |
| Same tooth again after | 7.25 mm | 8 mm |
| Notes | F3 G3 C4 D4 E4 F4 G4 A4 A#4 B4, C5 to E6 chromatic, F6 G6 A6 | a major scale over two octaves, tuned from G#4 |

The numbers are from the `china30` and `china15` models in [lamusica](https://github.com/simon-budig/lamusica) by Simon Budig. I compared them with the profiles in [musicbox-svg](https://github.com/SabinT/musicbox-svg), which give 70.1 mm and 41 mm wide strips and 2 mm and 1.8 mm holes, and allow repeats after 3 mm. I kept the stricter repeat distance. That project and [punchbox](https://github.com/psav/punchbox) name the 30 notes differently, but the steps between them are the same, so the holes go in the same rows and only the key changes. The [Music Box Maniacs guide](https://musicboxmaniacs.com/news/music_box_guide) confirms F3 to A6 for the 30-note box and is where the advice on paper comes from.

**I have not fed a printed strip through a real music box.** The page size, strip width and hole positions are checked in the files and in a 300 dpi render, but not with paper and a punch. Boxes from different makers can differ, which is why the test strip comes first.

## Tests

```
npm test
```

44 tests with Node's own runner and no packages. They cover the input reader, the lookup by name, the saved calendar page, the mapping rules on both combs, the schedule, the WAV and MIDI writers, and the size and hole positions of the PDF and SVG. One test renders the full year and fails on a bad sample, clipping, or sound in the August gap.

## Limits

- A strip can't show how hard a tooth is plucked, so busy days are longer and denser, not louder.
- A year with high counts on most days gets long. 400 contributions every single day would take about ten minutes.
- `fetch-year.mjs` and the saved page reader depend on the markup of GitHub's calendar and will need a fix if that changes. Their tests use a sample of that markup, not the live site.
- "Hear your own year" depends on a service that someone else runs for free. When it fails, the page says so and offers the file route.
- On an iPhone the ring/silent switch can mute the page.
- Turning the handle backward rewinds without sound.

## Licence

MIT, Copyright (c) 2027 Luan Do. The fonts are Besley and Barlow Semi Condensed under the SIL Open Font License, with their licences in `fonts/`.
