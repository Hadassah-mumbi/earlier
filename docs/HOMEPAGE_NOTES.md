# EARLIER homepage: what was built, decisions, and things to check

## Routes
- `/` is the new homepage (4 parallax sections: Hero, About Us, Our Data, Contact + footer).
- `/app` is your existing app, untouched (login, saved searches, forecast). After Login/Signup on the homepage you are sent to `/app`.
- The old app has no link back to the homepage yet.

## Where things are
| What | File |
|---|---|
| Palette tokens (only place colours are written as hex) | `frontend/src/theme/tokens.css`, read by JS in `theme/theme.js` |
| All homepage wording (tagline, About text, data line) | `frontend/src/home/copy.js` |
| Hero particles (port of the supplied loop) | `home/HeroParticles.jsx`, assets in `public/hero/` |
| Parallax groups and layers | `home/Home.jsx`, `home/home.css` |
| Map | `home/map/` (`OurDataMap.jsx`, `mapData.js`, `countryNames.js`, panels, `map.css`) |
| Model adapters (mock / real, one-line swap) | `src/model/` |
| Contact adapters (mock / real) | `src/contact/` |
| Map data (generated) | `public/data/flows.json`, `features.json`, `countries.geojson`, built by `scripts/build_homepage_data.py` |
| New backend endpoint | `POST /api/predict` in `api/main.py` |

## Model adapter contract (`POST /api/predict`)
Request: `{ origin, conflict_intensity (1-10), ipc_phase (1-5) }`.
Response: `surge_tier`, `surge_prob` (+ `_low` / `_high`), `arrivals_low/mid/high`, `last_observed_total`, `today_intensity`,
`host_split[{asylum, share, low, mid, high, last_observed, tier}]`, `baseline`, `inputs_used`, `semantics`.
Swap to the fake demo adapter with `VITE_USE_MOCK=1`. The panel shows a "DEMO MODE" banner when it is on.

## Decisions I made where the brief and the files disagreed (please check these)
1. **Palette.** Attachment B (the About Us design) is pink/coral; the palette image you sent is jungle green / sand / rust. I used the palette image for every colour and B only for the layout.
2. **Hero tagline.** The supplied poster already has "Anticipating displacement, supporting response." baked into the image. I kept the poster exactly as supplied and added "EARLIER / Anticipate displacement. Act earlier." at the top-left of the hero. If you would rather have one line only, we need a poster without baked-in text.
3. **"Arrivals".** Your data has the number of refugees living in each country (a running total), not new arrivals. The map and the estimates are labelled "refugees hosted". The API keeps the `arrivals_*` field names so the contract matches your brief, with the meaning documented in `semantics`.
4. **IPC slider.** It is on the page and is sent to the backend, but the model does not use food insecurity (tested, no gain), so it changes nothing. The panel says so next to the slider.
5. **Surge probability.** It is the historical rate for that risk tier (Low 2.4%, Medium 8.3%, High 17.5%) with a 68% interval, not a per-country probability. Because the highest value is 17.5%, the "pulse above 50%" idea would never trigger, so the origin pulses when the tier is High.
6. **Ranges.** Low/high on refugee numbers are one typical backtest error either side (about -24% / +31%), not a guarantee.
7. **Conflict intensity 1-10** means the position inside that country's own 2000-2025 history of total events and deaths (1 = quietest year on record, 10 = worst). Because ACLED coverage grew over time, "worst on record" skews recent.
8. **About Us wording.** The text says the service reads "conflict and food-insecurity signals". The current model uses conflict (and asylum-seekers waiting) but not food insecurity. Edit `copy.js` if you want that line to match the model exactly.
9. **Licence line.** "(CC BY 4.0)" is kept exactly as you specified. ACLED data is published under ACLED's own terms of use, and the current model does not use IPC/FEWS NET data. Please check the licence wording before publishing.
10. **Cloning the Refugee Project.** I did not copy it (your brief says not to, and it was not reachable from my environment). The map follows the interaction in your screenshot and is written from scratch.
11. **Language.** The project is JavaScript (JSX), so files are `.js`/`.jsx` rather than `.ts`.
12. **Scroll zoom.** Plain mouse-wheel scrolls the page over the map; Ctrl/Cmd + wheel zooms (so the map never traps scrolling). Touch uses two fingers.
13. **Basemap.** No tile service or keys: the map draws Natural Earth 110m country shapes bundled in `public/data/`.
14. **Contact form** posts to `POST /api/contact` by default. Messages are stored in PostgreSQL, limited to five per client IP per hour, and protected by a hidden honeypot field. Optional email notifications run in the background only when all five settings are provided: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `CONTACT_TO_EMAIL`. Without them, the message is still stored and email is skipped. `VITE_CONTACT_MOCK=1` opts in to the local demo adapter; it is off by default.

## Contact endpoint
- `POST /api/contact` accepts `{ name, email, subject, message, website }`; lengths are limited to 80, 200, 120, and 4000 characters respectively. Control characters are removed, and the email is checked with the same rule as account registration.
- Successful submissions return `201 {"ok": true}`. A non-empty `website` honeypot returns the same success response without storing a message. The sixth non-honeypot submission from one client IP during an hour returns `429`.
- The optional SMTP settings are environment variables; supply your own host, port, account credentials, and destination email. No SMTP account or destination is included in this repository.

## Tested (headless Chromium, 1440x900 and 390x844)
Hero fill/hold/exit loop; parallax layering; About layout alignment; map hover tooltip, click focus, Escape and empty-click exit, keyboard focus with live-region announcement, Enter to follow; timeline scrub, play stops before 2026, provisional badge; debounce (4 slider moves = 1 request); High tier pulse; API-down error with Try again; mobile has no sideways scroll; reduced motion removes perspective, particles and pulses; contact form validation, success, failure and retry; `/app` still loads; no hex colours outside `tokens.css`.
Not tested: real phones / GPUs (performance is unmeasured), screen readers, Safari/Firefox.
