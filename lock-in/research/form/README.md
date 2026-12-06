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

Survey signals, from complete responses to the Netlify survey (column names in brackets):

| # | Signal | How to read it | Threshold |
|---|---|---|---|
| 1 | Discipline problem | `fell_off` = Once or More than once | ≥ 50% |
| 2 | People problem | `circle` = None or 1–2 **and** `no_one` = Often or Sometimes | ≥ 30% |
| 3 | Other people drive their habit | `keeps_going` = The people around me or A coach who pushes me, **or** `sc_cancel` = Push it to another day or Skip it | ≥ 40% |
| 4 | Willingness to pay | `sc_coach` = 50–100 AED or 100+ AED | ≥ 30% |
| 5 | Action | `session` = Yes **and** `contact` filled | ≥ 20% |
| 6 | Supply | coaches with `c_host` = Yes or Maybe **and** a contact left | ≥ 10 coaches |

- **5–6 met → go** to test sessions.
- **3–4 met → iterate** (change the audience, sport or offer, then re-test).
- **0–2 met → no-go** on this version.

The survey deliberately says nothing about matching people. Test that at the free sessions instead: who comes alone, who comes back, who trains together again.

Split every signal by `lang`, `emirate` and `activities` too: a strong signal in one community or sport is a place to start.

Two extra signals, tracked alongside (not counted in the go / no-go score):

| Signal | How to read it | Healthy |
|---|---|---|
| Waitlist pull | `waitlist` / `c_waitlist` = Yes, add me to the waitlist (with a contact) ÷ completed surveys | ≥ 25% |
| Word of mouth | completed surveys with a `ref` that matches another person's `code` ÷ all completed | ≥ 15% |

`ref` values that aren't a 6-character code are your own tracking links (for example `?ref=padel-club`), so they also show which channel brought people in.

Then the real test, with 3–4 free sessions:

| Gate | Threshold | Why |
|---|---|---|
| Show-up rate (of RSVPs) | ≥ 60% | free events typically lose ~28–37% of sign-ups |
| Came back for a second session within 3 weeks | ≥ 40% | proves the habit, not curiosity |
| "Very disappointed" if it stopped (asked after 2+ sessions) | ≥ 40% | Sean Ellis product/market-fit benchmark |
| Pairs or groups who trained together again on their own | track | the people layer working |

Desk research notes behind these benchmarks: `research_notes/LOCK IN UAE market research/` at the repo root.
