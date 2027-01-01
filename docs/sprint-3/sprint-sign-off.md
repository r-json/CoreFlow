# CoreFlow — Sprint 3 Sign-Off Document

- **Sprint period:** 4 to 9 January 2027
- **Under review:** the planned Week 3 work ([PR #30](https://github.com/r-json/CoreFlow/pull/30)) and the launch readiness work (#28, #29, #31 to #42)
- **Result:** 23 of 23 executed test cases pass. 2 cases wait for the owner

## 1. Definition of Done

| Gate # | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| **DoD-01** | US-09 to US-12 meet their acceptance criteria | [User story report](user-story-report.md) | **PASS** |
| **DoD-02** | At least 12 recorded RPC cases pass offline in CI | `rpc-fixtures` job in [CI on `main`](https://github.com/r-json/CoreFlow/actions/runs/53163013522), 16 cases | **PASS** |
| **DoD-03** | 10,000 claims per language per run, equal bytes, seeded faults caught | `property-encoding` job in the same run | **PASS** |
| **DoD-04** | Every suite in `CLAUDE.md` is green | [Test case report](test-case-report.md) | **PASS** |
| **DoD-05** | Frozen paths and the claim format are untouched, Testnet only | No change in `src/`, `prisma/`, `contracts/core-flow/` or `docs/kit/claim-format.md` | **PASS** |
| **DoD-06** | Each launch change is tested, self-reviewed and live | [PRs #32 to #42](release-notes-sprint3.md), 16 of 16 checks each, and checks on the live site | **PASS** |
| **DoD-07** | Decisions, threats, runbook and checklist are written | [Decision records](../adr/README.md), [threat model](../onboarding/THREAT_MODEL.md), [runbook](../onboarding/ADMIN_RUNBOOK.md), [checklist](../onboarding/LAUNCH_CHECKLIST.md) | **PASS** |
| **DoD-08** | One complete Google and one complete Varial sign-in on the live site | `TC-S3-024`, `TC-S3-025` | **PENDING** |

Opening the site to the public is a separate decision. It follows the [launch checklist](../onboarding/LAUNCH_CHECKLIST.md), which has steps only the owner can do.

## 2. Sign-off

| Stakeholder Role | Name | Organization / Context | Approval Decision | Signature / Handle | Date |
| --- | --- | --- | --- | --- | --- |
| Product Owner & Lead Developer | Arjay Rosel | CoreFlow (`@r-json`) | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| QA / Code Reviewer | Arjay Rosel (self-review and CI) | CoreFlow | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| Ecosystem Reviewer | Nelson Tung Lumbres | Stellar Philippines | `[ ] Reviewed` `[ ] Feedback Given` | `_______________` | `__________` |
