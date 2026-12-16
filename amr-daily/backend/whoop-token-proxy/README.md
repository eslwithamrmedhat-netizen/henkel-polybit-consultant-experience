# WHOOP token service: not built, not deployed

The app keeps WHOOP **off** (status "Needs a configured token service"). This folder only records what a
backend would need, so the decision is reversible. Nothing here runs, and nothing is deployed.

Why a backend is needed: WHOOP's OAuth 2.0 token exchange requires a client secret. A secret inside an
iPhone app can be extracted, so it must stay on a server you control.

What a minimal service would do, if you decide to build one:
1. Hold the WHOOP client ID and secret in the server's secret store, never in this repository.
2. Expose `POST /whoop/token` and `POST /whoop/refresh`. Each takes an authorization code plus PKCE verifier
   (or a refresh token) from the app, calls WHOOP's token endpoint, and returns the tokens over TLS.
3. Keep no WHOOP data and no logs of token values.
4. Authenticate the app (for example with App Attest) so others cannot use your client.

App side, once a service exists: add its base URL to `Config/Local.xcconfig`, then implement
`WhoopProvider.fetch` (App/AmrDaily/Integrations/HealthProvider.swift) to read recovery, sleep and workouts
into `ProviderBatch`. The core already reconciles WHOOP workouts with Apple Health and manual logs (A24).

Check WHOOP's current developer terms and API availability before building. They were not verified here.
