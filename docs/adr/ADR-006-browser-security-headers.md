# ADR-006: Browser security headers

**Status:** accepted and live since January 2027 (Testnet).

## Context

Headers tell the browser what a page may load, and who may show it in a frame.

## Decision

- `vercel.json` sends a content policy, a framing ban, HTTPS for two years, a pop-up policy that Google's sign-in needs, and turns off camera, microphone, location, payment and USB.
- The policy allows CoreFlow's own files and the four addresses [Google lists for its sign-in button](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).
- It starts as report-only on the live site and is enforced after a live check. The browser tests always enforce it.

## Alternatives

- **Enforce at once:** a mistake could lock everyone out of sign-in.
- **A policy in the page itself:** cannot ban framing.

## Consequences

- Inline styles stay allowed, because animations and Google's button use them. Inline scripts are not.
- HTTPS is not forced for subdomains. Check every subdomain first.
- The copy on GitHub Pages does not send these headers. It has no sign-in service.

## Undo

Rename `Content-Security-Policy` back to `Content-Security-Policy-Report-Only`.
