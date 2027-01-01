/** Help for each command. `help.test.ts` fails if a flag is missing here or does not exist. */
const JSON_FLAG = '  --json                       Print JSON on stdout';
const CONTRACT = '  --contract <C...>            Contract that verifies the claim';
const NETWORK = `  --network <name>             testnet, futurenet or mainnet
  --network-passphrase <text>  Passphrase, instead of --network`;
const RPC = `  --rpc-url <https://...>      Another Testnet RPC server
  --network <name>             testnet (Mainnet is refused)
  --network-passphrase <text>  Passphrase, instead of --network`;

const HELP = {
  sign: `Usage: coreflow sign --claim-type <label> --subject <label> --payload <text> [options]
       coreflow sign --claim <file|-> [options]

Sign a claim. The secret is read from a variable or a file, never from an argument.

  --key-env <NAME>             Variable that holds the secret (default COREFLOW_ISSUER_SECRET)
  --key-file <path>            File that holds the secret, instead of --key-env
  --claim <file|->             Claim as JSON, instead of the claim flags below
  --claim-type <label|hex>     What kind of statement this is
  --subject <label|hex>        What the statement is about
  --payload <text>             Payload to hash
  --payload-hash <hex>         Hash of the payload, instead of --payload
  --payload-encoding <mode>    raw (default) or xdr
  --replay <mode>              sequence (default) or unique-id
  --nonce <number>             Next number for a sequence claim (default 0)
  --claim-id <hex>             Id for a unique-id claim (default random)
  --issued-at <seconds>        Unix time of signing (default now)
  --expires-at <seconds>       Unix time after which the claim is refused
  --ttl <seconds>              Lifetime, instead of --expires-at (default 900)
${CONTRACT}
${NETWORK}
${JSON_FLAG}
`,
  verify: `Usage: coreflow verify --claim <file|-> [options]

Check a claim offline, in the order the contract does. It cannot see whether the
issuer is registered or the claim was used: run state or simulate for that.

  --claim <file|->             Claim as JSON
  --signature <hex>            Signature, if the file does not hold it
  --now <seconds>              Unix time to check against (default now)
${CONTRACT}
${NETWORK}
${JSON_FLAG}
`,
  inspect: `Usage: coreflow inspect <hex> [options]
       coreflow inspect --file <path|-> [options]

Show the 14 fields of a 256-byte preimage.

  --file <path|->              File that holds the preimage as hex
  --claim-type <label>         Label to recognize by its hash (repeatable)
  --now <seconds>              Unix time to check expiry against (default now)
${CONTRACT}
${NETWORK}
${JSON_FLAG}
`,
  diff: `Usage: coreflow diff <hexA> <hexB> [options]
       coreflow diff --file-a <path> --file-b <path> [options]

Name every field in which two 256-byte preimages differ.

  --file-a <path>              File that holds the first preimage
  --file-b <path>              File that holds the second preimage
${JSON_FLAG}
`,
  explain: `Usage: coreflow explain <code|name|message> [options]

Say what an error means and what to do next. Accepts 1106, ClaimAlreadyUsed, or
the text of a failed transaction such as "Error(Contract, #1106)".

${JSON_FLAG}
`,
  doctor: `Usage: coreflow doctor [options]

Check Node.js, the pinned Rust toolchain, its wasm32v1-none target and the Stellar CLI.

  --toolchain-file <path>      rust-toolchain.toml to check against
${JSON_FLAG}
`,
  create: `Usage: coreflow create <folder> --replay <sequence|unique-id> [options]

Write a contract project that accepts signed claims, with tests and a Testnet script.

  --replay <mode>              sequence or unique-id (required)
  --name <name>                Project name (default: the folder's name)
  --claim-type <label>         Claim type the contract accepts
  --force                      Write into a folder that is not empty
  --attest-path <path>         Local coreflow-attest, instead of crates.io
  --sdk-path <path>            Local @coreflow/sdk, instead of npm
${JSON_FLAG}
`,
  state: `Usage: coreflow state --contract <C...> --claim <file|->
       coreflow state --contract <C...> --issuer <G...|hex> [options]

Read a contract on Testnet: is the issuer registered, which nonce comes next, was
the claim used, and until which ledger each entry stays live. Signs nothing.

${CONTRACT}
  --claim <file|->             Claim to look up, instead of the flags below
  --issuer <G...|hex>          Issuer public key
  --claim-type <label|hex>     With --subject: read the next nonce
  --subject <hex>              With --claim-type: read the next nonce
  --claim-id <hex>             Read whether this unique-id claim was used
${RPC}
${JSON_FLAG}
`,
  simulate: `Usage: coreflow simulate --contract <C...> --claim <file|-> [options]

Dry-run a claim on Testnet and show the result and the fee. Signs and submits nothing.

${CONTRACT}
  --claim <file|->             Claim as JSON
  --signature <hex>            Signature, if the file does not hold it
  --function <name>            Contract function to call (default act)
${RPC}
${JSON_FLAG}
`,
} as const;

export type Command = keyof typeof HELP;
export const COMMANDS = Object.keys(HELP) as Command[];

export function commandHelp(command: string | undefined): string | undefined {
  return command !== undefined && Object.hasOwn(HELP, command) ? HELP[command as Command] : undefined;
}
