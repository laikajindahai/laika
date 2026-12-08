# Vendored: LAIKA scraper core

Source: https://github.com/PraneetNoob/laika-scraper (commit acc1593), by Praneet Sriram.

What is here: the filter, geotagger, privacy redaction, pipeline and RSS connector, with their
config and the ward map. What is not: the SQLite store, the standalone review server and the image
re-encoder. The app keeps its own queue, so the pipeline runs against an in-memory store
(`lib/scraperServer.ts`).

Local changes: `config.js` resolves files from `process.cwd()/scraper`, `privacy.js` drops the
`sharp` image function, and `connectors.js` lets the caller pass the feed list.

Rules that still apply (see the upstream README): only feeds you are permitted to use, public HTTPS
only, no login walls or evasion, at most one poll per feed every 15 minutes, redacted text, and
a human confirms every candidate. Boundary data attribution: `data/README.md`.
