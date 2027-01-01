#!/usr/bin/env bash
# One complete Testnet run from a project made by `coreflow create`:
#   pack the CLI and SDK -> create -> test -> build -> deploy and run -> `coreflow state`
#
#   bash scripts/scaffold-testnet-run.sh --replay unique-id --out docs/evidence/scaffold-runs
#   bash scripts/scaffold-testnet-run.sh --replay unique-id --out <dir> --fresh-clone
#   bash scripts/scaffold-testnet-run.sh --replay unique-id --out <dir> --wasm <attested.wasm>
#
# --fresh-clone uses a new clone of the public repository instead of this checkout.
# --wasm deploys that file instead of the one built here.
# Testnet only. The accounts and the issuer key are made for the run and removed after it.
set -euo pipefail

REPO_URL=https://github.com/r-json/CoreFlow.git
REPLAY='' OUT='' WASM='' FRESH=no
while [ $# -gt 0 ]; do
  case "$1" in
    --replay) REPLAY="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --wasm) WASM="$(realpath "$2")"; shift 2 ;;
    --fresh-clone) FRESH=yes; shift ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done
case "$REPLAY" in sequence | unique-id) ;; *) echo 'Pass --replay sequence or --replay unique-id' >&2; exit 2 ;; esac
[ -n "$OUT" ] || { echo 'Pass --out <folder>' >&2; exit 2; }
mkdir -p "$OUT"; OUT="$(realpath "$OUT")"

WORK="$(mktemp -d)"
RUN_ID=''
cleanup() {
  if [ -n "$RUN_ID" ]; then
    for who in admin relayer; do stellar keys rm "cf-$RUN_ID-$who" --force >/dev/null 2>&1 || true; done
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT

if [ "$FRESH" = yes ]; then
  git clone --quiet --depth 1 "$REPO_URL" "$WORK/repo"
  REPO="$WORK/repo"
else
  REPO="$(cd "$(dirname "$0")/.." && pwd)"
fi
COMMIT="$(git -C "$REPO" rev-parse HEAD)"
DIRTY="$(git -C "$REPO" status --porcelain -- packages | head -1)"
echo "== source: $COMMIT (fresh clone: $FRESH, uncommitted package changes: ${DIRTY:-none})"

echo '== pack the SDK and the CLI'
mkdir "$WORK/tgz" "$WORK/runner"
for pkg in sdk cli; do
  (cd "$REPO/packages/$pkg" && npm ci --no-audit --no-fund --silent && npm run --silent build && npm pack --silent --pack-destination "$WORK/tgz" >/dev/null)
done
SDK_TGZ="$(ls "$WORK"/tgz/coreflow-sdk-*.tgz)"
cd "$WORK/runner"
npm init -y >/dev/null
npm install --no-audit --no-fund --silent "$SDK_TGZ" "$WORK"/tgz/coreflow-cli-*.tgz

echo '== create and test the project'
npx --no-install @coreflow/cli create "$WORK/demo" --replay "$REPLAY" --attest-path "$REPO/packages/attest" --sdk-path "$SDK_TGZ" --json >/dev/null
cd "$WORK/demo"
cargo test --quiet
stellar contract build
npm install --no-audit --no-fund --silent
npm run --silent bindings
npm run --silent typecheck
npm test --silent

echo '== run on Testnet'
npm run --silent testnet -- --evidence-out "$WORK/run.json" ${WASM:+--wasm "$WASM"}

field() { node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); console.log(process.argv[2].split(".").reduce((o,k)=>o[k],r))' "$WORK/run.json" "$1"; }
RUN_ID="$(field runId)"

echo '== read the contract back with coreflow state'
if [ "$REPLAY" = unique-id ]; then
  LOOKUP=(--claim-id "$(field claim.claim_id)")
else
  LOOKUP=(--claim-type "$(field claim.claim_type)" --subject "$(field claim.subject)")
fi
cd "$WORK/runner"
npx --no-install @coreflow/cli state --contract "$(field contractId)" --issuer "$(field issuerPublicKeyHex)" "${LOOKUP[@]}" --json >"$WORK/state.json"

COMMIT="$COMMIT" DIRTY="$DIRTY" FRESH="$FRESH" WASM="$WASM" node -e '
  const fs = require("fs");
  const [run, state, out] = process.argv.slice(1);
  const r = JSON.parse(fs.readFileSync(run, "utf8"));
  const s = JSON.parse(fs.readFileSync(state, "utf8"));
  const entry = (s.uniqueId ?? s.sequence).entry;
  if (!s.issuer.registered || s.issuer.entry.status !== "live" || entry.status !== "live") throw new Error("state does not show live entries");
  if (s.uniqueId ? !s.uniqueId.used : s.sequence.nextNonce !== "1") throw new Error("state does not show the accepted claim");
  const e = process.env;
  r.wasm.path = r.wasm.path.split("/").pop();
  const source = { repository: "https://github.com/r-json/CoreFlow", commit: e.COMMIT, uncommittedPackageChanges: e.DIRTY !== "", freshClone: e.FRESH === "yes", wasmFrom: e.WASM ? "--wasm" : "built in this run" };
  fs.writeFileSync(`${out}/${r.replayMode}-${r.runId}.json`, JSON.stringify({ ...r, source, state: s }, null, 2) + "\n");
  console.log(`\nPASSED ${r.runId}: contract ${r.contractId}`);
  console.log(`  replay refused with ${r.replaySimulation.observedErrorCode}`);
  console.log(`  entry live until ledger ${entry.liveUntilLedgerSeq} (read at ${s.latestLedger})`);
' "$WORK/run.json" "$WORK/state.json" "$OUT"
