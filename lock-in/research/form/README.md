# LOCK IN: UAE survey (primary research)

**Primary version: the Netlify survey in `lock-in/survey/` ("How the UAE moves", 7 languages, ~3 minutes).** This Google Form builder is an older, longer backup and does not match the Netlify questions.

One Google Form for people who train (or want to) anywhere in the UAE, plus coaches.
Responses land in a Google Sheet. It's free, works on any phone, and needs no hosting.

## Create it (about 2 minutes)

1. Open **https://script.google.com** (signed in to your Google account) and click **New project**.
2. Delete the sample code, paste all of `create-form.gs`, click **Save**.
3. In the toolbar choose **createLockInSurvey** and click **Run**.
4. Google asks for permission to create a Form and a Sheet in your Drive. Click **Review permissions**, choose your account, then **Advanced → Go to project → Allow** (this warning appears because it's your own unverified script).
5. Open **Execution log**. It prints:
   - **SHARE THIS LINK**: the `forms.gle/...` link for Instagram, WhatsApp, coaches
   - **Edit the form**: to change any wording
   - **Responses (Sheet)**: every answer, one row per person

Running it again makes a new copy and leaves earlier ones alone.

## What it asks (≈6 minutes, mostly taps)

| Section | Who sees it | What it measures |
|---|---|---|
| About you | everyone | emirate, area, age, gender, years in UAE, living situation, work hours |
| Your training | athletes, beginners, coaches who opt in | sports, frequency, where, alone vs with others, plan |
| Staying consistent | same | fell off in the last 3 months, what happened, what knocks you off, what helps |
| Meeting people | same | training circle size, last new friend, unmet wish for a partner, where people look, who they want to meet (incl. dating), format, barriers, safety needs, loneliness (optional) |
| Apps, wearables & spend | same | WHOOP/Apple/Garmin/Strava/Playtomic/Privilee use, monthly spend, feature usefulness grid, willingness to pay |
| For coaches | coaches only | discipline, clients, delivery, pain points, lead sources, group mixing, hosting a test session |
| Last bit | everyone | test-session interest, type, times, optional WhatsApp/Instagram |

Branching: coaches answer their section first and can then continue to the athlete questions.

## Who to get it to

- **Target: 300+ complete responses**, from at least 3 emirates, at least 25% women, and **20+ coaches**.
- Channels: your Instagram (teaser film + link in bio), run clubs and padel/HYROX/combat-sport WhatsApp groups, gyms and boxes (ask the coach to share), Reddit r/dubai and r/UAE, LinkedIn.
- Watch for bias: if every response comes from your own circle, the numbers will look better than reality.

## Go / no-go thresholds (proposed, to reassess together)

Survey signals, from complete responses to the Netlify survey (column names in brackets). **Score the go / no-go on `country` = UAE rows**; read the other countries separately (below).

The product starts as an **AI fitness assistant**; meetups and coach-led sessions come later. Signals 4 and 5 test that core directly.

| # | Signal | How to read it | Threshold |
|---|---|---|---|
| 1 | Discipline problem | `fell_off` = Once or More than once | ≥ 50% |
| 2 | People problem | `circle` = None or 1–2 **and** `no_one` = Often or Sometimes | ≥ 30% |
| 3 | Other people drive their habit | `keeps_going` = The people around me or A coach who pushes me, **or** `sc_cancel` = Push it to another day or Skip it | ≥ 40% |
| 4 | **AI coach intent** | `sc_ai` = Use it every day or Try it for a few weeks | **≥ 50%** |
| 5 | **Willingness to pay** | `ai_price` = 25–50 AED, 50–100 AED or 100+ AED (UAE rows) | **≥ 30%** |
| 6 | Action | `waitlist` = Yes, add me to the waitlist (with a contact), **or** `session` = Yes with a contact | ≥ 25% |
| 7 | Supply | coaches with `c_host` = Yes or Maybe **and** a contact left | ≥ 10 coaches |

- **Signals 4 and 5 both met, plus 3 of the rest → go:** build the AI assistant MVP and run test sessions.
- **Only one of 4 and 5 met → iterate:** change the promise, the price or the audience, then re-test.
- **Neither 4 nor 5 met → no-go** on the AI assistant as described, even if the people signals are strong.

`ai_wants` (up to 2 picks) ranks what the assistant must do first. "Staying consistent" near the top confirms the discipline problem; "Finding people to train with" and "Finding coaches and classes" show how much pull the later social steps have.

The survey deliberately says nothing about matching people. Test that at the free sessions instead: who comes alone, who comes back, who trains together again.

Split every signal by `lang`, `emirate` and `activities` too: a strong signal in one community or sport is a place to start.

Two extra signals, tracked alongside (not counted in the go / no-go score):

| Signal | How to read it | Healthy |
|---|---|---|
| Waitlist pull | `waitlist` / `c_waitlist` = Yes, add me to the waitlist (with a contact) ÷ completed surveys | ≥ 25% |
| Word of mouth | completed surveys with a `ref` that matches another person's `code` ÷ all completed | ≥ 15% |

**Outside the UAE** (`country` = Saudi Arabia, Egypt, Another Gulf country, Europe, Somewhere else): people see local prices (SAR, EGP, €, $) and their city instead of the emirate. Use these rows as an early read on where the AI assistant could go next: per country, compare signal 4 (AI intent), the share choosing the top two price tiers in their currency, and waitlist sign-ups. A country with 50+ complete replies and AI intent at or above the UAE level is worth a closer look.

`ref` values that aren't a 6-character code are your own tracking links (for example `?ref=padel-club`), so they also show which channel brought people in.

Then the real test, with 3–4 free sessions:

| Gate | Threshold | Why |
|---|---|---|
| Show-up rate (of RSVPs) | ≥ 60% | free events typically lose ~28–37% of sign-ups |
| Came back for a second session within 3 weeks | ≥ 40% | proves the habit, not curiosity |
| "Very disappointed" if it stopped (asked after 2+ sessions) | ≥ 40% | Sean Ellis product/market-fit benchmark |
| Pairs or groups who trained together again on their own | track | the people layer working |

Desk research notes behind these benchmarks: `research_notes/LOCK IN UAE market research/` at the repo root.
