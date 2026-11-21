# **Vedam Cohort Dashboard Feature Book**

## *Product behaviour and delivery reference*

This dashboard will help students follow the 180-day software cohort and help the operating team run teaching, contribution reviews, rewards and graduation. This book explains how each feature should behave, who can use it, what it changes and how the team will know it works.

The specification is based on the updated cohort workbook. Existing programme rules are retained where consistent. New dashboard behaviour is a product proposal. Unresolved policy values stay visible and block the affected live action until the programme owner approves them.

## **Use the three documents together**

* The Excel PRD gives the scope, requirement summaries, owners, acceptance checks and open decisions.  
* This feature book explains the complete user behaviour, rules and exceptions for all 38 features.  
* The IA PDF maps all 47 pages, role boundaries, inputs, actions and outgoing routes. Matching IDs connect the documents.

## **Scope**

The product covers software learning, open-source contributions and programme operations. Robotics, electronics, drones, wearable hardware and commercial freelancing workflows are outside this design. Public information, private learning records and confidential support have different access rules.

## **Specification status**

Version 1.0. Prepared 10 November 2026 for product, design, engineering and programme leadership. The documents describe a proposed product; they do not claim that the dashboard has been built or that budgets, providers or policies have been approved.

# **Feature directory 1**

Feature IDs are shared with the Excel PRD and the IA PDF. Page IDs identify application pages, not page numbers in this Word file.

| Feature | Name | Pages |
| :---- | :---- | :---- |
| F01 | Explore the programme | P01 P02 P03 |
| F02 | Sign in and link an identity | P06 X02 |
| F03 | Apply and manage admission | P06 A02 |
| F04 | Complete onboarding and diagnostics | S06 W13 |
| F05 | Follow the roadmap and sessions | S01 S02 S04 S05 |
| F06 | Publish clear daily missions | S03 W04 |
| F07 | Submit and review learning evidence | S03 W03 |
| F08 | Choose a track and form a pod | S06 S07 W02 |
| F09 | Work with the pod | S07 W02 |
| F10 | Request help and accommodations | X03 W14 |
| F11 | Find suitable issues | S08 W05 |
| F12 | Track GitHub contributions | S09 S10 A06 |
| F13 | Run the contribution verification queue | W06 W07 S10 |
| F14 | Score quality and approve a tier | W07 |
| F15 | Issue and correct contribution awards | W07 S11 |
| F16 | Appeal a contribution decision | S10 W08 |
| F17 | Understand the wallet | S11 |
| F18 | Browse confirmed rewards | S12 W09 |
| F19 | Reserve and fulfill a reward | S12 S13 W10 |

# **Feature directory 2**

Feature IDs are shared with the Excel PRD and the IA PDF. Page IDs identify application pages, not page numbers in this Word file.

| Feature | Name | Pages |
| :---- | :---- | :---- |
| F20 | Receive and reconcile inventory | W09 |
| F21 | Manage budgets and procurement | W11 |
| F22 | Run sessions and speaker logistics | S05 W12 |
| F23 | Incubate and verify student projects | S14 W05 |
| F24 | Assess milestones and capstones | S06 S15 W13 |
| F25 | Build a private and public portfolio | S16 P04 A05 |
| F26 | Recognize verified contributions | S16 P04 A05 |
| F27 | Receive useful notifications | X01 A05 |
| F28 | Publish public and cohort content | P01 P02 P03 P05 A05 |
| F29 | Report programme health | W01 A03 |
| F30 | Configure and run a cohort | A01 S02 |
| F31 | Grant scoped roles and access | A02 A08 |
| F32 | Version policies and approvals | A04 P05 |
| F33 | Import and reconcile source data | A06 |
| F34 | Inspect the audit trail | A07 |
| F35 | Continue after graduation | S16 A01 |
| F36 | Manage personal and system settings | X02 A08 |
| F37 | Activate future benefits | S12 W09 W12 |
| F38 | Resolve operational approvals | A04 W11 W09 |

# **Product model and programme rules**

## **One learning programme with separate records**

A member follows one primary track after placement. Each workshop connects to a mission, a small build, a deliberate failure case and evidence. Learning submissions record progress. Contribution claims separately request recognition for genuine eligible merged PRs. Accepting learning evidence never writes an award to the wallet.

## **Keep planned and live values separate**

The source workbook contains planning assumptions. The dashboard must not turn proposed merchandise quantities into received stock or a draft speaker estimate into a booking. An import creates drafts and an operator confirms real events with the required evidence.

## **Rules that shape the interface**

* The plan contains 180 days, 26 sessions and four software tracks. Full weeks total 390 planned minutes; the final five days total 360\.  
* The quality rubric has weights of 30, 25, 20, 15 and 10\. An award requires at least 75 points with no critical integrity or safety failure.  
* B3 and B4 require two independent reviews. B4 also requires senior review. Owners and conflicted reviewers recuse.  
* VC is held with stock at reservation and debited only at confirmed fulfillment. XP persists and is not spent.  
* The current source disagrees on B1 XP: 100 versus 150\. B1 issuance must wait for an approved policy version.  
* The Day 179 technical defense and Day 180 graduation assess learning and handover. External merge timing does not block the learning transcript.

## **Data ownership**

The sheet supplies approved learning plans and policy references. The dashboard owns live evidence, decisions, wallet entries, stock events and role grants. GitHub supplies identity and merge evidence. Integration workers cannot authorize awards or change policy.

## **Cross-Module Critical Workflows**

