# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| ≥ 1.0.3 (web, desktop, Android) | ✅ |
| older single HTML files, `nightly/`, `beta/`, `legacy/` | ❌ – removed, please update |

## Reporting a vulnerability

Please **do not open a public issue**. Report privately via
[GitHub Security Advisories](https://github.com/phantomcrew-de/EDL-Tools-for-Live-Video-Production/security/advisories/new)
or by e-mail to **julius@phantomcrew.de** (subject: `SECURITY EDL Tool Suite`).

Include affected version/platform, steps to reproduce and – if possible – a sample file.

| Step | Target |
|---|---|
| Acknowledgement | within 5 working days |
| Assessment & severity (CVSS) | within 14 days |
| Fix for high/critical issues | within 30 days, release with advisory |

We credit reporters in the release notes unless you prefer otherwise.

## Scope

In scope: XSS or code execution through crafted EDL/CSV/Ardour files or URLs, escapes from the Electron sandbox,
permission bypasses (microphone), unintended network requests / data leaks, supply-chain issues in the build.

The security architecture and the latest review are documented in [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md),
privacy aspects in [docs/DATENSCHUTZ.md](docs/DATENSCHUTZ.md). Every release ships a CycloneDX SBOM and SHA-256 checksums.
