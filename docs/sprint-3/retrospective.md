# CoreFlow — Sprint 3 Retrospective

**Sprint period:** 4 to 9 January 2027

## 1. What happened

| Area | Findings |
| --- | --- |
| **What went well** | 1. The RPC tests have more recorded cases than required, and the seeded fault check is in place.<br>2. Small releases worked. Each launch change was tested, merged and checked on the live site before the next one.<br>3. Trying to break things found real problems: simultaneous sign-ups, a dropped reply from Stellar, and two admins acting at the same moment. |
| **What did not go well** | 1. The site went live in Sprint 2 with two critical and several high problems. The audit should have come first.<br>2. Hours were not tracked.<br>3. npm `0.1.1` is still not published, two weeks late.<br>4. The dark theme problem was on the live site until a review of screenshots found it. |
| **Why** | Sprint 2 tested that sign-up works, not how it could be misused. Later work started from a list of threats, with a test for each one that can be tested. |

## 2. Actions from Sprint 2

| Action | Result |
| --- | --- |
| ACT-S3-00, onboard first outside builders | Not started. It waits for the launch checklist |
| ACT-S3-01, publish npm `0.1.1` | **Open.** Needs the owner's npm account |
| ACT-S3-02, check RPC formats in Stellar's documentation first | Done |
| ACT-S3-03, at least 12 recorded RPC cases | Done, 16 |
| ACT-S3-04, one shared corpus for both languages | Done |
| ACT-S3-05, test failed and repeated requests | Done. Sign-in and treasury tests cover failures and simultaneous requests |

## 3. Actions for Sprint 4

| Action ID | Improvement | Owner | Done when |
| --- | --- | --- | --- |
| **ACT-S4-01** | Add the npm trusted publisher and publish `0.1.1` | Arjay Rosel | `clean-install` is green |
| **ACT-S4-02** | Finish the owner steps in the launch checklist | Arjay Rosel | Every item under "Must be done" is ticked |
| **ACT-S4-03** | Decide whether the storage rent threshold becomes a setting | Arjay Rosel | Built in [PR #45](https://github.com/r-json/CoreFlow/pull/45). Released with `v0.2.0-alpha` |
| **ACT-S4-04** | Two Testnet runs from a scaffolded project, with archived evidence | Arjay Rosel | Three runs are in `docs/evidence/scaffold-runs`. The attested build is still to run |
| **ACT-S4-05** | Write down hours while working | Arjay Rosel | Sprint 4 reports real effort |
| **ACT-S4-06** | Test the site with a real screen reader | Arjay Rosel | Findings are logged |