The following lifecycle chains span across multiple features and developer modules. Each chain represents cross-module data flow and operational dependencies; **they do not change underlying developer module ownership** (as defined in [`docs/TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md)).

> [!WARNING]
> **Anti-Simplification Notice:** None of these critical flows may be simplified into naive CRUD or unverified happy paths. Verification, independent sign-offs, recusal checks, ledger holds, and append-only audits are mandatory throughout.

1. **Admissions and Placement (Modules 2, 3, 4, 10)**  
   `Application (F03) → Onboarding (F04) → Readiness / Diagnostics (F04) → Track Placement (F08 / F30) → Pod Assignment (F08 / F09)`  
   *Applicant verified, baseline workstation setup completed, diagnostic practical assessed, authoritative placement recorded, and mentor pod assigned.*

2. **Learning (Modules 3, 4)**  
   `Mission / Session (F05 / F06) → Learning Submission (F07) → Review / Feedback (F07 / F09) → Revision / Resubmission (F07) → Acceptance (F07)`  
   *Milestones and missions guide learning; mentors review evidence and unblock learners. Acceptance validates learning progress but never directly issues contribution awards.*

3. **Contribution and Awards (Modules 5, 6, 10)**  
   `GitHub Evidence (F12) → Unique Contribution Claim (F13) → Eligibility Evaluation (F14) → Independent Verification (F15) → Quality Scoring (F15) → Required Reviews (F15 / F38) → Award Decision (F15) → XP / VC Ledger Entry (F17)`  
   *Pull requests from eligible repositories are verified against quality rubrics. B3/B4 require two independent reviews (plus senior signoff for B4). Idempotent decision issues non-spendable XP and redeemable VC to append-only ledgers.*

4. **Appeals and Corrections (Modules 5, 6, 10)**  
   `Original Decision (F15 / F18) → Appeal (F16) → Independent Review (recusal when applicable) (F16) → Final Decision (F16) → Correction / Reversal (if needed) (F15 / F17) → Audit Record (F34)`  
   *Original reviewers and decision makers strictly recuse. Corrections create linked reversal rows in append-only ledgers rather than mutating historic rows.*

5. **Rewards and Fulfillment (Modules 6, 10)**  
   `Catalogue (F18) → Inventory Eligibility (F19) → Reservation + VC Hold (F20) → Fulfillment Confirmation (F20) → Final VC Debit (F17 / F20)`  
   *Available VC = posted VC − active holds. Holds lock both VC and physical/digital stock at reservation. VC is permanently debited only upon confirmed fulfillment. Cancellation or expiration releases holds back to available balance and stock.*

6. **Inventory and Finance (Modules 6, 10)**  
   `Stock Proposal (F19) → Approval (F21 / F38) → Procurement / Commitment (F21) → Receipt Verification (F19) → Actual / Reconciliation (F21)`  
   *Proposed merchandise quantities are never redeemable stock. Independent receiving and reconciliation verify physical stock before items become available in the catalogue.*

7. **Graduation and Alumni (Modules 7, 8, 2, 4)**  
   `Graduation Assessment (F24) → Graduation (F24 / F35) → Portfolio / Consent (F25 / F26) → Alumni Continuity (F35)`  
   *Day 179 technical defense and Day 180 milestone verify graduation. Graduation preserves complete lifetime XP and portfolio history, respects item-level publication consent, and must never automatically grant mentor or staff permissions.*

# **Roles and visibility 1**

Permissions combine a capability with a record scope. A role name alone does not grant access to every student, cohort, wallet or support case. One person may hold several approved grants, with conflict checks for each action.

| Role | Scope and permitted work | Boundary |
| :---- | :---- | :---- |
| PUB Public visitor | Published pages only. Read approved programme, events, policies and consented showcases. | No roster, wallet, evidence or internal reports. |
| APP Applicant | Own application. Apply, verify institutional identity and see own decision. | No cohort access before admission. |
| STU Student and graduate | Own records and enrolled cohort. Learn, submit work, claim contributions and redeem confirmed offers. | No other member wallet or private assessment. |
| MEN Pod mentor | Assigned pods and learners. Review learning evidence, unblock learners and recommend readiness. | No authority to approve own contribution awards. |
| TRL Track lead | Assigned tracks. Curate technical tasks, advise placement and inspect track progress. | Scoring requires a separate independent assignment. |
| CUR Curriculum lead | Assigned cohorts. Draft and publish learning content and run milestone assessments. | No reward grants through task completion. |
| TEC Technical lead | Assigned repositories and projects. Review repository readiness, technical standards and project admission. | Cannot approve own project rewards. |
| SCR Independent scorer | Assigned unconflicted cases. Verify merge evidence, complete rubric and recommend a tier. | Cannot score own or conflicted work. |
| VER Verification lead | Contribution programme. Assign reviewers and finalize awards after required signoffs. | Cannot bypass conflicts, policy versions or duplicate checks. |

# **Roles and visibility 2**

Permissions combine a capability with a record scope. A role name alone does not grant access to every student, cohort, wallet or support case. One person may hold several approved grants, with conflict checks for each action.

| Role | Scope and permitted work | Boundary |
| :---- | :---- | :---- |
| APL Appeals panel | Assigned appeal cases. Review original decision and issue an independent remedy. | Original decision makers recuse. |
| OPS Event operations | Assigned sessions and events. Manage venue, attendance, speaker briefs and delivery records. | No default wallet or procurement approval access. |
| INV Rewards custodian | Inventory and redemption operations. Receive stock, propose offers, reserve and fulfill approved requests. | Independent receiving or fulfillment checks use another actor. |
| FIN Finance lead | Approved financial scope. Review quotes, budgets, VC reconciliation and procurement. | Cannot turn unreceived proposed units into available stock. |
| COM Community publisher | Approved public and cohort content. Draft announcements and consented recognition. | Cannot publish private records or change scoring. |
| GOV Council and faculty | Assigned programme oversight. Approve policy, budgets and exceptional escalations. | Private welfare access requires explicit case responsibility. |
| SYS Platform administrator | Technical administration. Manage technical configuration and approved role assignments. | No implicit grading, wallet adjustment or welfare authority. |
| SVC Integration worker | Narrow service permissions. Import approved content and reconcile GitHub evidence. | Cannot publish policy or authorize awards. |

## **Public visibility**

Public pages show reviewed programme summaries, approved event information, published rules and selected consented showcases. Personal contact details, wallet balances, private evidence, raw rubrics, investigation records, finances and support notes remain private.

# **F01 Explore the programme**

Requirement R01   \|   Core scope   \|   Primary user: Public visitor

Pages: P01 P02 P03

Help a prospective member understand the 180-day software cohort and decide whether to apply.

## **How it works**

1\. Open the programme overview.

2\. Read phases and four track summaries.

3\. Check session information and eligibility.

4\. Open application or a published event.

## **Rules and boundaries**

* Publish only reviewed summaries.  
* Show relative days until launch dates are approved.  
* Label proposed speakers and offers clearly.

## **When something goes wrong**

An unpublished or cancelled event shows a clear status without exposing staff notes.

## **Acceptance checks**

* A visitor can find eligibility and programme duration without signing in.  
* Draft sessions never appear publicly.  
* Every apply link opens P06.

*Source basis: 00 Read Me; 01 Cohort Model; 02 Sessions.*

# **F02 Sign in and link an identity**

Requirement R02   \|   Core scope   \|   Primary user: Applicant or member

Pages: P06 X02

Give every person one account and a reliable link to their institutional and GitHub identity.

## **How it works**

1\. Sign in using the approved identity provider.

2\. Verify institutional affiliation.

3\. Connect GitHub with the minimum required scope.

4\. Resolve an existing-account match before continuing.

## **Rules and boundaries**

* Use immutable GitHub user IDs rather than handles for award identity.  
* A changed handle must keep the same member history.  
* Staff access requires an approved role assignment.

## **When something goes wrong**

A duplicate identity is held for review. Failed GitHub linking leaves ordinary learning access available.

## **Acceptance checks**

* The same institutional identity cannot create two active members.  
* A GitHub rename preserves past claims.  
* Revoked staff access stops on the next authorized request.

*Source basis: 06 Team SOPs rows 5 and 21; 11 PR Verification row 6\.*

# **F03 Apply and manage admission**

Requirement R03   \|   Core scope   \|   Primary user: Applicant and admissions operator

Pages: P06 A02

Manage the first mixed-year intake and later first-year-only intakes without losing application history.

## **How it works**

1\. Enter year, institutional details and consent.

2\. Save and submit application.

3\. Operator checks eligibility and duplicate records.

4\. Applicant receives accepted, needs information or declined status.

## **Rules and boundaries**

* Cohort 01 accepts Year 1 and Year 2\.  
* Later intakes admit new first-years only.  
* A low diagnostic score triggers support rather than automatic exclusion.

## **When something goes wrong**

An unknown affiliation remains pending. An operator must give a reason for a decline.

## **Acceptance checks**

* Applicants see only their own application.  
* An ineligible later-cohort year cannot be silently admitted.  
* Accepted members receive the correct cohort membership.

*Source basis: 00 Read Me; 06 Team SOPs rows 5-6; 20 Annual Continuity.*

# **F04 Complete onboarding and diagnostics**

Requirement R04   \|   Core scope   \|   Primary user: Student and assessment lead

Pages: S06 W13

Place learners by demonstrated readiness while keeping the first 28 days appropriately differentiated.

## **How it works**

1\. Read setup checklist.

2\. Complete the diagnostic practical.

3\. Submit Git, code and debugging evidence.

4\. Receive foundation or accelerated guidance and a reattempt plan.

## **Rules and boundaries**

* Readiness can override academic year.  
* Setup failure must have a supported alternative.  
* Diagnostic results remain private to the student and assigned staff.

## **When something goes wrong**

An incomplete practical shows the missing evidence and a supported reattempt path.

## **Acceptance checks**

* A student can reopen feedback and the current pathway.  
* Low readiness does not create an automatic rejection.  
* Each pathway change records its reason and author.

*Source basis: 01 Cohort Model; 06 Team SOPs rows 6-8.*

# **F05 Follow the roadmap and sessions**

Requirement R05   \|   Core scope   \|   Primary user: Student

Pages: S01 S02 S04 S05

Show the next relevant learning action without presenting all four track assignments as daily obligations.

## **How it works**

1\. Open the current cohort day.

2\. See phase, next session and workload.

3\. Open the assigned mission or session detail.

4\. Review prerequisites and catch-up options.

## **Rules and boundaries**

* Show one primary track after placement.  
* Preserve 180 days and 26 sessions.  
* Scheduled workshops are included in the daily time allowance.

## **When something goes wrong**

Before launch show orientation. During a pause show the revised calendar and reason.

## **Acceptance checks**

* The same approved calendar drives home, roadmap and sessions.  
* Days 1-28 show the correct readiness route.  
* A missed session has an asynchronous alternative when provided.

*Source basis: 00 Read Me; 02 Sessions; 03 Daily Missions.*

# **F06 Publish clear daily missions**

Requirement R06   \|   Core scope   \|   Primary user: Curriculum and track leads

Pages: S03 W04

Turn the approved plan into versioned tasks with a clear build target and completion evidence.

## **How it works**

1\. Draft day, track and difficulty.

2\. Add prerequisites, starter, failure case and evidence.

3\. Preview student view.

4\. Publish an approved version and notify affected learners.

## **Rules and boundaries**

* Use 390 minutes per full week and 360 minutes in the final five days as planning defaults.  
* Electives replace work.  
* Publishing a revision preserves earlier submissions.

## **When something goes wrong**

Missing prerequisites or an invalid track link blocks publication. A deadline change preserves its audit trail.

## **Acceptance checks**

* Every published mission has an objective and evidence requirement.  
* Students see only the relevant required track task.  
* A revision does not erase old evidence.

*Source basis: 02 Sessions; 03 Daily Missions; 04 Track Matrix.*

# **F07 Submit and review learning evidence**

Requirement R07   \|   Core scope   \|   Primary user: Student and assigned mentor

Pages: S03 W03

Record learning progress separately from redeemable contribution rewards.

## **How it works**

1\. Open the assigned task.

2\. Save a draft with links, explanation and test evidence.

3\. Submit a version.

4\. Mentor accepts or requests changes with feedback.

5\. Student revises and resubmits.

## **Rules and boundaries**

* Learning acceptance never issues contribution XP or VC.  
* Keep each submitted version.  
* Private repository links remain restricted and are never copied to the public showcase.

## **When something goes wrong**

A broken link or interrupted upload keeps the draft. A stale reviewer version cannot overwrite a newer submission.

## **Acceptance checks**

* Accepted evidence changes learning progress only.  
* A learner can see the full feedback history.  
* An unassigned mentor cannot read another pod submission.

*Source basis: 03 Daily Missions; 06 Team SOPs row 26; 10 VC Policy row 7\.*

# **F08 Choose a track and form a pod**

Requirement R08   \|   Core scope   \|   Primary user: Student and track lead

Pages: S06 S07 W02

Use station trials and readiness evidence to place students into one suitable software track and a mixed-year pod.

## **How it works**

1\. Watch four discovery demonstrations.

2\. Submit two trials and ranked preferences.

3\. Lead checks readiness and mentor capacity.

4\. Confirm primary track and pod by Day 35\.

5\. Request a supported transfer until Day 49\.

## **Rules and boundaries**

* The four tracks remain Web and Apps, Python and AI, Systems and DevOps, Developer Tools.  
* Seniority does not automatically confer mentor powers.  
* Keep assignment history on transfer.

## **When something goes wrong**

A full track or unmet prerequisite shows an alternative and bridge plan rather than a silent reassignment.

## **Acceptance checks**

* Placement records preference, readiness and responsible lead.  
* A transfer changes future missions while preserving past work.  
* Students do not receive four compulsory track tasks.

*Source basis: 01 Cohort Model; 02 Sessions S04-S05; 21 Risk Register.*

# **F09 Work with the pod**

Requirement R09   \|   Core scope   \|   Primary user: Student and mentor

Pages: S07 W02

Give a pod a shared working space with responsibilities, office hours and actionable blockers.

## **How it works**

1\. Read pod charter and member roles.

2\. Add a technical blocker.

3\. Book or join an office hour.

4\. Mentor records the next action.

5\. Close the blocker when the learner confirms progress.

## **Rules and boundaries**

* Expose only appropriate cohort contact details.  
* Mentors see assigned learners.  
* Office-hour work replaces planned help or review time.

## **When something goes wrong**

An unanswered blocker shows its age and escalation owner. Confidential welfare information moves to W14.

## **Acceptance checks**

* A learner can find the current mentor and next office hour.  
* A blocker has an owner and next step.  
* Pod pages never show another member wallet or confidential support notes.

*Source basis: 05 Team Roles; 06 Team SOPs rows 14-15; 07 Operating Cadence.*

# **F10 Request help and accommodations**

Requirement R10   \|   Core scope   \|   Primary user: Student and authorized support owner

Pages: X03 W14

Offer technical help, exam flexibility and confidential support through separate access scopes.

## **How it works**

1\. Choose technical help or private support.

2\. Describe the need and safe contact preference.

3\. Route to an appropriate owner.

4\. Agree an extension, campus-lab fallback or follow-up.

5\. Close with a visible outcome.

## **Rules and boundaries**

* Private support notes are case-restricted.  
* Extensions do not create paid points.  
* Show only the accommodation needed on ordinary learning pages.

## **When something goes wrong**

A sensitive report is never placed in a public pod thread. Students see how to escalate an unanswered case.

## **Acceptance checks**

* A general mentor cannot open an unassigned confidential case.  
* An extension updates the correct mission deadline.  
* Exported cohort reports exclude confidential case text.

*Source basis: 05 Team Roles row 11; 06 Team SOPs rows 14-15; 21 Risk Register.*

# **F11 Find suitable issues**

Requirement R11   \|   Core scope   \|   Primary user: Student and issue curator

Pages: S08 W05

Provide authentic, scoped contribution opportunities and show whether they are reward eligible.

## **How it works**

1\. Filter by track, difficulty and repository.

2\. Read scope, setup and acceptance criteria.

3\. Check claim status and upstream etiquette.

4\. Record intended work or open the upstream issue.

## **Rules and boundaries**

* A claim is local coordination, not an upstream assignment promise.  
* Respect external maintainer rules.  
* Clearly distinguish practice, listed and verified repositories.

## **When something goes wrong**

A stale or already claimed issue is flagged. Learners can choose a learning task while maintainers respond.

## **Acceptance checks**

* Each issue shows its repository category and eligibility date.  
* Practice issues never promise VC.  
* A stale claim cannot silently block an issue forever.

*Source basis: 06 Team SOPs rows 16-18; 08 Repo Governance.*

# **F12 Track GitHub contributions**

Requirement R12   \|   Core scope   \|   Primary user: Contributor and verification worker

Pages: S09 S10 A06

Bring authoritative merge and identity evidence into a claim without treating a webhook as an award approval.

## **How it works**

1\. Paste a PR URL or review a detected PR.

2\. Resolve repository and immutable author ID.

3\. Fetch merged state and merge time.

4\. Add issue, test and attribution context.

5\. Submit a unique contribution claim.

## **Rules and boundaries**

* Closed is different from merged.  
* Signed webhook delivery and reconciliation must tolerate retries.  
* A GitHub import cannot authorize XP or VC.

## **When something goes wrong**

Rate limits, deleted repositories and unavailable evidence produce a retry or manual-review state.

## **Acceptance checks**

* Repeated events create one contribution record.  
* An unmerged PR can be tracked but cannot earn credits.  
* A renamed GitHub account matches its immutable identity.

*Source basis: 11 PR Verification R01-R04; 10 VC Policy row 21\.*

# **F13 Run the contribution verification queue**

Requirement R13   \|   Core scope   \|   Primary user: Verification lead

Pages: W06 W07 S10

Route each claim through the required evidence checks and independent reviewers.

## **How it works**

1\. Check membership, merge and repository eligibility.

2\. Screen authenticity and duplicate work.

3\. Assign unconflicted scorers.

4\. Request missing evidence or hold a case.

5\. Finalize only after required reviews.

## **Rules and boundaries**

* Use eligibility effective on the merge date.  
* A newly verified repo does not retro-credit older PRs.  
* Conflicts block assignment and final approval.

## **When something goes wrong**

An integrity hold stays private and includes a reason, owner and appeal route.

## **Acceptance checks**

* A claim missing merge evidence cannot reach award approval.  
* A scorer cannot self-assign a conflicted case.  
* The student sees status and a safe explanation.

*Source basis: 06 Team SOPs rows 21-24 and 29; 11 PR Verification.*

# **F14 Score quality and approve a tier**

Requirement R14   \|   Core scope   \|   Primary user: Independent scorer

Pages: W07

Use the published quality rubric and engineering scope to make a reasoned, reviewable decision.

## **How it works**

1\. Read the diff, issue, tests and discussion.

2\. Enter five criterion scores and reasons.

3\. Check the quality threshold.

4\. Recommend B1 to B4.

5\. Collect second and senior review where required.

## **Rules and boundaries**

* Weights are 30, 25, 20, 15 and 10\.  
* Passing requires at least 75 with no critical integrity or safety failure.  
* B3 and B4 require two independent reviews; B4 also requires senior review.

## **When something goes wrong**

Missing evidence returns the case for clarification. A large diff alone never determines tier.

## **Acceptance checks**

* Scores cannot exceed their criterion maxima.  
* B3 or B4 cannot finalize with one review.  
* Each decision records policy version, rationale and independent signoffs.

*Source basis: 09 Quality & Tiers; 06 Team SOPs rows 22-23; 11 PR Verification R06-R07.*

# **F15 Issue and correct contribution awards**

Requirement R15   \|   Core scope   \|   Primary user: Verification lead

Pages: W07 S11

Issue one attributable award and preserve a clear history of later corrections.

## **How it works**

1\. Confirm all claim gates and policy version.

2\. Allocate one shared award across verified authors.

3\. Apply an eligible first-merge bonus once.

4\. Post award entries atomically.

5\. Use a linked reversal for a justified correction.

## **Rules and boundaries**

* Repository and PR identify one award.  
* Shared authors do not each receive the full reward.  
* B1 XP is blocked until the source conflict is resolved and a policy is approved.

## **When something goes wrong**

A retry returns the original result. A correction appends entries and cannot silently edit old transactions.

## **Acceptance checks**

* Two simultaneous approvals create one award.  
* Coauthor shares total one approved award.  
* B1 awards cannot issue under an unresolved policy version.

*Source basis: 09 Quality & Tiers; 10 VC Policy rows 10-21; 11 PR Verification R08-R09.*

# **F16 Appeal a contribution decision**

Requirement R16   \|   Core scope   \|   Primary user: Student and independent appeals panel

Pages: S10 W08

Allow a member to challenge a tier, rejection, attribution or integrity decision with a reasoned response.

## **How it works**

1\. Open the contribution decision.

2\. Submit grounds and additional evidence.

3\. Assign a panel independent of the original decision.

4\. Review both evidence sets.

5\. Record an upheld or changed decision and any linked remedy.

## **Rules and boundaries**

* Original decision makers recuse.  
* Acknowledgment target is three working days.  
* Target decision is ten days, with reasons for delay.

## **When something goes wrong**

An incomplete appeal remains a draft. Restricted investigation details are shared only with authorized case reviewers.

## **Acceptance checks**

* The original scorer cannot decide the appeal.  
* A changed award uses a linked correction.  
* The member can see the final reason and status history.

*Source basis: 06 Team SOPs row 30; 11 PR Verification R10.*

# **F17 Understand the wallet**

Requirement R17   \|   Core scope   \|   Primary user: Member and finance auditor

Pages: S11

Show spendable VC, active holds and persistent contribution XP in clearly separate balances.

## **How it works**

1\. Read posted VC balance and active holds.

2\. Open an award or redemption entry.

3\. See available VC after holds.

4\. Review persistent XP and balance history.

## **Rules and boundaries**

* Available VC equals posted balance minus active holds.  
* XP is non-spendable.  
* VC is an internal catalogue reference with no cash-out or transfer.

## **When something goes wrong**

A pending award is shown separately and does not increase the available balance.

## **Acceptance checks**

* A hold changes available VC without recording a final debit.  
* Fulfillment converts the hold into exactly one debit.  
* Spending VC does not reduce XP or leaderboard rank.

*Source basis: 10 VC Policy rows 6-8 and 23-28.*

# **F18 Browse confirmed rewards**

Requirement R18   \|   Core scope   \|   Primary user: Member and rewards custodian

Pages: S12 W09

Offer understandable item, size, price and availability information before a member reserves anything.

## **How it works**

1\. Browse published rewards.

2\. Open an item drawer with terms and variants.

3\. Check available stock and own VC.

4\. Select a confirmed variant or view coming-soon information.

## **Rules and boundaries**

* Proposed spreadsheet stock is not received inventory.  
* Required teaching remains accessible without VC.  
* Zero proposed price is not evidence of a free confirmed offer.

## **When something goes wrong**

Sold-out and unconfirmed offers disable reservation while preserving the member balance.

## **Acceptance checks**

* No draft quotation imports as redeemable stock.  
* A missing size cannot be reserved through another variant.  
* Item terms are snapshotted when a reservation is made.

*Source basis: 12 Gifts & Inventory; 13 Apparel Sizes; 14 Inventory SOP.*

# **F19 Reserve and fulfill a reward**

Requirement R19   \|   Core scope   \|   Primary user: Member and rewards custodian

Pages: S12 S13 W10

Reserve one real unit and the required VC together, then settle only after confirmed fulfillment.

## **How it works**

1\. Select item and variant.

2\. Check eligibility, available VC and actual stock in one transaction.

3\. Hold VC and reserve the unit.

4\. Verify the member and record handover acknowledgment.

5\. Finalize the debit or release both holds.

## **Rules and boundaries**

* Never permanently debit before fulfillment.  
* Expiration and failure release VC and stock together.  
* A substitute requires the member agreement.

## **When something goes wrong**

A last-unit race has one winner. Interrupted confirmations remain recoverable through the request ID.

## **Acceptance checks**

* Concurrent requests cannot oversell a unit.  
* A retry cannot debit twice.  
* Cancellation or failed handover restores the original reserved VC and stock correctly.

*Source basis: 10 VC Policy rows 24-28; 14 Inventory SOP rows 9-17.*

# **F20 Receive and reconcile inventory**

Requirement R20   \|   Core scope   \|   Primary user: Rewards custodian and independent checker

Pages: W09

Maintain an auditable stock record for each item and size through receipt, reservation, issue and quarantine.

## **How it works**

1\. Create a draft SKU and variants.

2\. Record actual delivery and quality inspection.

3\. Independent checker confirms accepted quantities.

4\. Publish confirmed availability.

5\. Reconcile physical counts and justified adjustments.

## **Rules and boundaries**

* Available equals received minus reserved, fulfilled and quarantined units.  
* Proposed quantities remain planning data.  
* Stock adjustments need a reason and separate checker.

## **When something goes wrong**

Damaged units enter quarantine. A mismatch suspends affected reservations until reconciled.

## **Acceptance checks**

* A proposed shipment adds zero available units.  
* Variant totals reconcile with item totals.  
* An actor cannot check their own receiving adjustment.

*Source basis: 13 Apparel Sizes; 14 Inventory SOP; 06 Team SOPs rows 31-32.*

# **F21 Manage budgets and procurement**

Requirement R21   \|   Core scope   \|   Primary user: Finance lead and council

Pages: W11

Separate proposed, approved, committed and actual spending while reconciling reward obligations.

## **How it works**

1\. Review guest and stock planning assumptions.

2\. Collect itemized quotes.

3\. Request independent budget approval.

4\. Record commitment and actual invoice.

5\. Reconcile VC, stock outflow and funding each month.

## **Rules and boundaries**

* Nine external guest slots use proposed all-in ranges.  
* No booking or purchase is implied by an estimate.  
* Financial exports are restricted to approved roles.

## **When something goes wrong**

An over-budget quote returns for a decision. Missing invoices remain visibly unresolved.

## **Acceptance checks**

* A draft quote cannot become an approved expense without a signoff.  
* Committed and actual spend remain separate.  
* Monthly reports explain earned, held, spent and outstanding VC.

*Source basis: 15 Speaker Costs; 16 Master Budget; 17 VC Economics; 06 Team SOPs row 39\.*

# **F22 Run sessions and speaker logistics**

Requirement R22   \|   Core scope   \|   Primary user: Speaker liaison and event operations

Pages: S05 W12

Connect each learning session to its instructor brief, delivery logistics and student resources.

## **How it works**

1\. Prepare objectives and workshop starter.

2\. Confirm speaker and approved budget if external.

3\. Check venue, AV, travel and accessibility.

4\. Deliver the session and collect questions.

5\. Publish permitted resources and follow-up mission.

## **Rules and boundaries**

* Attendance is learning evidence only.  
* Recordings require consent.  
* Student pages never expose private travel, payment or speaker contact records.

## **When something goes wrong**

A speaker cancellation selects the internal backup practical and updates affected learners.

## **Acceptance checks**

* Unconfirmed speakers remain labelled proposed.  
* Private logistics are invisible in S05 and P03.  
* A reschedule updates calendar and notifications consistently.

*Source basis: 02 Sessions; 05 Team Roles rows 16-17; 06 Team SOPs rows 9-12.*

# **F23 Incubate and verify student projects**

Requirement R23   \|   Core scope   \|   Primary user: Student owner and independent project panel

Pages: S14 W05

Support useful student-created software while keeping community listing separate from reward eligibility.

## **How it works**

1\. Choose builder or upstream route.

2\. Submit purpose, license, working example and contributor docs.

3\. List an eligible project after Day 90\.

4\. Request independent verified status.

5\. Record activation date and ongoing review.

## **Rules and boundaries**

* Listing alone grants no scoring eligibility.  
* Project owners cannot score their own repo.  
* Eligibility is effective-dated and reviewable.

## **When something goes wrong**

An incomplete project stays in incubation. Revocation affects future eligibility through a recorded policy decision.

## **Acceptance checks**

* No student listing activates before Day 91\.  
* A listed repo cannot earn awards until verified.  
* A pre-activation merge does not gain retroactive credit.

*Source basis: 08 Repo Governance; 06 Team SOPs rows 27-28.*

# **F24 Assess milestones and capstones**

Requirement R24   \|   Core scope   \|   Primary user: Assessment lead and capstone panel

Pages: S06 S15 W13

Record competence, technical defense and handover without making external merge speed a graduation requirement.

## **How it works**

1\. Publish rubric and evidence expectations.

2\. Collect milestone or capstone submission.

3\. Assign an unconflicted evaluator.

4\. Record feedback and any reattempt.

5\. Sign final learning outcome and handover.

## **Rules and boundaries**

* Key milestones include Days 7, 35, 84, 126, 175, 179 and 180\.  
* Day 179 is technical defense.  
* Day 180 is graduation and community transition.

## **When something goes wrong**

Missing external merges do not block the learning transcript. Missing competence evidence gets a clear remediation path.

## **Acceptance checks**

* An evaluator cannot sign a conflicted capstone.  
* The final rubric includes individual explanation and failure evidence.  
* Graduation status and reward eligibility remain separate.

*Source basis: 00 Read Me rows 24-26; 02 Sessions S26; 06 Team SOPs row 40\.*

# **F25 Build a private and public portfolio**

Requirement R25   \|   Core scope   \|   Primary user: Member and community publisher

Pages: S16 P04 A05

Let a learner assemble evidence and choose exactly what becomes visible outside the cohort.

## **How it works**

1\. Select accepted learning and contribution evidence.

2\. Draft a portfolio summary.

3\. Preview the public fields.

4\. Give item-level publication consent.

5\. Publisher approves the selected showcase.

## **Rules and boundaries**

* Private evidence and internal reviewer notes stay private.  
* Consent can be withdrawn.  
* A public portfolio is optional.

## **When something goes wrong**

A withdrawn or removed artifact is unpublished without erasing its private learning history.

## **Acceptance checks**

* Public preview contains no wallet, contact, rubric or support data.  
* Withdrawal removes the public record and invalidates public caches.  
* Publication records consent and publisher.

*Source basis: 05 Team Roles row 18; 21 Risk Register; 20 Annual Continuity.*

# **F26 Recognize verified contributions**

Requirement R26   \|   Enhancement scope   \|   Primary user: Member and community lead

Pages: S16 P04 A05

Celebrate verified work while keeping rankings independent of merchandise spending and artificial engagement.

## **How it works**

1\. Read the recognition rules.

2\. View verified XP categories.

3\. Review own included contributions.

4\. Choose public identity consent.

5\. Publish an approved recognition period.

## **Rules and boundaries**

* Ranks use verified contribution XP.  
* Stars, followers and attendance do not create contribution rank.  
* Provide newcomer and alumni views where approved.

## **When something goes wrong**

A privacy opt-out hides identity from public views. A reversed award updates affected rankings.

## **Acceptance checks**

* VC spending never lowers rank.  
* Unverified work cannot inflate contribution XP.  
* Public recognition obeys member consent.

*Source basis: 10 VC Policy row 22; 20 Annual Continuity.*

# **F27 Receive useful notifications**

Requirement R27   \|   Core scope   \|   Primary user: Member and assigned staff

Pages: X01 A05

Send relevant reminders and decisions to the right people without leaking sensitive case content.

## **How it works**

1\. Create a notification from an approved event.

2\. Resolve recipient scope.

3\. Deliver to the in-app inbox.

4\. Open an authorized deep link.

5\. Mark read or adjust optional preferences.

## **Rules and boundaries**

* Required decisions remain visible in app.  
* External email channels are optional integration proposals.  
* Confidential notifications use neutral previews.

## **When something goes wrong**

A failed delivery retries without duplicating the event. Unauthorized deep links show an access-safe response.

## **Acceptance checks**

* A pod message does not reach unrelated cohorts.  
* A staff role removal invalidates sensitive deep links.  
* Unread state is stored per recipient.

*Source basis: 07 Operating Cadence; 06 Team SOPs; proposed dashboard behavior.*

# **F28 Publish public and cohort content**

Requirement R28   \|   Core scope   \|   Primary user: Community publisher and approved content owner

Pages: P01 P02 P03 P05 A05

Maintain a clear separation between public information, enrolled-cohort resources and internal records.

## **How it works**

1\. Draft content with an audience.

2\. Preview the exact public or cohort view.

3\. Check consent and approval needs.

4\. Publish a version.

5\. Withdraw or replace it with a traceable revision.

## **Rules and boundaries**

* Every object has an explicit audience.  
* No internal page becomes public by changing its URL.  
* Private fields are excluded by the server, exports and search index.

## **When something goes wrong**

A missing consent or review blocks publication. Old URLs resolve to an appropriate withdrawn state.

## **Acceptance checks**

* Draft content is absent from public search.  
* A published version has an owner and revision history.  
* Cohort-only attachments cannot be downloaded anonymously.

*Source basis: 00 Read Me; 05 Team Roles row 18; 22 Sources & Notes.*

# **F29 Report programme health**

Requirement R29   \|   Core scope   \|   Primary user: Programme director and scoped leads

Pages: W01 A03

Show actionable learning, review and operating measures with clear definitions and privacy limits.

## **How it works**

1\. Choose cohort, track and reporting window.

2\. Review learning completion, blockers and queue age.

3\. Drill into authorized records.

4\. Compare workload and milestone readiness.

5\. Export a role-scoped report.

## **Rules and boundaries**

* Separate learning completion from approved contributions.  
* Exclude confidential support narratives.  
* Display data freshness and denominator definitions.

## **When something goes wrong**

Missing data is shown as unknown rather than zero. Small groups use privacy-safe summaries.

## **Acceptance checks**

* A track lead cannot export another track roster.  
* Completion rates use eligible published assignments.  
* Replayed GitHub events do not inflate counts.

*Source basis: 07 Operating Cadence; 21 Risk Register; proposed reporting design.*

# **F30 Configure and run a cohort**

Requirement R30   \|   Core scope   \|   Primary user: Programme director and curriculum lead

Pages: A01 S02

Turn relative programme days into a controlled calendar and carry the approved plan into future cohorts.

## **How it works**

1\. Create a draft cohort and import plan.

2\. Set intake, start date and timezone.

3\. Validate 180 days, sessions and assignments.

4\. Approve and publish the calendar.

5\. Pause or revise future dates with an impact preview.

## **Rules and boundaries**

* Preserve past records and content versions.  
* Later intakes use first-year eligibility.  
* Timezone and calendar changes are explicit programme decisions.

## **When something goes wrong**

A missing timezone or inconsistent day mapping blocks launch. A pause produces revised future dates and notices.

## **Acceptance checks**

* All learning pages derive the same programme day.  
* Duplicate day or session IDs fail validation.  
* Pausing does not erase submissions or earned balances.

*Source basis: 00 Read Me; 01 Cohort Model; 20 Annual Continuity.*

# **F31 Grant scoped roles and access**

Requirement R31   \|   Core scope   \|   Primary user: Council and platform administrator

Pages: A02 A08

Match the operating team responsibilities to enforceable, revocable permissions.

## **How it works**

1\. Choose a named member and approved role.

2\. Set cohort, track, pod or case scope.

3\. Check separation-of-duty conflicts.

4\. Approve a time-bounded grant where needed.

5\. Revoke or expire access and record the change.

## **Rules and boundaries**

* Deny access by default.  
* Server checks both action and record scope.  
* Technical admin rights do not grant scoring or wallet privileges.

## **When something goes wrong**

A conflicting assignment is rejected or routed for a different actor. Removed roles lose export access too.

## **Acceptance checks**

* Changing a record ID cannot expose another student data.  
* A platform admin cannot approve awards by default.  
* Expired grants stop background and interactive access.

*Source basis: 05 Team Roles; 06 Team SOPs; proposed authorization design.*

# **F32 Version policies and approvals**

Requirement R32   \|   Core scope   \|   Primary user: Council and policy owner

Pages: A04 P05

Make the rules used for each decision explicit, approved and effective-dated.

## **How it works**

1\. Draft a rule or resolve a source inconsistency.

2\. Compare with the active policy.

3\. Obtain authorized independent approval.

4\. Set an effective date and notify affected members.

5\. Preserve earlier decisions under their original version.

## **Rules and boundaries**

* B1 XP is unresolved between 100 and 150 in source tabs.  
* Thresholds, tiers and bonus rules are configurable only through approved versions.  
* No silent retroactive repricing or award rewrite.

## **When something goes wrong**

An unresolved required value blocks the affected transaction rather than choosing a hidden default.

## **Acceptance checks**

* The active version is visible on each award and offer.  
* B1 award issuance is blocked until resolution.  
* Public policy excludes private approvals and discussion.

*Source basis: 09 Quality & Tiers; 10 VC Policy; 22 Sources & Notes.*

# **F33 Import and reconcile source data**

Requirement R33   \|   Core scope   \|   Primary user: Authorized importer

Pages: A06

Move the approved plan into the dashboard without making the spreadsheet a second live transaction system.

## **How it works**

1\. Select source and import type.

2\. Validate IDs, formats, permissions and proposed values.

3\. Preview additions and conflicts.

4\. Approve the import.

5\. Record results and reconcile failures.

## **Rules and boundaries**

* Treat the sheet as a planning source.  
* Dashboard ledgers own live awards, holds and stock.  
* Planning gift quantities import as draft proposals.

## **When something goes wrong**

A conflicting or duplicate record is reported before commit. Partial failure uses a resumable job record.

## **Acceptance checks**

* Reimporting the same plan does not duplicate days.  
* No planned merchandise becomes received stock.  
* Imported text cannot grant roles or execute instructions.

*Source basis: All workbook planning tabs; 12 Gifts & Inventory confirmation fields.*

# **F34 Inspect the audit trail**

Requirement R34   \|   Core scope   \|   Primary user: Authorized auditor

Pages: A07

Explain who changed a decision, balance, stock record or permission and why.

## **How it works**

1\. Filter by record, actor and date.

2\. Read the ordered event history.

3\. Follow source decisions and linked corrections.

4\. Export only the authorized audit scope.

## **Rules and boundaries**

* Business events are append-only.  
* Exclude secrets and unnecessary personal payloads.  
* Record actor, timestamp, reason, scope and policy version.

## **When something goes wrong**

A missing record or restricted event returns an access-safe result. Financial corrections preserve the original event.

## **Acceptance checks**

* A wallet correction never destroys the old entry.  
* Audit export obeys the same scope as the screen.  
* Every role grant and final decision has a traceable actor.

*Source basis: 06 Team SOPs; 11 PR Verification R09; proposed audit design.*

# **F35 Continue after graduation**

Requirement R35   \|   Core scope   \|   Primary user: Graduate and programme director

Pages: S16 A01

Preserve contribution history and balances while moving graduates into the continuing community.

## **How it works**

1\. Complete the learning outcome and handover.

2\. Change cohort membership to graduated.

3\. Preserve account, XP and VC history.

4\. Apply published alumni eligibility.

5\. Admit the next first-year cohort separately.

## **Rules and boundaries**

* Graduation does not delete earned balances.  
* Mentor powers require a new assessed role grant.  
* College-exit terms need advance disclosure.

## **When something goes wrong**

An alumni benefit restriction explains the current terms without silently confiscating balances.

## **Acceptance checks**

* A graduate can still see their historic portfolio and ledger.  
* A new cohort does not reset lifetime XP.  
* Graduation never automatically creates a mentor account.

*Source basis: 10 VC Policy rows 30-31; 20 Annual Continuity.*

# **F36 Manage personal and system settings**

Requirement R36   \|   Core scope   \|   Primary user: Member and platform administrator

Pages: X02 A08

Give users control of their own preferences while separating infrastructure settings from programme authority.

## **How it works**

1\. Edit own profile and notification preferences.

2\. Review identity links and active sessions.

3\. Admin reviews technical configuration and health.

4\. Apply an authorized change with an audit record.

## **Rules and boundaries**

* Profile edits do not change verified identity or membership.  
* Secrets are stored outside ordinary forms and exports.  
* Infrastructure settings cannot bypass business approvals.

## **When something goes wrong**

A failed integration test preserves the last working configuration. Identity changes require re-verification.

## **Acceptance checks**

* A user cannot edit another member settings.  
* Technical credentials never appear in exports.  
* A system change records its actor and previous configuration reference.

*Source basis: 21 Risk Register; proposed account and system behavior.*

# **F37 Activate future benefits**

Requirement R37   \|   Enhancement scope   \|   Primary user: Partnerships owner and finance

Pages: S12 W09 W12

Support future passes and sponsored benefits only after real rights, quantities and terms are confirmed.

## **How it works**

1\. Create a proposed benefit.

2\. Confirm organizer or provider rights and capacity.

3\. Approve terms, VC price and cancellation policy.

4\. Publish the confirmed offer.

5\. Fulfill or refund through the normal request flow.

## **Rules and boundaries**

* Future offers start disabled.  
* Core learning cannot be gated behind VC.  
* Sponsor involvement never changes contribution scoring independence.

## **When something goes wrong**

Cancellation restores original VC. A replacement requires the member agreement.

## **Acceptance checks**

* An unconfirmed conference pass cannot be reserved.  
* Published seat count cannot exceed the confirmed allotment.  
* Provider failure produces a traceable refund.

*Source basis: 19 Future Offers; 14 Inventory SOP rows 16-18.*

# **F38 Resolve operational approvals**

Requirement R38   \|   Core scope   \|   Primary user: Authorized council approver

Pages: A04 W11 W09

Give policy, procurement and stock exceptions a clear decision route with independent approval.

## **How it works**

1\. Open a submitted request and supporting evidence.

2\. Check budget, role scope and conflicts.

3\. Approve, decline or request changes with a reason.

4\. Apply only the authorized transition.

5\. Notify the request owner.

## **Rules and boundaries**

* Approval capability is distinct from request creation.  
* An approval snapshot does not overwrite the source request.  
* Emergency exceptions remain logged and independently reviewed.

## **When something goes wrong**

An approver who is also the requester must recuse. A stale request version must be reviewed again.

## **Acceptance checks**

* The requester cannot approve their own stock adjustment.  
* Over-budget commitments wait for the required signoff.  
* Every decision includes reason and authorized scope.

*Source basis: 05 Team Roles; 06 Team SOPs rows 10 and 31-35; proposed approvals workspace.*

# **Workflow states for learning and contributions**

## **Learning evidence**

A submission moves from Draft to Submitted, then In review. The reviewer can request changes or accept it. A requested revision creates a new submitted version. The old evidence and feedback remain available to the authorized learner and reviewer. A withdrawn submission remains in the private audit history.

| State | Who acts next | Visible next action |
| :---- | :---- | :---- |
| Draft | Learner | Save or submit evidence |
| Submitted or In review | Assigned mentor | Accept or request changes |
| Changes requested | Learner | Read feedback and submit a revision |
| Accepted | Learner or assessor | Continue roadmap or prepare milestone |

## **Contribution claim**

A tracked PR can remain Unmerged without being eligible for an award. A submitted merged claim moves through Evidence checks, Independent review and Required signoffs. It then becomes Approved, Needs evidence, Held or Declined. Approved claims post one unique award. An appeal is a linked record; a remedy uses a linked correction rather than rewriting history.

Reviewer independence and the policy version are checked again at final approval. An assigned reviewer may lose access or become conflicted after the case was created. The final transition must reject that stale authorization.

# **Workflow states for rewards and publication**

## **Redemption and stock**

A request moves from Eligible selection to Reserved when the system holds the VC and a real variant unit in one transaction. It may then be Ready for collection and Fulfilled. Expired, Cancelled or Failed requests release both holds. A justified refund after fulfillment appends a VC reversal and records whether the physical unit was returned, quarantined or not recoverable.

| Event | VC result | Stock result |
| :---- | :---- | :---- |
| Reservation | Active hold | Unit reserved |
| Confirmed handover | One posted debit; hold closed | Unit fulfilled |
| Expiry or failed handover | Hold released | Reservation released |
| Approved refund | Linked VC reversal | Disposition recorded separately |

## **Policy and public content**

Content moves through Draft, Review and Published, with Withdrawn and Superseded states when appropriate. Public showcase entries also need item-level consent. Policies need an effective date and the required independent approval. Existing decisions keep their original policy reference.

## **Recovery and notifications**

The interface shows the next actor, last update and safe reason in each state. Retried requests keep a stable request identity. Notifications are emitted only after a committed transition. A notification never bypasses the access check on its destination.

# **Decisions required before launch 1**

These decisions remain open in the source or are new product choices. They are explicit implementation inputs, not hidden defaults.

## **D01 B1 contribution XP**

Quality tab says 100 XP; VC Policy says 150 XP. Council must approve one effective-dated value.

Required control: Block B1 issuance until resolved.

## **D02 Opening merchandise quantities**

AVAILABLE labels coexist with proposed quantities and draft quotations. Import as planning stock until actual receipt and independent QC.

Required control: Block reservations against proposed units.

## **D03 Cohort start and timezone**

Start date is unset. Sheet timezone is America/Los\_Angeles; propose Asia/Kolkata for the programme and confirm before calendar publication.

Required control: Block calendar launch.

## **D04 Approver roster and scope**

Name the operating owners, independent reviewers, appeals panel and grant approvers.

Required control: Block privileged actions without named grants.

## **D05 Reservation expiry and collection**

Choose hold duration, collection windows, cancellation cutoffs and size exchange rules before publishing offers.

Required control: Block offer publication without terms.

## **D06 Shared first-merge bonus**

Define whether and how a verified coauthor qualifies for the once-per-member 50 VC bonus.

Required control: Hold ambiguous bonus claims.

# **Decisions required before launch 2**

These decisions remain open in the source or are new product choices. They are explicit implementation inputs, not hidden defaults.

## **D07 Consent and data retention**

Approve private evidence retention, public consent withdrawal, export retention and confidential case access rules.

Required control: Approve before pilot data collection.

## **D08 Authentication and GitHub access**

Select institutional identity provider, GitHub connection mode and approved minimum scopes.

Required control: Required before integration build.

## **D09 Notifications channels**

In-app inbox is Core. Confirm whether email reminders are needed and which events may be sent externally.

Required control: No external channel assumed.

## **D10 Pilot scale and service targets**

Use 100 students, 10 mentors and 20 concurrent active users as the initial test profile. Confirm expected usage before launch.

Required control: Proposed test profile only.

## **D11 Repository eligibility revocation**

Confirm handling of contributions merged before revocation but reviewed afterward. Preserve existing awarded records unless a reasoned remedy applies.

Required control: Hold ambiguous affected cases.

## **D12 Graduate and college-exit terms**

Publish benefit eligibility and a reasonable redemption window before changing membership terms.

Required control: Required before first graduation.

# **Build sequence and quality expectations**

## **Release by capability**

Start with identity, admission, scoped roles, approved policy versions, plan import, roadmap, missions, learning review and support. Activate contribution verification and wallet features only after independent reviewers and award policies are ready. Activate redemption only after stock receipt, offer terms and transaction checks are complete. Add project, capstone and graduate workflows before the relevant programme milestones.

Public leaderboards and future sponsored benefits are documented enhancements. The core programme can operate without them. Essential learning remains available without spending VC.

## **Quality requirements**

* Authorization. Check role, action and object scope server-side on every request.  
* Transaction integrity. Award issuance, stock holds and fulfillment must be atomic and retry-safe.  
* Privacy. Exclude private fields from public responses, indexes, exports and previews.  
* Accessibility. Target WCAG 2.2 AA as a proposed acceptance benchmark.  
* Recoverability. Save drafts during interrupted submissions and keep queued jobs resumable.  
* Integration failure. Show last sync time and reconcile missed or repeated GitHub events.

## **Reference sources**

Primary programme source: https\://docs.google.com/spreadsheets/d/1sKBxFt7obOjOuu\_UuETQMxy6j1AbjFCixZ7zc2MoT1U/edit

Source reviewed 10 November 2026\. The workbook is the authority for current programme planning; the decision register records unresolved differences.

Accessibility benchmark: https\://www\.w3.org/TR/WCAG22/

GitHub webhook validation: https\://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries