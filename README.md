# ICS Builder

Create standard RFC 5545 `.ics` calendar invites and direct **Google Calendar**, **Outlook.com**, **Microsoft 365**, and **Yahoo Calendar** links in seconds — with no signup, no ads, and zero backend uploads.

> Status: **v001 · Beta** (local preview verified, awaiting GitHub Pages publication).

## Features

- **Ready on open**: Starts with an interactive sample event plus 3 quick examples (Team sync, Multi-day all-day workshop, Monthly check-in).
- **Strict RFC 5545 `.ics` output**:
  - Proper escaping (`\\`, `\;`, `\,`, `\n`), CRLF (`\r\n`) line endings, and UTF-8 safe 75-octet line folding that never splits multi-byte characters.
  - **All-day events** use `VALUE=DATE` with exclusive `DTEND` (+1 day).
  - **Time zone modes**: `TZID` + generated `VTIMEZONE` (with DST rules derived via `Intl.DateTimeFormat`), universal `UTC (Z)`, or floating local time.
  - **Recurrence (`RRULE`)**: Daily, Weekly (multi-weekday selector), Every weekday (Mon–Fri), Monthly, Yearly, custom interval, and end by count or date.
  - **Reminders (`VALARM`)**: Up to 2 display alarms embedded in `.ics`.
  - **More options**: Event URL, Organizer name/email, Attendees, Status (`CONFIRMED` / `TENTATIVE` / `CANCELLED`), Availability (`OPAQUE` / `TRANSPARENT`), custom filename, and renewable `UID`.
- **Direct online calendar links**: One-click buttons for Google Calendar, Outlook.com, Microsoft 365, and Yahoo Calendar (with clear notes when URLs cannot carry recurrence or alarms).
- **Local templates & JSON backup**: Save reusable events in `localStorage` and export/import JSON backups anytime.
- **Local share link**: Encodes the event into `#e=...` strictly in your browser without sending anything to a server.
- **Offline & installable**: Works completely offline as a PWA or standalone downloaded HTML file (`Ctrl+S` / `⌘S`).

## Languages

This **Beta** build provides complete **English** (`en`) and **Traditional Chinese** (`zh-TW`) UI. The remaining 16 interface languages will be added before graduating from Beta. The shared directory metadata in `tools/directory-names.json` already contains all 18 localized names.

## Privacy & page views

All event details, drafts, and templates stay strictly on your device.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/ics-builder/`. The request uses a fixed title and a random cache buster and excludes URL parameters, fragments (`#e=...`), event inputs, and actions. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release when opened online. Installed Home Screen apps keep a separate copy and update only via **? → Check for updates and install**. Download the fixed offline HTML anytime via `Ctrl+S`, `⌘S`, or **? → Download offline HTML** — the downloaded file never auto-updates.

## Development

Use Node.js 22.15+ (or 24+) and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the preview](http://127.0.0.1:4173/). Before publishing to GitHub Pages, review `docs/HANDOFF.md` and publish through the single-line GH publisher workflow (`webapp-kit/publishing.md`).

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
