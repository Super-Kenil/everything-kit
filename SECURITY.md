# Security Policy

## Architecture

Everything Kit is a static web application whose tools run client-side in the browser. Files and text you open, paste, or type stay on your device—there is no backend server receiving or storing tool inputs.

A few tools act as network clients by design (for example, HTTP Client, the Markdown editor when **Load remote images** is enabled, the HTML editor, and code playgrounds). Those requests go directly from your browser to the URL you choose, with no proxy in between. Security headers—including `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin`, `Referrer-Policy`, `Permissions-Policy`, and HSTS—are configured in [`public/_headers`](public/_headers).

Because the hosted CSP allows user-initiated HTTP(S) requests (`connect-src 'self' https: http: blob: data:`) and analytics (`googletagmanager.com` and `static.cloudflareinsights.com`), see [`src/lib/site.ts`](src/lib/site.ts) and the in-app [Privacy](https://everything.sknl.dev/privacy) page for details on what leaves the browser.

## Reporting a vulnerability

If you discover a security issue—such as an XSS vector, sandbox escape in a code playground, unintended outbound network request, or vulnerability in a bundled dependency—please report it privately rather than opening a public issue:

- **GitHub Security Advisories:** Use the **Report a vulnerability** button in this repository's **Security** tab.
- **Email:** `hello@sknl.dev`

Please include steps to reproduce, the affected tool or route, and any relevant browser/version details. Reports will be acknowledged promptly and coordinated before public disclosure.
