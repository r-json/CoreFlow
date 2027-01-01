# Command-line guide

Nine commands. Install them with [Getting started](getting-started.md), then run `npx @coreflow/cli <command>`. Every command explains its options:

```bash
npx @coreflow/cli --help
npx @coreflow/cli sign --help
```

| Command | Use it to | Uses the network |
|---|---|---|
| `sign` | Sign a claim | No |
| `verify` | Check a claim in the contract's order | No |
| `inspect` | See the 14 fields inside the signed bytes | No |
| `diff` | Find which field differs between two sets of bytes | No |
| `explain` | Look up an error | No |
| `doctor` | Check your tools | No |
| `create` | Generate a contract project | No |
| `state` | Read issuers, nonces and used claims from a contract | Testnet, read-only |
| `simulate` | Dry-run a claim before paying for it | Testnet, read-only |

## Keep the secret out of the command

`sign` reads the issuer's secret from a file or a variable. It refuses a secret typed as an argument, because arguments end up in shell history and process lists.

```bash
(umask 077 && openssl rand -hex 32 > issuer.key)
npx @coreflow/cli sign --key-file issuer.key --network testnet \
  --contract CADQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQP5KR \
  --claim-type marketplace.delivery.v1 --subject order:42 --payload delivered --json > claim.json
```

With no `--key-file`, it reads `COREFLOW_ISSUER_SECRET`, or the variable you name with `--key-env`.

## Use it in scripts

Add `--json` to any command. The output is valid JSON for every result, including errors:

```bash
npx @coreflow/cli verify --claim claim.json --json > result.json
node -p 'JSON.parse(require("fs").readFileSync("result.json")).ok'
```

```text
true
```

Exit codes:

| Code | Meaning |
|---|---|
| 0 | Success |
| 1 | The check ran and the answer is no: an invalid claim, a difference, a missing tool |
| 2 | The command was wrong: a bad option, malformed input, a secret as an argument, or Mainnet |
| 3 | Something was missing: a file, a variable, or a working RPC server |

An expired claim gives exit code 1:

```bash
npx @coreflow/cli verify --claim claim.json --now 4102444800 || echo "exit code $?"
```

```text
ClaimExpired (#1103)
exit code 1
```

`state` and `simulate` are covered in [Reading a deployed contract](rpc.md), `inspect` and `diff` in [Encoding](encoding.md).
