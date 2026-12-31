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
