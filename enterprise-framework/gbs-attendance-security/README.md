# GBS Universal Geolocation & Camera Attendance Security Engine

Reusable, tenant-agnostic GBS Company infrastructure module (`CommonJS Only`) designed to power location-restricted live camera Clock-In & Clock-Out across **GBS Hospital**, **GBS School**, **GBS Banking**, **GBS Corporate**, **GBS Hotel**, and **GBS Government** platforms.

## Non-Negotiable Security Rule
1. **No Verified Authorized Location** → No normal attendance camera capture authorization token.
2. **No Camera Capture Authorization Token** → Live attendance camera stays locked; backend rejects submission.
3. **No Independent Backend Verification (Authorize + Submit Re-Check + Single-Use Token + Live Photo Hash)** → No verified Clock-In or Clock-Out record.

## Modules
- `geofence.engine.js` — WGS-84 Haversine distance, circular & GeoJSON polygon geofence membership, GPS accuracy & freshness validation.
- `anti-spoofing.engine.js` — Layered risk indicator scoring (mock-location provider hints, impossible jump velocity between authorize and submit, null-island, repeated identical coordinate bursts, client clock drift).
- `capture-token.engine.js` — Opaque cryptographic single-use short-lived capture token generation, SHA-256 hashing, live camera proof validation, and canonical Section 7 failure messages.
