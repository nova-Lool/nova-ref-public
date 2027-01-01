# NOVA REF — Revenue Foundation (Egypt-first)

Status: PROPOSAL / IMPLEMENTATION GATES NOT YET PASSED
Branch: feature/nova-ref-revenue-foundation

## Product and revenue principle

NOVA REF should earn revenue by providing recurring, honestly described value. Payment must never influence analysis outcomes, confidence, evidence sufficiency, or the abstention gate. Do not sell a "correct referee decision", VAR accuracy, official certification, or guaranteed verdict.

All video, frames, crops, tracks, and derived evidence remain on the Android device. Monetization must not introduce media upload, remote inference, advertising SDK access to media, or telemetry containing media or derived evidence.

## Recommended model

Use a freemium-to-subscription model, with optional institutional/team licensing later.

### Free
- Install and use core app navigation and local video preview.
- A modest, clearly disclosed allowance for local case processing, only after device resource limits and supported workflows are measured.
- View the evidence/limitations status and any supported local observations.
- No misleading locked "verdict" badge or paywall on an insufficient-evidence result.
- No forced ads during video selection, analysis, or evidence review.

### NOVA REF Plus (subscription; candidate, not yet for sale)
Charge only for recurring product value that is actually implemented and tested:
- Larger local case/history allowance and case organization.
- Advanced report presentation/export and reusable case folders.
- Saved comparison notes and personal analysis archive.
- Optional convenience features that do not alter the engine's result.

Do not list automatic offside/foul/penalty decisions as a paid benefit until each incident-specific model has licensed provenance, independent referee-reviewed held-out validation, calibrated uncertainty, and physical Android validation.

### Academy / Club (later B2B)
Offer multi-seat administration, shared training case libraries, exportable educational review packs, and institution support only after permissions, privacy controls, and role management are implemented. Do not describe it as an official referee-assistance or VAR replacement system.

## Pricing experiment (not a commitment)

Test willingness to pay with a small cohort before setting permanent prices. Initial Egypt interview/landing-page hypotheses only:
- Plus monthly: EGP 99–149.
- Plus annual: EGP 999–1,499.
- Academy/Club: quote after validating seats, support cost, and actual institutional workflows.

These are research hypotheses, not published prices, forecasts, or guarantees of income. Do not hard-code them into the app until user research, tax/merchant setup, and Play Console product configuration are complete.

## Payments and policy

For an app distributed through Google Play, digital subscriptions and feature unlocks generally must use Google Play Billing unless a documented policy exception applies. Egypt is listed by Google Play as supporting merchant registration with EGP default currency. Confirm the developer's actual payments profile, tax details, payout bank, country eligibility, and Play Console account status before enabling live sales.

Paymob offers recurring subscription capabilities in Egypt, but it is not the default checkout inside a Play-distributed Android app for digital app functionality. Consider Paymob only for a separate eligible web/B2B transaction after policy and legal review; never add an in-app link or prompt that improperly steers Play users to an alternative payment method.

Never collect or store card details directly. Verify purchases using the platform's signed purchase flow and server-side verification where required; handle cancellation, refund, grace period, pending purchase, restore, and entitlement expiry. Never unlock features from a client-only success flag.

## Trust, privacy, and ad policy

- No ads in the analysis/evidence workflow.
- If ads are ever tested, keep them outside video selection, processing, and reports; use privacy-safe placements and consent controls.
- No ad or analytics SDK may access video, frames, filenames, thumbnails, location, or derived evidence.
- No pay-to-win decision outcomes: subscription tier cannot change model outputs, evidence thresholds, confidence, or abstention.
- Clear price, billing period, auto-renewal, cancellation, and refund information before purchase.
- Provide restore purchases and a clear subscription management path.
- Keep core privacy promise intact: all media analysis stays on-device.

## Release gates before any live charge

1. Confirm Play Console merchant/payments profile and payout readiness for Egypt.
2. Define subscription products and localized price tiers in Play Console; no secrets in source code.
3. Integrate official Google Play Billing library through a maintained React Native/Expo-compatible native module and verify compatibility with the current Expo SDK and release build.
4. Add secure entitlement verification and lifecycle handling; test pending, cancelled, refunded, expired, restored, and offline states.
5. Add privacy/security tests proving no media or derived evidence is sent to billing, analytics, ads, or backend services.
6. Add UI tests for Arabic RTL and English LTR purchase disclosures and accessible cancellation/restore.
7. Run signed Android production build and physical-device purchase tests using license testers before rollout.
8. Publish truthful feature descriptions; enable paid entitlements only for shipped functionality.

## First implementation milestone

Build the non-payment foundation first: a single entitlement contract with free, plus, and academy tiers, safe default of free, feature flags, and a transparent plan screen. Keep purchase initiation disabled until product IDs, merchant setup, billing integration, and all release gates are verified. Do not add fake purchase buttons or simulate successful payments.

## Success metrics

Track only privacy-safe aggregate commercial metrics: plan-screen views, checkout starts, verified purchase counts, renewals, cancellations, refunds, and revenue totals. Never collect case content, video metadata, media, evidence, or incident-level details for monetization analytics.
