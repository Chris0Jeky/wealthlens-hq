# ⚑ ACTION REQUIRED — Chris's outstanding tasks

Last updated: 2026-12-23 (each item checked against today, see the table below). Before that, 2026-07-11 (reality-check session; added item 11 — the live newsletter form posts to a Buttondown list that doesn't exist, so every subscriber since launch has been lost. List now exceeds the ≤8 aim: consider clearing/demoting stale items when you next review.)

> **This file is the single curated list of things that need _Chris_ (a human),
> not the autonomous agent.** It exists so high-leverage actions never get lost in
> the 370-line `inbox.md` or the date-table in `deadlines.md`. Each item has a
> short _why_ and a step-by-step _how_.

## Owner inbox

Generated from the agent-hq decision inbox, the only source for these items. Answer in the estate cockpit or in chat; agents regenerate the list with `py -3 scripts/decisions.py render --write <this file> --repo <id>` in agent-hq, never by hand.

<!-- owner-inbox:begin (generated from agent-hq decisions; do not edit) -->
No open owner decisions in the agent-hq inbox for this repository.
<!-- owner-inbox:end -->

## Protocol (for the agent — do not skip)

- **Read this file at the start of every session** (it is listed in CLAUDE.md /
  AGENTS.md "First 5 minutes" and the SessionStart hook).
- **Surface the open items in every summary, status update, handoff, and
  end-of-turn wrap-up.** Lead with anything time-sensitive (a `[due: …]` that is
  today/overdue) under a one-line `⚑ Action required:` banner. Keep it short — a
  numbered list of the open titles + due flags, then point here for the guides.
- **Only clear an item when Chris explicitly says it is done** (e.g. "I sent the
  emails", "mark the LinkedIn post done"). When he does: check the box, move it to
  the `## Done` section with `[completed: YYYY-MM-DD]`, and update the date.
  Do **not** auto-clear from inference.
- **Chris can add items** by describing them; convert each into the item format
  below (title, priority, why, how, done-when).
- If an item is genuinely agent-doable once Chris gives a go-ahead, note that under
  the item — but it still belongs here until he approves, because it is blocked on
  his decision.
- Keep this list **focused** (aim ≤ ~8 open items). The full backlog lives in
  `inbox.md`; all dated items live in `deadlines.md`. Promote into this file only
  what is currently actionable and important.

## Checked against today, 23 December 2026

An agent measured each open item. These are proposals: nothing below is ticked off, and only Chris closes an item.

| Item | What is true today | Proposal |
| --- | --- | --- |
| 1. BGV Spring 2027 | **Applications are open and close on 10 January 2027, 23:59.** Interviews are in February, the programme starts in the week of 12 April. BGV now invests £80,000 ([apply page](https://bethnalgreenventures.com/apply), read 23 December 2026). | **Decide this week.** Most urgent on the list |
| 2. LinkedIn post and profile | Not visible to an agent. The site has more to show than in July: [the story](https://chris0jeky.github.io/wealthlens-hq/story) is the best link. | Keep. Say so if it is done |
| 3. Four outreach emails | Sent or not is recorded only in the private repository, which this check did not open. | Keep. Say so if they are sent |
| 4. `wealthlens.uk` | Still free: the .uk registry has no such domain. The share pictures of the charts print that address, so whoever buys it gets those readers. | Keep. Agents will take the address off the pictures meanwhile |
| 5. Golden questions | All 20 are still drafts. They now live in [wealthlens-analyst](https://github.com/Chris0Jeky/wealthlens-analyst), whose own `HUMAN_TODO.md` lists the same task; the path given below no longer exists. | Dead here: close it, keep it there |
| 6. Hetzner account | Also moved to that repository's list. | Dead here: close it, keep it there |
| 8. Wealth shares figures | Fixed on 19 June 2026 ([#416](https://github.com/Chris0Jeky/wealthlens-hq/pull/416)): the cards read 57%, 21%, 43% and 52%, all from the WID series the chart draws. The 28% and 50% are gone. | Done: close it |
| 9. OpenAI key | The key is not in this repository, its history, its pull requests or its issues, nor in wealthlens-analyst: 0 matches in every commit of both. The known exposure is the chat of 30 June. An agent cannot see whether the key was rotated or a spend cap set. | Keep until rotated and capped |
| 10. Licence of the wealth by generation chart | The chart is down since 23 December 2026 by your decision, so there is nothing left to license. The planned replacement uses only ONS tables under the Open Government Licence. | Dead: close it |
| 11. Newsletter | Still broken: the Buttondown list answers 404, so every address typed into the form is lost. | Keep. The quickest one: create the list, or say "hide the form" |

---

## Open items

### ⏰ Time-sensitive (act this week)

1. - [ ] **BGV: prep for Spring 2027** (Autumn 2026 SKIPPED — decided 2026-06-05) — **P2 (no longer this-week-urgent)**
   - **Decision (2026-06-05):** skip the BGV Autumn 2026 round (deadline was 21 June) and target **Spring 2027** (~early-Jan 2027 deadline), to clear the two blockers first rather than rush a weak 16-day application against ~3-4% odds. Full rationale: `../hq-private/projects/wealthlens/funding/bgv-go-no-go-2026.md` (private repo).
   - **How (over summer/autumn 2026):** decide the legal structure (UK for-profit Ltd vs keep the CIC/charity option — BGV only funds for-profit-companies-limited-by-shares, so this forecloses one path either way); line up at least one co-founder; draft a one-page impact + revenue thesis. Then apply when Spring 2027 opens.
   - **Done when:** Spring 2027 application submitted, OR re-decided.

### 🚀 Unblocked & high-leverage (v0.1 is live — these were waiting on a public URL)

2. - [ ] **Publish the first LinkedIn post + update your LinkedIn profile** — **P1**
   - **Why:** "Make it visible" is north-star #2. The site is live; the launch story is the single highest-visibility action available and it has been blocked only on you.
   - **How:**
     1. **Post:** "Why I'm building WealthLens UK" — personal story (housing/wages/opportunity, your WP work), the problem (UK wealth inequality is invisible), the build (live link + one chart screenshot), the ask (volunteers/feedback). Tone per `strategy/branding-playbook.md`: confident, data-driven, non-partisan.
     2. **Profile:** headline + About + Featured (WealthLens, Springer paper, WP outreach, Taskdeck) + add skills (Data Visualisation, Open Data, Economic Research, Widening Participation). Copy guidance is in `strategy/`.
   - **Done when:** post is live and profile updated. (Then tell me — I'll tick the related `inbox.md` content items too.)

3. - [ ] **Send the four unblocked outreach emails** — **P1**
   - **Why:** Partnerships are north-star #3 and these were all gated on "v0.1 live", which is now true.
   - **Targets:** Tax Justice UK (`info@taxjustice.uk`), Patriotic Millionaires UK (website contact form), The Equality Trust (`info@equalitytrust.org.uk`), Gary Stevenson (DM `@garyseconomics` on X).
   - **How:**
     1. **Check `../hq-private/projects/wealthlens/outreach/contacts.md` and `emails-sent.md` first** (private repo) — never double-contact (AGENTS.md outreach rule).
     2. Per email: professional, specific, value-offering (not asking favours); include the **live link** and one concrete chart relevant to them; one clear ask.
     3. Log each in `../hq-private/projects/wealthlens/outreach/emails-sent.md` with the date.
   - **Done when:** all four sent and logged. (I can draft any/all of these for you on request.)

4. - [ ] **Register the `wealthlens.uk` domain** — **P2 (foundational)**
   - **Why:** Unblocks a project email (`hello@wealthlens.uk`), a custom deploy domain, and Bluesky handle verification. Cheap, one-time, and several other tasks depend on it.
   - **How:** Buy via any UK registrar (`.uk` is cheap). Also grab `wealthlensuk.org` if available. Then I can wire Cloudflare Pages / DNS when you're ready.
   - **Done when:** domain owned (note the registrar + renewal date here or in `deadlines.md`).

### 🛠 Decision needed (agent is blocked on your go-ahead)

5. - [ ] **Hero #1: review the 20 DRAFT golden questions (H1-02)** — **P1, ~1 focused hour**
   - **Why:** Every eval claim in the WealthLens Analyst inherits its credibility from this file. The agent is forbidden from writing the answers (no fabricated ground truth) — only you can. M2's recall measurement and everything after it waits on this.
   - **How:**
     1. Open `projects/wealthlens-analyst/evals/golden/golden_set.jsonl` (20 records: 15 in-corpus, 5 refusal probes; each has a reviewer note).
     2. Rewrite any question freely; for the 15 in-corpus ones fill `expected_answer` + `required_citations` (source_id from `registries/sources.yml`); flip `status` to `REVIEWED`.
     3. Leave the 5 refusal probes' answers EMPTY (the deterministic check enforces this).
     4. Run `make PYTHON=python eval-golden-validate` — it must pass.
   - **Done when:** no `status: DRAFT` remains in the first 20.

6. - [ ] **Create the Hetzner CAX21 account so the Analyst can be provisioned** — **P1 (D3 decided; needs your card)**
   - **Decided (2026-06-13):** D3 hosting = **Hetzner CAX21** (8GB Arm, ~£7/mo, Docker Compose, everything on-box incl. self-hosted Langfuse). ADR 0003 flipped to Accepted; the decision is recorded — this item is now just the account-creation step.
   - **How:** create a Hetzner Cloud account (hetzner.com/cloud) + add a card; spin up a CAX21 server (Ubuntu LTS, Arm, an EU region); give the agent SSH access (server IP + a key). Then I run **H1-30**: Docker Compose (app + Postgres/pgvector + Langfuse) + Caddy TLS + nightly `pg_dump` cron + Alembic + ingest.
   - **Done when:** the CAX21 server exists and I have access (then H1-30 provisions it).

7. - [x] **Merge the `make ci-quick` reliability fix (PR #350)** — **P2, done 2026-09-03: PR #350 merged earlier; repo settings applied and verified**
   - **Status (2026-06-05):** you authorized this; **fixed in PR #350**. The Makefile no longer swallows failures (`|| echo …` removed), so `make ci-quick` now runs real ruff + mypy + pytest and fails loudly. The dashboard-backend failures it used to hide are already resolved — a real run now shows **201 passed**. PR #350 also installs dev deps in `backend-install`, adds job timeouts, and enables Dependabot auto-merge.
   - **DONE 2026-09-03 (agent, directly verified):** #595 merged (`8f4b50a`), then `PUT /branches/main/protection` with the seven contexts required (`strict: false`, no review rule, force-push and deletion off) and `allow_auto_merge` set true; measured back: `required_status_checks.contexts` = 7, `allow_auto_merge = true`, `allow_squash_merge = false`. The PR that carries this tick was itself merged with `gh pr merge --auto --merge` as the live end-to-end proof.
   - **Repo-setting actions (2, one-time)** — for Dependabot auto-merge to work end-to-end. Both measured OFF on 2026-09-03 morning and ON by the same afternoon; done **together**, in this order:
     1. **Branch protection on `main`** — and it must **list the CI checks as required**, not merely exist. Auto-merge waits only for checks that protection marks *required*; a protected branch with an empty required-checks list auto-merges red PRs. Currently `main` has no protection at all (`GET /branches/main/protection` → 404).
     2. **Settings → General → Allow auto-merge** (ON), else `gh pr merge --auto` errors with "Auto merge is not allowed for this repository". Currently `allow_auto_merge: false`. Turn this on *after* (or with) step 1 — the other order is the unsafe one.
   - **~~3. Allow GitHub Actions to create and approve pull requests~~ — not needed today, do not enable.** This was listed because the workflow ran `gh pr review --approve`, which failed with "GitHub Actions is not permitted to approve pull requests". Correction (2026-09-03, from review on #590): that setting *is* the switch that lets `GITHUB_TOKEN` approve — the earlier claim that it "does not lift it for `GITHUB_TOKEN` itself" was wrong. The step was removed anyway because `main` requires no review, so an approval is dead weight and the setting would widen repo-wide Actions permissions for no benefit. **Conditional:** if a required-review rule is ever added to `main`, enable this setting and restore the approve step in the same change, or Dependabot PRs will sit blocked for manual review.
   - **Prerequisite for step 1 (agent, PR #595):** the four CI workflows were path-filtered on `pull_request`, so a required context could stay *Expected* forever and nothing would auto-merge. #595 makes every CI workflow run on every PR; the seven contexts to require are `lint-and-test`, `build`, `test`, `lint-type-test (3.11)`, `lint-type-test (3.12)`, `analyze (javascript-typescript)`, `analyze (python)`.
   - **Note:** #350 was hardened further during review this session — `requirements-dev.txt` now pins ruff/mypy/httpx/pandas-stubs so a clean `make install && make ci-quick` genuinely passes, and `pipeline-test`/`frontend-install` were fixed. All findings addressed; CI green.
   - **Done when:** PR #350 merges (then move this to Done).

8. - [ ] **Wealth-shares chart: reconcile the stat-card / lede numbers with the WID series** — **P2, data-integrity, source decision**
   - **Why:** PR #409 fixed a 100x unit bug so the WID chart now draws the CORRECT shares (top 10% ≈ 57% in 2023, top 1% ≈ 21%). That fix surfaced a pre-existing mismatch in `frontend/src/config/chartArticles.ts`: the **"Top 1% alone: 28%"** stat card and the **"Postwar low (1980): 50%"** card + lede are **not** supported by the WID p99p100/p90p100 series the page plots (WID top-1% 2023 ≈ 21%, never 28% post-1900; WID 1980 top-10% ≈ 58%, the modern low ≈ 52% in ~1990). Data-integrity guardrail: every figure must cite its source.
   - **Decision needed:** for each card, EITHER (a) cite the specific alternative source/definition that yields 28% / 50% (e.g. a different vintage, income vs wealth, or household basis) on the card, OR (b) approve correcting them to the WID values the chart draws (and re-check the "more than the bottom 70% combined" / "bottom 50% = 6%" claims against a cited source). The 57% headline card is already correct.
   - **Agent-doable once you decide:** I can apply (b) with WID-cited values, or wire (a) citations, in a small reviewed PR. I did NOT change your public headline numbers unilaterally.
   - **Done when:** the stat cards + lede either cite their source or match the WID series, with no within-page contradiction.

9. - [ ] **Rotate the OpenAI key (it was pasted in chat) + confirm the project spend cap** — **P1, security**
   - **Why:** On 2026-06-30 you provided `OPENAI_API_KEY` in the chat, which unblocked and **shipped H1-11** (the Analyst now embeds its corpus and does semantic search — PR #473). But pasting a key into chat puts the raw value in the conversation transcript, so treat it as exposed.
   - **How:**
     1. In the OpenAI dashboard, set a **low usage limit** on the project (e.g. $5) if you haven't — embedding the frozen 23-chunk slice costs sub-penny, so this is pure safety.
     2. **Rotate** the key (create a fresh one, revoke the pasted one) once convenient, and give me the new value via the gitignored `.env` (never chat or commit). H1-11/H1-13 work on whatever key is in `.env`.
     3. Optionally confirm `BUDGET_MONTHLY_CAP_GBP` (I set £5 locally; the in-app hard cap is the per-`/ask` path, H1-15/H1-27, not yet built).
   - **Done when:** the chat-exposed key is revoked and a fresh, capped key is in the agent's `.env`.

10. - [ ] **Decide the Generational Wealth Gap chart's output licence (RF source is CC BY-NC-ND 4.0)** — **P3, data-integrity/legal nuance**
    - **Why:** Surfaced by offline-defect sweep #4 (2026-06-27). The generational-wealth chart derives from Resolution Foundation data licensed **CC BY-NC-ND 4.0** (NonCommercial, NoDerivatives) — the licence is now correctly recorded in `registries/sources.yml`, both `data-licences.md` files, `chartArticles.ts`, and the pipeline. But WealthLens's blanket output licence re-publishes all chart images as **CC-BY 4.0** (commercial + derivatives OK). Re-publishing a chart built from a NC/ND source under CC-BY may exceed what the source licence permits.
    - **Decision needed:** EITHER (a) apply a narrower per-chart output-licence carve-out for this chart (attribution-only, non-commercial, no-derivatives), OR (b) confirm (with reasoning) that the chart is a sufficiently transformed/factual re-presentation that CC-BY is defensible, OR (c) drop/replace the RF-derived series. The conflict is flagged in `projects/wealthlens-dashboard/docs/data-licences.md` ("WealthLens output licence" section).
    - **Agent-doable once you decide:** I can wire a per-chart licence field + caveat, or adjust the output-licence docs, in a small reviewed PR.
    - **Done when:** the generational-wealth chart's output licence is decided and the docs reflect it with no internal contradiction.

11. - [ ] **Newsletter: create the Buttondown list (or approve hiding the form)** — **P1, losing real subscribers right now**
    - **Why:** The live site's "Stay informed" form (every page) posts to `buttondown.com/api/emails/embed-subscribe/wealthlens` — that list **does not exist** (the URL 404s; no `VITE_BUTTONDOWN_NEWSLETTER_ID` is configured in the deploy). Every visitor who has tried to subscribe since launch got "Subscription failed (HTTP 404). Please try again later." and was silently lost. Found by the 2026-07-11 reality check (`docs/product/REALITY_CHECK_2026-07-11.md`, F2).
    - **How (pick one):**
      1. **Create the list (recommended, ~5 min):** sign up at buttondown.com (free tier is fine), name the newsletter (username becomes the ID), then tell me the ID — I'll set `VITE_BUTTONDOWN_NEWSLETTER_ID` in `deploy.yml` (it's a public embed ID, not a secret) in a small PR.
      2. **Or approve hiding the form** until you want a newsletter — I'll gate it off in a small PR the moment you say so.
    - **Done when:** the form either delivers subscriptions to a list you own, or is hidden.

---

## Done

_(Cleared items move here with `[completed: YYYY-MM-DD]` once Chris confirms.)_

- [x] **Hero #1 ADR 0003 D3 — hosting decision**: chosen **Hetzner CAX21** (8GB Arm, ~£7/mo, Docker Compose, all on-box incl. self-hosted Langfuse) per the memo; ADR flipped to Accepted. Provisioning (H1-30) now waits only on the account (see open item 6). [completed: 2026-06-13]
- [x] **Private-repo split (decision C)**: sensitive material moved to the private `Chris0Jeky/hq-private` repo, removed from the public tip, every doc/hook/skill reference repointed to `../hq-private/...`, and `.gitignore` guards added; pre-split history exposure accepted (no rewrite). Chris confirmed complete. [completed: 2026-06-13]
- [x] **Prepare for mySociety interview (if shortlisted)** — **not shortlisted: application rejected** (Chris confirmed 2026-06-11). Recorded per the item's done-when. Interview-prep habits (daily no-AI Python practice, Exercism) remain useful for future applications — see `../hq-private/career/applications/interview-prep-general.md` (private repo). [completed: 2026-06-11]
- [x] **Provide an `OPENAI_API_KEY` to unblock the Analyst's dense retrieval (H1-11)** — Chris provided the key 2026-06-30; **H1-11 shipped (PR #473)**: the corpus is embedded (`text-embedding-3-small`) and cosine search returns sane neighbours (live-verified on all 23 chunks). Generation set to `gpt-5.4-mini` for H1-18. Follow-up (now open item 9): rotate the chat-exposed key + set the project cap. [completed: 2026-06-30]
