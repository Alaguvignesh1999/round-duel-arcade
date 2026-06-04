# Logo Review Folder

This folder is the audit area for the logos that were rebuilt from source SVG assets instead of hand-drawn approximations.

## What is here

- `raw/`: downloaded source SVGs
- `neutralized/`: source SVGs with the target brand color replaced by the in-game neutral grey
- `status.json`: machine-readable status list
- `review.html`: quick visual checker for raw vs neutralized assets

## Source-asset logos now in the app

- HSBC
- Ryanair
- Singapore Airlines
- Deloitte
- EY
- KPMG
- PwC
- McKinsey & Company
- Bain & Company
- Boston Consulting Group
- NHS

## Still using the older manual/reconstructed pipeline

- YouTube
- Spotify
- Netflix
- Dropbox
- Figma
- Facebook
- McDonald's
- Apple
- Discord
- Airbnb
- United Kingdom flag
- Singapore flag
- Malaysia flag

## Rejected From Playable Set

These are real source assets we checked, but they do not fit the game's "recognizable logo with one signature color removed" standard well enough:

- easyJet
- Nando's

## Review link

When the local server is running, open:

- `/assets/logo-review/review.html`

For this current session, that is:

- `http://127.0.0.1:4173/assets/logo-review/review.html`
