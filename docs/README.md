# Documentation

This repository holds two things, documented separately:

- **CoreFlow**: the developer toolkit for verifying signed off-chain claims in Soroban contracts. This is the current product.
- **Legacy payroll app**: the payroll and B2B escrow reference application CoreFlow grew out of. It is kept as a reference application and does not use CoreFlow's signed-claim packages.

## CoreFlow

| Document | What it covers |
|---|---|
| [kit/getting-started.md](kit/getting-started.md) | **Start here.** Install, sign a claim, check it, generate a contract and run it on Testnet. |
| [kit/cli.md](kit/cli.md) | The nine commands, JSON output and exit codes. |
| [kit/rpc.md](kit/rpc.md) | Reading a deployed contract and trying a claim without paying. |
| [kit/encoding.md](kit/encoding.md) | What gets signed, and finding the field that differs. |
| [kit/replay.md](kit/replay.md) | Choosing a replay mode, and how expiry differs from storage rent. |
| [kit/troubleshooting.md](kit/troubleshooting.md) | Errors, causes and fixes. |
| [kit/claim-format.md](kit/claim-format.md) | The signed claim format, v0.1 (wire version 1). Normative. |
| [kit/security-model.md](kit/security-model.md) | What CoreFlow guarantees, what it leaves to you, and how to test an integration. |
| [kit/key-rotation.md](kit/key-rotation.md) | Registering, rotating and revoking issuer keys. |
| [kit/when-not-to-use.md](kit/when-not-to-use.md) | When `require_auth` or another tool fits better. |
| [kit/evidence.md](kit/evidence.md) | What works today, the evidence for it, and the commands to reproduce it. |
| [kit/roadmap.md](kit/roadmap.md) | The proposed v0.2.0-alpha plan: deliverables and acceptance checks. |
| [kit/releasing.md](kit/releasing.md) | OIDC trusted publishing runbook (one-time bootstrap, `v0.1.1` proof, and `v0.2.0-alpha`). |
| [../apps/workbench](../apps/workbench) | The Workbench & Onboarding Platform (`coreflow.asia`). |
| [onboarding/BENCHMARK_AND_UX_SPEC.md](onboarding/BENCHMARK_AND_UX_SPEC.md) | Deep onboarding benchmark research (Linear, Vercel, Stripe, Supabase, Clerk, Crossmint, Privy) & CoreFlow UX funnel spec. |
| [onboarding/POST_QUANTUM_READINESS.md](onboarding/POST_QUANTUM_READINESS.md) | Stellar Protocol 30 (CAP-87 ML-DSA) post-quantum readiness blueprint grounded in `stellar-post-quantum`. |
| [onboarding/ARCHITECTURE_AND_SETUP.md](onboarding/ARCHITECTURE_AND_SETUP.md) | Platform onboarding API (`api/`), Neon/Postgres Drizzle schema, CAP-33 Sponsor Relayer, and setup guide. |
| [onboarding/THREAT_MODEL.md](onboarding/THREAT_MODEL.md) | What could go wrong on the platform, what stops it, and the tests that prove it. |
| [onboarding/ADMIN_RUNBOOK.md](onboarding/ADMIN_RUNBOOK.md) | Weekly checks, incident steps, key changes, backups and Testnet resets. |
| [onboarding/LAUNCH_CHECKLIST.md](onboarding/LAUNCH_CHECKLIST.md) | What must be done before opening to the public, and before Mainnet. |
| [adr/README.md](adr/README.md) | Architecture decision records for the platform, and the Stellar sources behind them. |
| [onboarding/ENTERPRISE_UX_MOTION_SPEC.md](onboarding/ENTERPRISE_UX_MOTION_SPEC.md) | Enterprise UX & motion craft specification (Linear, Stripe, Vercel Geist, Raycast, Clerk, Supabase) and token system. |
| [evidence/testnet-onboarding-sponsor-proof.json](evidence/testnet-onboarding-sponsor-proof.json) | Live Stellar Testnet CAP-33 sponsored account + `Memo.hash` signup proof & ML-DSA-65 verification evidence. |
| [../packages/sdk](../packages/sdk), [../packages/attest](../packages/attest), [../packages/test-vectors](../packages/test-vectors), [../packages/cli](../packages/cli) | Package documentation. |
| [../examples/marketplace-hold](../examples/marketplace-hold) | The worked example and its Testnet end-to-end script. |
| [evidence/testnet-archive/kit-e2e](evidence/testnet-archive/kit-e2e/manifest.json) | Archived Horizon responses for CoreFlow's Testnet runs. |

## CoreFlow `v0.2.0-alpha` Governance, Design Plans & Sprint Closure Packs

Program governance and sprint engineering documentation for the approved 4-week (160h) Instawards SOW on `kit/v0.2.0-alpha`:

