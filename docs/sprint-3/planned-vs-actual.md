# CoreFlow — Sprint 3 Planned vs. Actual Report

**Sprint period:** 4 to 9 January 2027. The planned work was merged on 31 December 2026, before the period began.

**Actual hours were not tracked in this sprint.** No hours or variance are claimed. The plan is measured by what was delivered.

| WBS / Story | Task Description | Planned Effort | Planned Completion | Actual Completion | Result |
| --- | --- | --- | --- | --- | --- |
| **US-09** | `@coreflow/sdk/rpc` | Part of 26h for US-09 to US-11 | Week 3, Day 19 | [PR #30](https://github.com/r-json/CoreFlow/pull/30), 31 December 2026 | Delivered |
| **US-10** | `coreflow state` and `coreflow simulate` | Same 26h | Week 3, Day 19 | [PR #30](https://github.com/r-json/CoreFlow/pull/30) | Delivered |
| **US-11** | At least 12 recorded RPC cases | Same 26h | Week 3, Day 19 | [PR #30](https://github.com/r-json/CoreFlow/pull/30) | 16 cases |
| **US-12** | Property tests in both languages | Part of 20h for US-12 and US-13 | Week 3, Day 21 | [PR #30](https://github.com/r-json/CoreFlow/pull/30) | Delivered |
| **US-13** | Malformed input and seeded faults | Same 20h | Week 4, Day 23 | [PR #30](https://github.com/r-json/CoreFlow/pull/30) | Delivered a week early |
| **Sprint 3** | Planned scope, 20 SP | 40.0h | 9 January 2027 | 31 December 2026 | **20 / 20 SP** |

## What changed from the plan

- **Added:** the launch readiness work in [PR #28](https://github.com/r-json/CoreFlow/pull/28), [PR #29](https://github.com/r-json/CoreFlow/pull/29), [PR #31](https://github.com/r-json/CoreFlow/pull/31) and [PR #32](https://github.com/r-json/CoreFlow/pull/32) to [PR #42](https://github.com/r-json/CoreFlow/pull/42). An audit of the live site on 1 January 2027 found problems that had to be fixed before inviting the public.
- **Moved earlier:** US-13, because Milestone M3 depends on it.
- **Not done:** publishing `0.1.1` to npm. It was due in Week 1 and needs the owner's npm account.

## Milestones

| Milestone | State |
| --- | --- |
| M1, packages published | **Open.** crates.io is done. npm waits for its trusted publisher |
| M2, scaffold works in CI | Met in Sprint 2 |
| M3, recorded RPC cases and property tests | **Met** |
| M4, Testnet runs, guides and `v0.2.0-alpha` | Week 4. The seeded fault part is done |
