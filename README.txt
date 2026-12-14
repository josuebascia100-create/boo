BOO! V5.2 — DIRECT HOME / OWNER HEADER

Open index.html in a modern browser, or publish the complete folder on static hosting. No build step is required.

V5.3 additions:
- dashboard.html / dashboard.css / dashboard.js — key login, licence status, masked HWID, launcher download.
- api/license.js — Vercel serverless function for activate/session/lookup/launcher and admin actions.
- supabase/schema.sql — licences, events and launcher releases (RLS locked to the service role).
- dock.css — bottom-left Discord / Website links on the homepage.
- "Dashboard" added to the header navigation and footer.
- Full setup instructions live in ../../SUPABASE_SETUP.md.

V5.2 refinements:
- Removed the full-screen intro, launch card, and cinematic entry transition. The homepage opens directly.
- Removed the purple scroll-progress line from the sticky header and its JavaScript tracking.
- Moved Steno and Broked owner cards into the top-right of the site header.
- Kept the owner image paths at assets/steno.png and assets/broked.png, with clean initials as fallbacks if those files are not included.
- Disabled leftover page-load entrance animations while preserving hover feedback, scroll reveals, owner typewriter messages, FAQ behavior, and normal site interactions.
- Preserved the existing page content, product names, prices, sections, and pricing interactions.

No build step or external JavaScript dependency is required.
