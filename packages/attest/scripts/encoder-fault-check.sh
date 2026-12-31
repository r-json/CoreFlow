#!/usr/bin/env bash
# Proof that the property suite catches encoder bugs. Each seeded fault is
# applied to src/claim.rs in a scratch copy of the crate, and the property tests
# must then fail.
#
# Usage: scripts/encoder-fault-check.sh
# Exit:  0 every fault caught, 1 a fault was missed or the clean copy fails.
set -euo pipefail

CRATE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export CARGO_TARGET_DIR="${ENCODER_FAULT_TARGET_DIR:-$WORK/target}"
export COREFLOW_PROPERTY_RUNS=1000

SCRATCH="$WORK/packages/attest"
mkdir -p "$SCRATCH" "$WORK/packages/test-vectors"
(cd "$CRATE_DIR" && tar --exclude=./target -cf - .) | (cd "$SCRATCH" && tar -xf -)
cp -r "$CRATE_DIR/../test-vectors/vectors" "$WORK/packages/test-vectors/"

property_tests() {
  (cd "$SCRATCH" && cargo test --quiet --all-features --test property -- encodes shared_corpus) >"$WORK/test.log" 2>&1
}

if ! property_tests; then
  echo "the property suite fails without a fault" >&2
  tail -40 "$WORK/test.log" >&2
  exit 1
fi

FAULTS=(
  "nonce written little-endian|claim.nonce.to_be_bytes()|claim.nonce.to_le_bytes()"
  "subject replaced by claim_type|claim.subject.to_array()|claim.claim_type.to_array()"
  "expires_at replaced by issued_at|claim.expires_at.to_be_bytes()|claim.issued_at.to_be_bytes()"
)
missed=0
for fault in "${FAULTS[@]}"; do
  IFS='|' read -r name from to <<<"$fault"
  if [ "$(grep -cF "$from" "$CRATE_DIR/src/claim.rs")" != 1 ]; then
    echo "fault \"$name\" no longer matches src/claim.rs exactly once" >&2
    exit 1
  fi
  sed "s/$from/$to/" "$CRATE_DIR/src/claim.rs" >"$SCRATCH/src/claim.rs"
  # A copy that does not compile proves nothing, so a test has to fail.
  if ! property_tests && grep -q "^test result: FAILED" "$WORK/test.log"; then
    echo "CAUGHT  $name"
  else
    echo "MISSED  $name"
    tail -20 "$WORK/test.log" >&2
    missed=$((missed + 1))
  fi
done
echo
echo "$((${#FAULTS[@]} - missed))/${#FAULTS[@]} seeded encoder faults caught"
[ "$missed" -eq 0 ]
