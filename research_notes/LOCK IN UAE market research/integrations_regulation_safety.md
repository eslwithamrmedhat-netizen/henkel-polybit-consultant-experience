# Integrations, Regulation and Trust & Safety for a UAE-first Fitness, Health-Data, AI-Coaching and In-Person Matching App (researched 6 Dec 2026)

> Scope note: this is research, not legal advice. Most regulatory findings come from law-firm or compliance-vendor briefings and search-result snippets, not the official texts. WebFetch could not reach developer.whoop.com or techrepublic.com from this session (network allow-list), so the WHOOP terms and the 2026 Strava update come from search snippets and secondary sources only. Anything marked "verify" needs a primary-source or lawyer check before the team relies on it.

## 1. Wearable and health-platform integrations (Apple HealthKit, Google Health Connect, Garmin, WHOOP, Oura, Fitbit/Google)

### Takeaway
All the major sources can technically be integrated, but each has its own gate. Apple and Google platform stores (HealthKit and Health Connect) cost nothing to use but come with strict rules on purpose, ads and disclosure. Garmin now charges commercial apps (Enterprise tier). WHOOP and Oura require app approval past a small user cap, and Oura (and probably Strava, see section 2) bars feeding API data into AI models. That clause conflicts directly with an AI coaching agent. Fitbit's legacy Web API has been replaced by the Google Health API, which needs every user to consent again.

