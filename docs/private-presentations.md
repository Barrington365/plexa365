# Private presentation review

`/review/bet365` is a dedicated Netlify Function, separate from the public player and Studio login. The private MP4, poster and editable PPTX live in the `plexa-private-presentations` Netlify Blobs store. No proposal files or access keys are committed to Git or the static CDN.

A 256-bit random reviewer key arrives in the URL fragment (not sent in URL logs), is exchanged by a same-origin POST, and is removed from browser history. A Secure, HttpOnly, SameSite=Strict cookie grants access for 24 hours. The manifest stores only its SHA-256 hash. Every page/media request checks expiry and revocation. The link is a bearer capability: intended recipients can forward it, so it is not individual-user authentication.

The initial link expires on 10 March 2027. To revoke it, set `revoked: true` in `bet365/manifest`. To rotate, generate a new random key and update `tokenHash`; existing cookies then stop working.

Assets are integrity-checked 2 MiB chunks. Video byte ranges are bounded below hosting response limits. The PowerPoint download assembles authenticated chunks in the browser and checks total size. Do not move these assets into the public player store or static directories.

Verification: `node --test features/private-presentation/server.test.mjs`. Check production without cookies (all media must return 401), with a valid link (video playback and seek), and download SHA-256 against the source deck. Browser sound needs one initial Play click; the exported movie then contains all timed slides, narration, music and the 15-second social segment.
