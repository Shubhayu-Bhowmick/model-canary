# Replay fixtures

Recorded provider responses, used by `ReplayProvider` so the whole pipeline
runs end to end in CI — deterministically, in seconds, with no API keys and no
network.

Record a set from a live run:

    npm run canary -- run --record

Then replay it without touching a provider:

    CANARY_PROVIDER_MODE=replay npm run canary -- run

These fixtures are also what makes the drift detector testable: take a set,
inject a known regression into one skill, and assert that exactly one event
fires on the right series while the controls stay quiet. A drift detector that
has never been shown to detect drift is a decorative chart.