| Area | Documents |
|---|---|
| Engineering Rules & Planning | [../CLAUDE.md](../CLAUDE.md), [01-project-planning-and-risk-analysis.md](01-project-planning-and-risk-analysis.md), [02-requirements-and-project-planning.md](02-requirements-and-project-planning.md) |
| Weekly Software Design Plans | [03-software-design-plan-week1.md](03-software-design-plan-week1.md), [03-software-design-plan-week2.md](03-software-design-plan-week2.md) |
| Week 3 Readiness Review | [04-week3-readiness-review.md](04-week3-readiness-review.md): open items from Sprints 1 and 2, and the Week 3 scope checked against the SOW |
| Sprint 1 Closure Pack (`696651c`, `663ad66`, PR #17) | **[CoreFlow-Sprint-1-Closure-Pack.pdf](sprint-1/CoreFlow-Sprint-1-Closure-Pack.pdf)** (LaTeX PDF + [individual PDFs](sprint-1/pdf)) · Markdown: [release-notes-v0.1.1-sprint1.md](sprint-1/release-notes-v0.1.1-sprint1.md), [user-story-report.md](sprint-1/user-story-report.md), [test-case-report.md](sprint-1/test-case-report.md), [planned-vs-actual.md](sprint-1/planned-vs-actual.md), [sprint-sign-off.md](sprint-1/sprint-sign-off.md), [retrospective.md](sprint-1/retrospective.md) |
| Sprint 2 Closure Pack (PRs #18, #22, #23, #24 · `b4937de`, audit in PR #26, CLI fixes in PR #27, carry-over fixes in PR #28) | **[CoreFlow-Sprint-2-Closure-Pack.pdf](sprint-2/CoreFlow-Sprint-2-Closure-Pack.pdf)** (LaTeX PDF + [individual PDFs](sprint-2/pdf)) · Markdown: [release-notes-sprint2-cli-scaffold.md](sprint-2/release-notes-sprint2-cli-scaffold.md), [user-story-report.md](sprint-2/user-story-report.md), [test-case-report.md](sprint-2/test-case-report.md), [planned-vs-actual.md](sprint-2/planned-vs-actual.md), [sprint-sign-off.md](sprint-2/sprint-sign-off.md), [retrospective.md](sprint-2/retrospective.md) |
| Sprint 3 Closure Pack (PRs #28 to #42) | **[CoreFlow-Sprint-3-Closure-Pack.pdf](sprint-3/CoreFlow-Sprint-3-Closure-Pack.pdf)** (LaTeX PDF + [individual PDFs](sprint-3/pdf)) · Markdown: [release-notes-sprint3.md](sprint-3/release-notes-sprint3.md), [user-story-report.md](sprint-3/user-story-report.md), [test-case-report.md](sprint-3/test-case-report.md), [planned-vs-actual.md](sprint-3/planned-vs-actual.md), [sprint-sign-off.md](sprint-3/sprint-sign-off.md), [retrospective.md](sprint-3/retrospective.md), [sprint-3-report.md](sprint-3/sprint-3-report.md) |
| LaTeX PDF Build Pipeline | Shared style [`docs/latex/coreflow-sprint.sty`](latex/coreflow-sprint.sty) & generator [`scripts/build-sprint-pdfs.py`](../scripts/build-sprint-pdfs.py) (`python3 scripts/build-sprint-pdfs.py` rebuilds all `docs/sprint-*` PDFs via XeLaTeX) |

## Legacy payroll app (reference application)

These describe the payroll app in `src/`, `prisma/` and `contracts/core-flow`.
They are accurate for that reference application but are not about CoreFlow (the Soroban signed-claim toolkit).

| Area | Documents |
|---|---|
| Getting started | [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md), [TUTORIAL.md](TUTORIAL.md), [ENVIRONMENTS.md](ENVIRONMENTS.md) |
| Design | [BULK_PAY.md](BULK_PAY.md), [FUNDING.md](FUNDING.md), [PAYMENT_STATE_MACHINE.md](PAYMENT_STATE_MACHINE.md), [MULTI_TENANCY.md](MULTI_TENANCY.md), [RBAC.md](RBAC.md), [RECONCILIATION.md](RECONCILIATION.md), [ORACLE.md](ORACLE.md), [IMPLEMENTATION_MAP.md](IMPLEMENTATION_MAP.md) |
| Operations | [DEPLOYMENT.md](DEPLOYMENT.md), [DEPLOYMENTS.md](DEPLOYMENTS.md), [RUNBOOK.md](RUNBOOK.md), [SECRET_ROTATION.md](SECRET_ROTATION.md), [ORACLE_KEY_TRANSITION.md](ORACLE_KEY_TRANSITION.md), [UPGRADE_AUTHORITY.md](UPGRADE_AUTHORITY.md), [PRODUCTION_DATABASE_REMEDIATION.md](PRODUCTION_DATABASE_REMEDIATION.md) |
| Reviews | [AUDIT_BASELINE.md](AUDIT_BASELINE.md), [SECURITY_AUDIT.md](SECURITY_AUDIT.md) (an internal review, not an independent audit), [BACKLOG.md](BACKLOG.md) |
| Evidence | [evidence/REVIEWER_EVIDENCE.md](evidence/REVIEWER_EVIDENCE.md), [evidence/TESTNET_VALIDATION.md](evidence/TESTNET_VALIDATION.md), [evidence/DEMO_VIDEO_CHECKLIST.md](evidence/DEMO_VIDEO_CHECKLIST.md), and the payroll records in [evidence/testnet-archive](evidence/testnet-archive/manifest.json) |
| Feedback form template | [USER_FEEDBACK_FORM.md](USER_FEEDBACK_FORM.md) and `create-coreflow-feedback-form.gs`: a form definition only. No responses are kept in this repository, and no user research is claimed for either product. |
