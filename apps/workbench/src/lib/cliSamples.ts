import { CLI_NPX, SCAFFOLD_CMD } from './cli';

/**
 * Terminal samples on the landing page. The output is what the CLI prints, not
 * a paraphrase: test/cli-parity.test.ts runs the same arguments through
 * packages/cli and compares. Update both together.
 */

/** Commands `coreflow --help` lists today. `state` and `simulate` are planned, not built. */
export const CLI_COMMANDS = ['sign', 'verify', 'inspect', 'diff', 'explain', 'doctor', 'create'];

/** Where the sample project was created. `create` prints the absolute path. */
export const SAMPLE_CWD = '/home/you';

export const CREATE_OUTPUT = `Created CoreFlow claim-gated project "my-app" in ${SAMPLE_CWD}/my-app
  Crate:       my_app (MyApp)
  Claim type:  coreflow.my-app.v1
  Replay mode: unique-id (replay error 1106 ClaimAlreadyUsed)
  Files:       14 written

Next steps:
  cd my-app
  cargo test
  bash scripts/mutation-check.sh
  stellar contract build
  npm install && npm run bindings && npm test`;

export const CREATED_FILES = [
  'my-app/contracts/my_app/Cargo.toml',
  'my-app/contracts/my_app/src/lib.rs',
  'my-app/contracts/my_app/tests/contract.rs',
  'my-app/scripts/mutation-check.sh',
  'my-app/src/sign-claim.ts',
  'my-app/src/testnet-run.ts',
];

export const VERIFY_ARGS = 'verify --claim claim.json';

/** The `unique-id` test vector, checked inside its window and one second after it closes. */
export const VERIFY_PASS_OUTPUT = `PASS: All off-chain verification checks succeeded.
  [CONTRACT-ONLY] 1. Issuer registered — The issuer key is in the contract's issuer registry (1101).
  [PASS         ] 2. Validity window — expires_at is later than issued_at (1102).
  [PASS         ] 3. Not expired — The current time is at or before expires_at (1103).
  [PASS         ] 4. Replay fields — Sequence claims carry a zero claim_id; unique-id claims carry nonce 0 (1104).
  [CONTRACT-ONLY] 5. Not replayed — Sequence: nonce equals the next expected value (1105). Unique-id: never accepted before (1106).
  [PASS         ] 6. Signature — Ed25519 over the 256-byte preimage, rebuilt for this network and contract.
  [CONTRACT-ONLY] 7. Consume — The contract stores nonce + 1 (overflow is 1107) or records the claim_id.`;

export const VERIFY_EXPIRED_OUTPUT = `FAIL: Off-chain verification failed.
  [CONTRACT-ONLY] 1. Issuer registered — The issuer key is in the contract's issuer registry (1101).
  [PASS         ] 2. Validity window — expires_at is later than issued_at (1102).
  [FAIL         ] 3. Not expired — The current time is at or before expires_at (1103).
  [NOT-REACHED  ] 4. Replay fields — Sequence claims carry a zero claim_id; unique-id claims carry nonce 0 (1104).
  [CONTRACT-ONLY] 5. Not replayed — Sequence: nonce equals the next expected value (1105). Unique-id: never accepted before (1106).
  [NOT-REACHED  ] 6. Signature — Ed25519 over the 256-byte preimage, rebuilt for this network and contract.
  [CONTRACT-ONLY] 7. Consume — The contract stores nonce + 1 (overflow is 1107) or records the claim_id.
Error: ClaimExpired (#1103): claim expired at 1790003600, now is 1790003601
Next step: Ask the issuer for a fresh claim.`;

export const EXPLAIN_ARGS = 'explain 1106 --json';

export const EXPLAIN_OUTPUT = `{
  "ok": true,
  "exitCode": 0,
  "matched": "1106",
  "entries": [
    {
      "scope": "kit",
      "code": 1106,
      "name": "ClaimAlreadyUsed",
      "meaning": "This (issuer, claim_id) was already accepted.",
      "nextStep": "This claim was already accepted; it cannot be submitted twice.",
      "step": 5
    }
  ]
}`;

export const DIFF_ARGS = 'diff --file-a signer.hex --file-b contract.hex';

/** The `unique-id` test vector, against the same claim with SHA-256("order:43") as its subject. */
export const DIFF_OUTPUT = `Differs in 1 field(s); first difference at byte 134 (subject, field offset 134): 0xda vs 0xd4
- subject (offset 134, size 32B, first diff byte 134)
    A: da68380de022bac727782efee3c495d4ae08ba3233b4976543cb5247b100424a
    B: d4dda5eb099587801d5c1e2058c172599aef02233dd9f346c11b2b5dadd00b9b`;

export const SCAFFOLD_SAMPLE = `$ ${SCAFFOLD_CMD}
${CREATE_OUTPUT}

$ find my-app/contracts my-app/scripts my-app/src -type f | sort
${CREATED_FILES.join('\n')}`;

export const DEBUG_SAMPLE = `$ ${CLI_NPX} ${EXPLAIN_ARGS}
${EXPLAIN_OUTPUT}

$ ${CLI_NPX} ${DIFF_ARGS}
${DIFF_OUTPUT}`;
