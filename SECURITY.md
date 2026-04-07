# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| latest `main` | ✅ |

## Reporting a Vulnerability

**Please do NOT open a public GitHub issue for security vulnerabilities.**

If you discover a security issue (e.g., exposed credentials, auth bypass, XSS), please report it responsibly:

1. Email the maintainer directly (admin@tox.qzz.io)
2. Include a clear description of the vulnerability and steps to reproduce
3. Allow up to 72 hours for an initial response

We take security seriously and will credit researchers who report valid issues responsibly.

## Known Security Considerations

- All Supabase credentials are stored in `.env` and excluded from version control via `.gitignore`
- The Supabase **anon key** is intentionally public-facing (this is by design — RLS policies enforce access control)
- TURN server credentials should be rotated periodically and never committed to source control
- Row-Level Security (RLS) is enabled on all database tables
- Signed URLs for media expire after 7 days