### Cited Findings
**Apple HealthKit / App Store**
- App Review Guideline 5.1.3 bars apps from using or disclosing to third parties any data gathered in a health, fitness or medical-research context (HealthKit included) for advertising, marketing or use-based data mining. Secondary summaries add that sharing it with third parties without consent and selling it are both banned. — [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/); [ConductAtlas provision record](https://conductatlas.com/platform/apple/apple-app-store-review-guidelines/health-data-use-and-sharing-restrictions/); [ptkd.com summary](https://ptkd.com/journal/app-store-health-medical-data-rules-5-1-3)
- A developer-forum quote of Guideline 5.1.3(ii) says apps may not store personal health information in iCloud. Your own backend is a separate question. — [Apple Developer Forums thread 838022](https://developer.apple.com/forums/thread/838022)
- From 13 Nov 2025, the App Review Guidelines require apps to say clearly when personal data is shared with third parties, **including third-party AI**, and to get explicit permission first. This falls under 5.1.1(i)/5.1.2(i), not 5.1.3. — [TechRepublic: Apple updates App Review Guidelines](https://www.techrepublic.com/article/news-apple-app-review-guidelines-ai-data-sharing/); [Apple Developer Forums thread 815109](https://developer.apple.com/forums/thread/815109)

**Google Health Connect / Google Play**
- Data read through Health Connect permissions counts as "personal and sensitive user data" under Play's User Data policy, with extra rules on top. Apps must not request health permissions or collect health data beyond what their core function needs. — [Google Play Health Connect policy FAQs](https://support.google.com/googleplay/android-developer/answer/12991134)
- Developers must declare Health Connect use in the Play Console health apps declaration form. The deadline for existing apps was 22 Jan 2025, and new apps must answer the Health Connect questions on their first access request. A privacy-policy link is required both in the Play Console and inside the app. — [Google Play Health Connect policy FAQs](https://support.google.com/googleplay/android-developer/answer/12991134); [Android Developers: Publish your health app](https://developer.android.com/health-and-fitness/health-connect/publish)
- The 5 Mar 2025 policy update added eligibility criteria and detailed Play Console justifications for health-*record* (medical record) permissions. — [Google Play policy announcement, 5 Mar 2025](https://support.google.com/googleplay/android-developer/answer/15931464)

**Garmin Connect Developer Program**
- Garmin's official FAQ says the program is for business use only and has no licensing or maintenance fees. It adds that some metrics may need a license fee or minimum device order for commercial use, and the Health API page says commercial use requires a license fee. — [Garmin program FAQ](https://developer.garmin.com/gc-developer-program/program-faq); [Garmin Health API](https://developer.garmin.com/gc-developer-program/health-api)
- Late-2026 coverage reports that Garmin reopened the program in tiers (Personal, Starter, Enterprise). Personal is free and limited to the owner's own account. Enterprise has a **US$1,000 entry fee credited toward a negotiated monthly per-user fee**, and billing for existing partners starts 1 Apr 2027. Earlier, Garmin had paused new applications. This comes from secondary sources, so verify with Garmin. — [iDevice](https://idevice.com/garmin-reopens-its-connect-api-with-free-personal-keys-and-a-fee-for-big-apps.md); [Stack Archive](https://stack-archive.com/blog/garmin-connect-api-personal-tier-free-access-2026/); [Garmin Rumors](https://garminrumors.com/garmin-connect-developer-program-personal-starter-enterprise/); [Terra: Garmin program pause](https://tryterra.co/blog/garmin-connect-developer-program-pause)
- Approval is not guaranteed. A developer reports their access request was rejected without notice. — [Garmin forums](https://forums.garmin.com/developer/connect-iq/f/discussion/434542/garmin-connect-developer-program---access-request-rejected-without-notification/2025653)

**WHOOP Developer Platform (API v2)**
- API access is "currently free", but developers must own a WHOOP device and membership. WHOOP says it may add charges with notice. — [WHOOP Developer Platform intro](https://developer.whoop.com/docs/introduction); [Terra: WHOOP API limitations 2026](https://tryterra.co/blog/whoop-api-data-access-permissions-limitations-2026)
- WHOOP reviews every integration before members can use it, and serving more members needs approval through the dashboard. No review timeline is published. — [WHOOP: new integrations](https://www.whoop.com/us/en/thelocker/access-your-whoop-data-with-new-integrations-data-export-options/); [Terra](https://tryterra.co/blog/whoop-api-data-access-permissions-limitations-2026)
- The API Terms of Use (search snippet shows an effective date of 6 Oct 2026) say credentials may be used for one company application only, exceeding API limits needs WHOOP's prior written consent, and the developer must comply with all data-privacy laws. A secondary guide reports that term 1.8 bans handling protected health information without WHOOP's written consent. — [WHOOP API Terms of Use](https://developer.whoop.com/api-terms-of-use/); [Terra](https://tryterra.co/blog/whoop-api-data-access-permissions-limitations-2026)

**Oura**
- Current terms are the "Oura API and MCP Agreement". A secondary guide reports that Section 4(d) **bars using API data to prompt or supply AI models**, that apps are capped at 10 users until Oura approves them, and that Oura may add API fees with notice. — [Oura API Agreement](https://cloud.ouraring.com/legal/api-agreement); [Terra: Oura API and AI apps](https://tryterra.co/blog/oura-api-ai-apps-access-permissions-commercial-restrictions)
- Personal access tokens were deprecated in Dec 2025. Partner apps lose access to Gen3/Ring 4 users who do not have an active Oura Membership. — [Oura support: The Oura API](https://support.ouraring.com/hc/en-us/articles/4415266939155-The-Oura-API); [Oura partner support](https://partnersupport.ouraring.com/hc/en-us/articles/20949682312211-Intro-to-the-Oura-API)

**Fitbit / Google Health API**
- The Google Health API replaces the legacy Fitbit Web API and uses Google OAuth 2.0. Cached versions of Google's page give conflicting dates: end of support on 30 Sep 2026, then turn-off on 30 Oct 2026 or **2 Nov 2026** (most recent version), after which calls return HTTP 410. — [Google Health API: About](https://developers.google.com/health/about); [Google Health API migration guide](https://developers.google.com/health/migration?hl=en)
- Tokens do not transfer, so users must re-consent. The new API has new data types, schema and IDs, and users must link through the Google Health mobile app before data syncs. — [Google Health API migration guide](https://developers.google.com/health/migration?hl=en)

### Inferences
- An AI coaching agent conflicts with the Oura terms (reported Section 4(d)), and probably with Strava's (section 2). The safest design is to bring in device data mainly through the OS stores (HealthKit and Health Connect), where Apple and Google rules govern ads and disclosure rather than banning AI outright. Even then, Apple's Nov 2025 rule requires explicit consent before any data goes to a third-party LLM provider.
- Garmin is the main integration with a real cost (Enterprise fee plus per-user charges). Budget for it, or reach Garmin users through Apple Health / Health Connect sync.
- Fitbit integration should be built on the Google Health API only. The legacy API is almost certainly off as of Dec 2026.
- Aggregators such as Terra exist, but they do not remove each vendor's terms.

### Gaps
- I could not read the full WHOOP terms on AI/ML use or on showing data to other users (fetch blocked). Verify directly.
- I did not retrieve Apple's HealthKit-specific developer agreement clauses (e.g., on showing health data to other users, or on AI training). Lawyer or developer review needed.
- I could not confirm Oura's Section 4(d) wording from the primary text.
- I found no published Garmin per-user Enterprise rates.

## 2. Strava API terms (Nov 2024 onward)

### Takeaway
Since 11 Nov 2024, third-party apps may show a user's Strava data **only to that same user**, may not show other users' data even if it is public on Strava, and may not use Strava API data for AI/ML. That rules out Strava as a source for social feeds, leaderboards, match profiles or AI coaching. A June 2026 update reportedly tightened things further (single source).

### Cited Findings
- The updated agreement took effect 11 Nov 2024. Third parties may display a user's activity data only to that user, and data about other users may not be shown even if it is publicly visible on Strava. — [DC Rainmaker](https://dcrainmaker.com/2024/11/stravas-changes-to-kill-off-apps.html); [road.cc](https://road.cc/content/news/strava-users-cant-publicly-share-data-third-party-apps-311329); [Strava Community Hub](https://communityhub.strava.com/developers-api-7/api-agreement-update-how-data-appears-on-3rd-party-apps-7636)
- The terms forbid using Strava API data for AI, machine learning or similar uses. Strava's clarification said this was to stop deliberate AI-model training. — [the5krunner: Strava issues clarification](https://the5krunner.com/2024/11/20/strava-issues-clarification/); [Marathon Handbook](https://marathonhandbook.com/strava-api-changes/)
- Strava said fewer than 0.1% of apps would be affected. Developers objected, and one said they would have to drop public user profiles. — [TechRadar](https://techradar.com/health-fitness/strava-could-soon-stop-working-with-some-of-your-third-party-apps-heres-what-you-need-to-know); [Slashdot/The Verge](https://yro.slashdot.org/story/24/11/20/2136210/strava-closes-the-gates-to-sharing-fitness-data-with-other-apps)
- A TechRepublic report describes June 2026 changes building on the 2024 update. It names AI coaching prompts, analytics dashboards, public feeds and leaderboards as features developers should check, in the context of anti-scraping measures before Strava's IPO. — [TechRepublic](https://www.techrepublic.com/de/article/news-strava-api-scraping-crackdown/) (single source, not verified)

### Inferences
- For this product, Strava is useful at most as a private "import my own history" feature that is shown only to that user and kept out of the AI coach and out of anything other users see.

### Gaps
- I could not read the June 2026 changes (fetch blocked). Strava's current rate limits and app-tier/approval thresholds were not captured. Check developers.strava.com.

## 3. Playtomic, Privilee, ClassPass, Mindbody: APIs and partner programmes

### Takeaway
Playtomic and Mindbody have formal developer or partner programmes. ClassPass and Privilee have no public developer API that I could find, so working with them likely means a commercial partnership or affiliate deal negotiated directly.

### Cited Findings
- **Playtomic Connect** is its official partner programme. Approved partners get documented API access (Third Party API covering auth, bookings, players and payments, docs at third-party.playtomic.io). Playtomic is shutting off uncertified integrations, which must apply for Connect certification, and anonymous API access is closed. — [Playtomic Connect](https://playtomic.com/connect); [Playtomic help: third-party integrations and Connect](https://helpmanager.playtomic.com/hc/en-gb/articles/47390286355089-Third-party-integrations-and-Playtomic-Connect)
- Individual clubs can create their own API credentials in Playtomic Manager (Settings > Developer tools), and chains go through Playtomic support. — [Playtomic help: third-party integrations](https://helpmanager.playtomic.com/hc/en-gb/articles/47390286355089-Third-party-integrations-and-Playtomic-Connect)
- **Mindbody** runs a Developer Program for ISVs (API access, partner portal, co-marketing). The sandbox is free, and API use is free under 5,000 calls per billing cycle. A Consumer API and affiliate documentation exist. A third-party guide says access needs partner-team approval plus an active subscription from the business. — [Partnerfleet: Mindbody Developer Program](https://partner-program-directory.partnerfleet.io/partners/mindbody-developer-program); [Mindbody Consumer API docs](https://developers.mindbodyonline.com/ui/documentation/consumer-api); [Mindbody Affiliate docs](https://developers.mindbodyonline.com/AffiliateDocumentation); [Carly blog](https://www.usecarly.com/blog/mindbody-api/)
- Sources disagree on Mindbody's sandbox limits (one says 1,000 calls/day). — [apis.io](https://apis.io/plans/mindbody/mindbody-plans-pricing/)

### Inferences
- Playtomic is the most relevant UAE racket-sports partner, but its terms probably limit what you can do with booking and player data. Partnership needs a direct application.
- Mindbody's Affiliate/Consumer API is the most realistic route to booking classes at studios that use Mindbody.

### Gaps
- **ClassPass**: no partner API or affiliate programme found in this session. Contact ClassPass partnerships (now part of Playlist with Mindbody, from training knowledge, not verified here).
- **Privilee** (UAE membership for pools, beaches and gyms): nothing found on an API or partner programme. It would likely need a direct B2B or co-marketing approach.
- Playtomic Connect fees and data-use terms were not found.

## 4. UAE Federal PDPL (Decree-Law No. 45 of 2021)

### Takeaway
The PDPL has been in force since 2 Jan 2022, but as of Nov 2026 its **Executive Regulations still have not been issued**. Penalties and breach deadlines are therefore undefined, and the six-month compliance window has not started. Health data is "sensitive data" under the PDPL, but several sources say health data covered by the ICT Health Law falls outside the PDPL and under that sectoral regime instead.

### Cited Findings
- The executive regulations are unissued. One source says the government portal listed no executive regulations or penalties decision as of 16 Nov 2026, and another says they remained unissued as of 15 June 2026. — [BD Emerson](https://scanner.bdemerson.com/privacy-services/uae-federal-data-protection/); [Birbal AI guide](https://birbalai.com/guides/uae-pdpl); [Kayrouz & Associates (2026)](https://www.kayrouzandassociates.com/insights/cross-border-data-transfers-under-uae-law-in-2026)
- Article 29 gives controllers six months from the regulations' issue to comply, extendable by Cabinet. One source says the UAE Data Office treats 72 hours as the breach-notice standard even before the regulations are formalised. — [Vervali](https://vervali.com/uae/blog/pdpl-compliance-what-uae-software-teams-must-build/); [TRW guide](https://uae.trw.co/federal-personal-data-protection-in-the-uae/)
- Sensitive data includes data on physical, mental and genetic health. Health personal data covered by Federal Law No. 2 of 2019 is said to be excluded from the PDPL by sector. — [trytrustable](https://trytrustable.com/uae-pdpl); [BD Emerson](https://scanner.bdemerson.com/privacy-services/uae-federal-data-protection/)
- The UAE runs three data-protection regimes: the federal PDPL, the DIFC DP Law and the ADGM DP Regulations. — [Veltrix: UAE PDPL three regimes](https://dataprivacy.veltrixair.com/uae-pdpl/); [RecordingLaw (2026)](https://www.recordinglaw.com/world-laws/world-data-privacy-laws/uae-data-privacy-laws/)

### Inferences
- Treat the PDPL as binding now and design to GDPR-like standards: explicit consent for sensitive data, purpose limits, data-subject rights, a DPIA, breach notice within 72 hours, and documented cross-border safeguards. When the regulations land, the six-month window will be short.
- **Lawyer needed** on whether a consumer app's self-tracked wearable data counts as "health data" under the ICT Health Law (and so is outside the PDPL) or as PDPL sensitive data. This decides whether localisation applies (section 5).

### Gaps
- I did not retrieve the primary PDPL text on cross-border transfer (adequacy and exceptions) or official confirmation of the health-data carve-out. Check uaelegislation.gov.ae.

## 5. UAE ICT Health Law (Federal Law No. 2 of 2019), DHA/DoH, and when an app becomes a medical device or health service

### Takeaway
The ICT Health Law requires health data tied to health services provided in the UAE to stay **in the UAE**, unless an exception or authority approval applies. Ministerial Resolution 51 of 2021 lists the exceptions, including **wearable monitoring devices** and personal use. Whether a consumer wellness app is a "health service" under the law is not settled in the sources found, and needs a lawyer. Medical-device (SaMD) status turns on intended use. A federal medical-products law (Federal Law 38 of 2024, in force 2 Jan 2025) brings software into a central classification regime.

### Cited Findings
- Health data must generally be stored and processed in the UAE. Storing, processing, generating or transferring it abroad needs approval from the health authority or Ministry, except in cases set by the Ministry. — [Lexology: Health Data Law](https://www.lexology.com/library/detail.aspx?g=6854a690-61f4-460b-9a66-bfad5eab127c); [trade.gov](https://www.trade.gov/market-intelligence/united-arab-emirates-regulations-limit-cross-border-health-data-flows)
- Resolution 51 of 2021 sets out about ten exception categories that emirate health authorities apply case by case. They include research, insurance, overseas treatment, **wearable monitoring devices**, telemedicine, personal use and others. Some require written consent and encryption, and some require a copy of the data to stay in the UAE. — [Lexology: localisation rules](https://www.lexology.com/library/detail.aspx?g=c7cc051d-0ccc-4efa-ad52-45c54801ab13); [Healthcare World](https://healthcareworld.com/uae-health-data-localisation-in-2022/)
- Health data must be kept for at least 25 years from the last procedure. — [TRW: Health Data Law UAE](https://uae.trw.co/health-data-uae/)
- Federal Law No. 38 of 2024 on medical products took effect 2 Jan 2025 and reportedly puts software into a central approval and classification regime. A consultant interview says the Emirates Drug Establishment (EDE) handles classification, and software cleared as "not a device" needs no further registration (single source). — [Nour Attorneys](https://www.nourattorneys.com/articles/uae-ai-healthcare-regulations); [Elendi Labs interview](https://elendilabs.com/en/articles/uae-navigating-UAE-medical-device-registration-an-expert-interview-on-EDE-and-MOHAP-compliance-4rIaLC4s3cjPuUCEVCVY0S)
- The DoH Abu Dhabi Responsible AI Standard (ref. DoH/ST/DDGO/RAI/V1/2025, Oct 2025) applies to DoH-*licensed* healthcare entities that build or deploy AI. ADHICS cybersecurity is mandatory for Abu Dhabi providers. The DHA has had an AI policy covering standalone "digital health technologies" since Aug 2021. — [IBA: AI in healthcare regulation UAE](https://www.ibanet.org/ai-healthcare-regulation-uae); [Kaden Boriss](https://www.kadenboriss.com/insights/uae-healthcare-ai-governance-legal-liability-compliance/); [NCBI Research Handbook chapter](https://www.ncbi.nlm.nih.gov/books/NBK613206/)

### Inferences
- An app that tracks fitness and wellness, gives general training and lifestyle coaching, and makes **no diagnosis, treatment or disease claims** is most likely outside SaMD and outside DHA/DoH licensing. The risk rises sharply with features such as HRV-based illness alerts, injury diagnosis, nutrition plans for medical conditions, or links to clinicians.
- Cautious approach: host health and wearable data in a UAE cloud region (Azure UAE North, AWS me-central-1 and G42/Core42 options all exist). Keep LLM calls stateless and minimised, with explicit consent and a "wearable/personal use" rationale. Get written legal advice on whether Resolution 51 applies or whether the app is outside the ICT Health Law altogether.
- If the AI coach sends health data to an overseas LLM API, that is a cross-border transfer and a key legal question.

### Gaps
- No source directly addresses whether a non-clinical consumer wellness app is covered by Federal Law 2/2019. **Lawyer and regulator (MOHAP/EDE, DHA, DoH) confirmation required.**
- The label of Resolution 51 (ministerial resolution vs decision) and its link to Cabinet Resolution 32 of 2020 differ across sources.

## 6. Free-zone data laws (DIFC, ADGM) and Saudi PDPL

### Takeaway
DIFC and ADGM have their own GDPR-style data-protection laws that apply only to entities set up there. A startup licensed on the mainland or in another free zone falls under the federal PDPL. Saudi Arabia's PDPL has been fully enforceable since Sept 2024. Its transfer regulation was updated in Sept 2024, sensitive (health) data is restricted for some transfer routes, and SDAIA published draft amendments in Oct 2026 covering localisation, incident reporting, marketing and controller registration.

### Cited Findings
- The UAE has three privacy regimes (federal PDPL, DIFC, ADGM). — [RecordingLaw](https://www.recordinglaw.com/world-laws/world-data-privacy-laws/uae-data-privacy-laws/); [Veltrix](https://dataprivacy.veltrixair.com/uae-pdpl/)
- The Saudi PDPL became enforceable in Sept 2024. — [Clyde & Co (Sept 2024)](https://www.clydeco.com/en/insights/2024/09/saudi-arabia-s-personal-data-protection-law-become)
- SDAIA issued an updated Regulation on Personal Data Transfer outside the Kingdom on 1 Sept 2024. Under the appropriate-safeguards route, transfers reportedly must not include sensitive data. Health, genetic and biometric data are sensitive categories, and transfers must not harm national interests. — [King & Spalding](https://www.kslaw.com/insights/articles/international-personal-data-transfers-under-saudi-arabias-data-protection-law); [Chambers Data Protection 2026: Saudi Arabia](https://chambers.com/practice-guides/guides/data-protection-privacy-2026/saudi-arabia/law-and-practice)
- In Oct 2026 SDAIA published proposed amendments to the Implementing Regulations, adding obligations on data localisation, incident reporting, marketing and controller registration. These are draft, not adopted. — [Clyde & Co (Oct 2026)](https://www.clydeco.com/en/insights/2026/10/sdaia-publishes-draft-amendments-to-the-pdpl)

### Inferences
- A KSA launch should plan for in-Kingdom hosting of health data and possibly controller registration. Watch the Oct 2026 draft.
- Setting up in DIFC or ADGM gives a mature, GDPR-like regime and Data Protection Commissioner guidance, but it does not exempt the app from the ICT Health Law localisation rules for health data.

### Gaps
- I did not retrieve DIFC DP Law 2020 / Regulation 10 (AI and autonomous systems) or ADGM details in this session. KSA health-sector rules (MoH/NHIC) were not researched.

## 7. Paid events, fitness classes, trainer licensing and business licensing (UAE)

### Takeaway
Trainers in Dubai generally need REPs UAE registration plus Dubai Sports Council registration in practice, and freelancers need a trade licence or freelance permit. Commercial guides conflict on details. Outdoor group sessions in public spaces "generally need authorisation". I found no reliable primary source on the DET event-permit process for fitness meetups.

### Cited Findings
- REPs UAE Level 3 registration is effectively required: gyms ask for it because of Dubai Sports Council circulars, and the fee is reportedly AED 450 a year. Independent trainers also register with the Dubai Sports Council. — [Esquire ME](https://www.esquireme.com/sports/health-and-fitness/21905-how-to-become-a-personal-trainer-in-dubai); [Sarmat: freelance PT licence Dubai](https://sarmat.ae/resources/freelance-personal-trainer-license-dubai); [Trainera: REPs UAE explained](https://trainera.fit/blogs/personal-trainer-license-dubai-reps)
- A DET mainland trade licence (e.g., "Fitness Training") is needed for a branded studio or business. Freelance setup reportedly costs about AED 12,000–22,000 all-in. Group bootcamps in parks "generally need authorization". — [Dubai Business Services](https://www.dubaibusinessservices.com/dubai-personal-trainer-licence-2026-cost-process/); [EvolvX blog](https://blog.evolvxai.com/blog/personal-trainer-dubai-business); [UAE Free Zone Finder](https://uaefreezonefinder.com/uae-personal-fitness-trainer-guide-2026/)

### Inferences
- The lowest-risk event model is to partner with licensed venues (gyms, Playtomic clubs, studios) and have REPs-registered trainers deliver sessions, with the app acting as a booking and matching platform. Organising sessions in parks or beaches directly needs permits (Dubai Municipality / DET / Dubai Sports Council). **Confirm with DET and a business-setup advisor.**
- The app company itself needs a trade licence covering software/app activity, plus event-management or ticketing activity if it sells tickets.

### Gaps
- I found no primary DET page on event-permit triggers (paid vs free, attendee counts, outdoor venues). Abu Dhabi DCT and Sports Council rules were not researched. Sources on trainer licensing are mostly commercial, some apparently AI-generated, and conflict with each other.

## 8. AI-specific guidance in the UAE

### Takeaway
There is no binding UAE law specifically on consumer AI health advice. The July 2024 UAE Charter for the Development and Use of AI is a non-binding set of 12 principles covering wellbeing, safety, privacy, transparency, human oversight and accountability. Binding healthcare AI rules (DoH Responsible AI Standard 2025, DHA AI policy) apply to licensed healthcare entities.

### Cited Findings
- The UAE AI Charter (July 2024, AI Office) sets out 12 principles, including human-machine relationship and wellbeing, safety, algorithmic bias, data privacy, transparency, human oversight, governance and accountability, and compliance with law. — [u.ae: UAE AI Charter](https://u.ae/en/about-the-uae/strategies-initiatives-and-awards/policies/Ai/The-UAE-Charter-for-the-Development-and-Use-of-Artificial-Intelligence); [Charter PDF](https://ai.gov.ae/wp-content/uploads/2024/07/UAEAI-Methaq-EN2-3.pdf); [Pinsent Masons](https://www.pinsentmasons.com/out-law/news/uae-launches-ai-charter-with-focus-on-human-wellbeing)
- Businesses deploying AI in the UAE should assess how the charter's principles apply to them. — [Pinsent Masons](https://www.pinsentmasons.com/out-law/news/uae-launches-ai-charter-with-focus-on-human-wellbeing)
- DoH Responsible AI Standard (Oct 2025) and DHA AI policy (2021): see section 5. — [IBA](https://www.ibanet.org/ai-healthcare-regulation-uae)

### Inferences
- Expected safeguards for an AI coach: clear "not medical advice" framing; escalation and refusal for red-flag symptoms (chest pain, fainting, eating-disorder signals); human-review options; transparency that it is AI; bias checks across gender and age; and the explicit third-party-AI consent Apple now requires.

### Gaps
- I did not check whether TDRA or the UAE AI Office has issued any 2025–2026 binding generative-AI rules.

## 9. Trust & safety for apps that match strangers to meet in person, and UAE legal and cultural considerations

### Takeaway
Industry norms (Bumble as the benchmark) are layered verification: a selfie/photo check plus optional government-ID verification with a badge and a filter, in-app calls with no number exchange, "share my plans" with trusted contacts, in-chat moderation, and report/block. In the UAE, privacy and cybercrime law makes photographing or posting people without consent a criminal risk, with fines of AED 150,000–500,000 and/or jail reported. That is directly relevant to event photos and user-generated content.

### Cited Findings
- Bumble's safety features include photo verification (selfie), optional government-ID verification with a badge, filters for verified profiles and the option to ask a match to verify, in-app video and voice calls, and "Share My Date" with trusted contacts. ID verification and Share Date launched in Mar 2025. — [Bumble support: our safety features](https://support.bumble.com/hc/en-us/articles/28537051467293-Our-safety-features); [TechCrunch (17 Mar 2025)](https://techcrunch.com/2025/03/17/bumble-heightens-safety-measures-with-new-id-verification-feature/); [Engadget](https://www.engadget.com/apps/bumble-adds-id-verification-and-other-safety-features-170228333.html); [Bumble Safety Handbook 2025](https://bumbcdn.com/i/big/documents/bumble/safety_handbook_2025.pdf)
- Bumble BFF friend matching is reportedly same-gender only. This comes from a low-quality source, so verify. — [dude-hack.com](https://dude-hack.com/what-is-bumble-bff/)
- UAE Federal Decree-Law No. 34 of 2021 (Cybercrimes): taking, storing or sharing photos of a person without consent, including in public places according to law-firm commentary, can bring 6 months' jail and/or fines of AED 150,000–500,000. Online defamation and doctored images reportedly bring AED 250,000–500,000 fines and possible jail. Article numbering varies across sources. — [Official text, uaelegislation.gov.ae](https://uaelegislation.gov.ae/en/legislations/1526/download); [BSA Law](https://bsalaw.com/insight/legal-risks-of-photography-and-technology-use-navigating-privacy-laws-under-federal-decree-law-no-34-of-2021/); [Zawya](https://zawya.com/saudi-arabia/en/legal/story/New_UAE_cybercrime_law_Fine_for_taking_photos_of_people_without_consent-SNG_275792684); [Gulf News](https://gulfnews.com/living-in-uae/ask-us/taking-pictures-of-someones-car-or-home-without-permission-it-will-be-a-breach-of-privacy-1.1678373096222); [Metalite Gulf](https://metalitegulf.com/uae-cybercrime-law-2026/)

### Inferences
- Minimum expected set for this app: phone plus selfie liveness verification for all users; optional (or required for 1:1) Emirates ID / UAE Pass verification with a badge; group-first and public-venue-first meetups (partner gyms, clubs, cafes); same-gender / women-only matching and events; no exact live location, only approximate area; in-app chat with moderation, and no phone numbers shared until both opt in; report, block and safety centre; check-in and share-plans; post-meet ratings; a "no photos without consent" rule at events and in user content, with consent tags for event photography; and a fast takedown process for defamation and privacy complaints.
- Women-only options are culturally expected in the UAE and are a trust signal (inferred from cultural norms; no source retrieved in this session).
- Background checks like those in the US are generally not available or lawful to run at scale in the UAE. ID verification through licensed providers is the realistic substitute. Lawyer check needed.
- Romantic framing should be avoided. Position the app as fitness and social, not dating, given UAE public-decency norms.

### Gaps
- Timeleft and Meetup safety policies were not retrieved. Playtomic's community safety features were not retrieved. UAE public-decency rules and UAE Pass/Emirates ID verification APIs for private apps were not researched.

## 10. App Store / Google Play rules for health and social apps

### Takeaway
Both stores treat health data as highly sensitive: no ads or data-broker use, minimum necessary permissions, privacy policies in the store listing and in the app, a Play health declaration, and (Apple, since Nov 2025) explicit consent before personal data goes to third-party AI. Social and UGC apps must also provide reporting, blocking and moderation (standard Apple 1.2 and Play UGC policy, though their text was not retrieved this session).

### Cited Findings
- Apple 5.1.3 (health data: no ads, data mining or third-party disclosure for those purposes; no iCloud storage of personal health information) and the Nov 2025 third-party AI consent rule. — [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/); [TechRepublic](https://www.techrepublic.com/article/news-apple-app-review-guidelines-ai-data-sharing/)
- Google Play: Health Connect declaration, minimum permissions, privacy policy, and approved-use-case limits on sensitive health data. An Oct 2025 preview aligns the Health and Medical Functionalities policy with EU MDCG medical-device guidance. — [Google Play Health Connect FAQs](https://support.google.com/googleplay/android-developer/answer/12991134); [Google Play policy preview](https://support.google.com/googleplay/android-developer/answer/13996823)

### Inferences
- Plan for store review friction around: health claims in listings, AI-coach disclosures, UGC moderation, and in-person meetup safety (reviewers may ask for safety features and age-gating, 18+ recommended).

### Gaps
- I did not retrieve the text of Apple Guideline 1.2 (UGC) or 1.4 (physical harm), or Google Play's UGC and Health Content and Services policies.
