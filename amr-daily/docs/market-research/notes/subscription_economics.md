# Subscription unit economics for "Daily" (privacy-first offline iPhone day planner), late 2026

Method note for the report writer: in this session WebFetch could not reach revenuecat.com or adapty.io (the network blocked them), so every figure below comes from search-result extracts of the cited pages. The primary RevenueCat and Adapty PDFs and category tables were not opened directly. Figures marked "secondary" come from press or vendor write-ups of those reports. Numbers that matter for a decision should be checked against the primary report.

## 1. Conversion: download-to-trial, trial-to-paid, download-to-paid; hard paywall vs freemium

### Takeaway
The median subscription app turns about 2% of installs into payers within 35 days (RevenueCat 2026). Hard-paywall apps convert about 5x more (10.7% vs 2.1%) with almost the same one-year retention. For Productivity specifically, Adapty puts install-to-trial at about 9.8% and trial-to-paid at about 29.5% on weekly trial plans.

### Cited Findings
- RevenueCat State of Subscription Apps (SOSA) 2026: data from more than 115,000 apps and more than $16B in revenue — [9to5Mac, Mar 2026](https://9to5mac.com/2026/03/04/new-report-looks-into-the-sustainability-of-the-subscription-app-market-for-2026/); [SaaStr summary](https://saastr.com/the-top-10-learnings-from-revenuecats-state-of-subscription-apps-how-115000-mobile-apps-deliver-16b-in-revenue-whats-working-whats-quietly-killing-growth)
- Median download-to-paid by Day 35 is about 2.0% across all categories (SOSA 2026, secondary). Health & Fitness is 2.9%; Gaming is 1.0% — [The Social Outline, 2026](https://thesocialoutline.com/blog/download-to-paid-conversion-rate-benchmarks); [Strataigize, 2026](https://www.strataigize.com/insights/paywall-conversion-benchmarks-2026/)
- Platform split conflicts between secondary sources. One cites a 2.6% iOS / 0.9% Android median by Day 35; another cites 2.9% for the App Store. These are probably different cuts of the data — [The Social Outline](https://thesocialoutline.com/blog/download-to-paid-conversion-rate-benchmarks)
- Hard paywall: median 10.7% download-to-paid vs 2.1% for freemium (SOSA 2026, secondary) — [Strataigize, 2026](https://www.strataigize.com/insights/paywall-conversion-benchmarks-2026/); [rushilo](https://rushilo.com/blog/how-much-apps-make-per-download)
- Paywalled apps convert almost 6x more than freemium apps, with nearly the same retention (27% vs 28%) (SOSA 2026) — [SaaStr](https://saastr.com/the-top-10-learnings-from-revenuecats-state-of-subscription-apps-how-115000-mobile-apps-deliver-16b-in-revenue-whats-working-whats-quietly-killing-growth)
- SOSA 2025: apps whose features are only for paid users convert 5x better than apps with free options. Hard-paywall apps keep 27% of converted users at one year vs 28% for freemium — [TechRepublic, 2025](https://www.techrepublic.com/article/news-apps-revenue-developers/)
- SOSA 2025: Business, Health & Fitness and Productivity are named as categories with strong habitual use that convert well. Most trials start on the day of download (Day 0) — [RevenueCat SOSA 2025](https://revenuecat.com/state-of-subscription-apps-2025)
- SOSA 2026: 55% of all 3-day trial cancellations happen on Day 0 — [SaaStr](https://saastr.com/the-top-10-learnings-from-revenuecats-state-of-subscription-apps-how-115000-mobile-apps-deliver-16b-in-revenue-whats-working-whats-quietly-killing-growth)
- Adapty SOIS 2026, Productivity (weekly trial plans, global): install-to-trial is about 9.8% (all categories: 10.9%). Trial-to-paid is about 29.5% (all categories: 25.6%). Refund rate is about 6.5%. First renewal is 60.3%, falling to 28.6% by the fifth renewal — [Adapty Productivity benchmarks](https://adapty.io/blog/productivity-app-subscription-benchmarks/)
- Adapty Productivity: direct buyers (no trial) are worth $56.95 vs $49.13 for trial starters. Productivity trial users convert better than average but are worth less once they pay — [Adapty Productivity benchmarks](https://adapty.io/blog/productivity-app-subscription-benchmarks/)
- Adapty SOIS 2026 headline (all categories, average of per-app rates): install-to-trial 27.8%, trial-to-paid 59.2%, first-renewal retention 45.1%. The method differs from the category figures above, so the two are not comparable — [Adapty SOIS 2026](https://adapty.io/state-of-in-app-subscriptions-report/)
- Adapty SOIS 2025 (earlier edition): install-to-trial was usually below 12%. A third-party summary says direct-to-paid flows beat trial-first funnels in Lifestyle and Productivity — [Adapty SOIS 2025 in 10 minutes](https://adapty.io/blog/state-of-in-app-subscriptions-2025-in-10-minutes/); [Subscription Insider](https://www.subscriptioninsider.com/article-type/news/whats-really-working-in-in-app-subscription-models-global-benchmarks-from-11000-apps). The same summary's "18–38% install-to-paid without trial" figure looks implausibly high next to the RevenueCat medians, so do not use it.

### Inferences
- Implied Productivity download-to-paid on a trial paywall (Adapty): 9.8% × 29.5% ≈ 2.9%. This matches the RevenueCat all-category median of about 2–2.6% (iOS).
- Suggested model inputs for iOS download-to-paid: conservative 1.0% (freemium, weak onboarding); base 2.5% (trial paywall, close to the median); optimistic 6–10% (hard paywall, moving toward the 10.7% hard-paywall median). The optimistic case is the hard-paywall median, not the top quartile.
- A hard paywall conflicts with a "privacy-first, try it" positioning. A short trial with the paywall at the end of onboarding is the middle option.

### Gaps
- RevenueCat's Productivity-specific download-to-trial, trial-to-paid and download-to-paid medians (on its 2026 Productivity page) could not be read because the page was blocked.
- I found no Superwall benchmark figures in this session.
- I could not confirm the reported "12.11% hard paywall download-to-paid" figure.

## 2. Retention: D1/D7/D30 usage retention; subscriber renewal and churn

### Takeaway
Productivity apps keep about 30% of users on Day 1, 15–24% on Day 7 and 8–10% on Day 30. Productivity has the worst first annual renewal of any RevenueCat category, at only 23%. Across all apps, about 28% of annual subscribers and 8% of monthly subscribers are still active after one year.

### Cited Findings
- OneSignal 2024 (all platforms, older data), Productivity: D1 32.86%, D7 24.23%, D30 9.63% — [OneSignal Mobile App Benchmarks 2024](https://onesignal.com/mobile-app-benchmarks-2024)
- UXCam, Productivity: D1 about 30%, D7 about 15%, D30 about 8%. Strong performers reach 12–18% on D30 — [UXCam](https://uxcam.com/blog/mobile-app-retention-benchmarks/); [Userpilot](https://userpilot.com/blog/mobile-app-retention/)
- All iOS apps: AppsFlyer Q3 2024 D1 23.9% / D7 8.3% / D30 3.7% (cited by Stream) — [Stream](https://getstream.io/blog/user-retention/). Adjust iOS D1 27% / D7 14% / D30 8% — [Adjust](https://www.adjust.com/blog/what-makes-a-good-retention-rate/). Pushwoosh 2025 iOS D7 6.89% / D30 3.10% — [Pushwoosh](https://pushwoosh.com/blog/increase-user-retention-rate)
- SOSA 2026: first annual renewal is 23% for Productivity, the lowest category. Business leads at 40%. Weekly and monthly plans renew at 53–61% in the category comparison (secondary extract) — [RevenueCat SOSA 2026 Productivity](https://www.revenuecat.com/state-of-subscription-apps-2026-productivity)
- SOSA 2026: Productivity has the highest monthly reactivation rate, 36.1% — [RevenueCat SOSA 2026 Productivity](https://www.revenuecat.com/state-of-subscription-apps-2026-productivity). SOSA 2025 also found Productivity and Photo & Video lead in reactivations — [TechRepublic](https://www.techrepublic.com/article/news-apps-revenue-developers/)
- All categories, first-year retention (SOSA 2026 vs the prior year): annual fell from 31% to 28%, monthly from 10% to 8%, weekly from 1.7% to 1.2% — [RevenueCat SOSA 2026 (via search extract)](https://www.revenuecat.com/state-of-subscription-apps)
- SOSA 2026 renewal rates: annual plans renew at 83.4% overall, monthly at 39.2%, weekly at 18.7%. 95% of annual subscribers who cancel never return. Note that the 83.4% "renewal" figure uses a different definition from the 23% Productivity "first annual renewal" figure. Check the definitions before using either — [heise](https://heise.de/-11310636); [SaaStr](https://saastr.com/the-top-10-learnings-from-revenuecats-state-of-subscription-apps-how-115000-mobile-apps-deliver-16b-in-revenue-whats-working-whats-quietly-killing-growth)
- Billing failures cause 15.2% of App Store cancellations (involuntary churn); on Google Play the figure is 32.2% — [SaaStr](https://saastr.com/the-top-10-learnings-from-revenuecats-state-of-subscription-apps-how-115000-mobile-apps-deliver-16b-in-revenue-whats-working-whats-quietly-killing-growth)
- Adapty, Productivity with trials: about 22% of annual subscribers are still active at month 12, about 17% of monthly and about 10% of weekly — [Adapty Productivity benchmarks](https://adapty.io/blog/productivity-app-subscription-benchmarks/)
- Lower-priced apps keep more subscribers: 36% median retention vs 23% for high-priced apps. Monthly-plan retention is 10.8% (low price) vs 6.1% (high price) — [9to5Mac](https://9to5mac.com/2026/03/04/new-report-looks-into-the-sustainability-of-the-subscription-app-market-for-2026/); [RevenueCat SOSA 2026](https://www.revenuecat.com/state-of-subscription-apps)

### Inferences
- Model inputs for year-1 annual-plan renewal: conservative 20%, base 25–28%, optimistic 35–40% (the Business-category level). Monthly-plan survival at month 12: conservative 6%, base 8–10%, optimistic 17%.
- Monthly subscribers churn roughly 15–20% a month in year one. This follows from about 8–17% surviving 12 months.
- Planners are a category where users often churn and come back, so the high reactivation rate supports win-back offers.

### Gaps
- I found no iOS-only D1/D7/D30 figures for Productivity from 2025–2026. The AppsFlyer 2025 retention report's Productivity table was not reachable.

## 3. Revenue: revenue per install, ARPU/LTV, price points, MRR milestone odds

### Takeaway
The median app earns about $0.23 per install by Day 14 and $0.34 by Day 60; hard-paywall apps earn $3.09 by Day 60. Only about 17–20% of apps reach $1k MRR within two years, and about 4.6–5% reach $10k. RevenueCat names Productivity as one of the hardest categories to break into.

### Cited Findings
- Median revenue per install (SOSA 2026, secondary): about $0.23 at Day 14 and $0.34 at Day 60. Health & Fitness reaches $0.66 at Day 60; Gaming reaches $0.14 — [The Social Outline](https://thesocialoutline.com/blog/download-to-paid-conversion-rate-benchmarks); [Strataigize](https://www.strataigize.com/insights/paywall-conversion-benchmarks-2026/)
- Day-60 revenue per install: hard paywall $3.09 vs freemium $0.38 (SOSA 2026, secondary) — [Strataigize](https://www.strataigize.com/insights/paywall-conversion-benchmarks-2026/)
- SOSA 2025: about 20% of apps reach $1,000 MRR and 5% reach $10,000 — [TechRepublic, 2025](https://www.techrepublic.com/article/news-apps-revenue-developers/)
- SOSA 2026: the share of new apps reaching $1k MRR within two years fell from 19% to 17%. The share reaching $10k fell from 5.3% to 4.6% — [ppc.land](https://ppc.land/the-app-middle-class-is-dying-and-revenuecats-data-shows-exactly-how-fast/); [RevenueCat SOSA 2026 insights](https://www.revenuecat.com/sosa-26-insights). An earlier TechCrunch report (2024 edition) put the $10k share at 3.5% — [TechCrunch, Mar 2024](https://techcrunch.com/2024/03/12/most-subscription-mobile-apps-dont-make-money-new-report-shows/)
- SOSA 2026: Education, Productivity, Travel, Shopping and Business were the hardest categories in which to reach revenue milestones — [9to5Mac](https://9to5mac.com/2026/03/04/new-report-looks-into-the-sustainability-of-the-subscription-app-market-for-2026/)
- SOSA 2026: the top 25% of apps grew MRR by 80% year on year and the top 10% by 306%, while the bottom 25% fell 33% — [9to5Mac](https://9to5mac.com/2026/03/04/new-report-looks-into-the-sustainability-of-the-subscription-app-market-for-2026/)
- New subscription app launches grew from about 2,000 a month (Jan 2022) to 14,700 a month (Jan 2026). Apps launched in 2025 or later earn only 3% of subscription revenue; apps launched before 2020 earn 69% — [9to5Mac](https://9to5mac.com/2026/03/04/new-report-looks-into-the-sustainability-of-the-subscription-app-market-for-2026/)
- SOSA 2026: AI apps earn 41% more per user but churn 30% faster — [ppc.land](https://ppc.land/ai-apps-earn-41-more-per-user-but-churn-30-faster-revenuecat-finds/)
- Adapty Productivity: a paying direct buyer is worth about $56.95 and a trial-converted payer about $49.13 (Adapty's LTV-type value per payer) — [Adapty Productivity benchmarks](https://adapty.io/blog/productivity-app-subscription-benchmarks/)
- Price points (SOSA 2024, older data, all categories): the most common monthly price was $10, and the average monthly price rose from $7.05 to $8.01 — [RevenueCat SOSA 2024](https://revenuecat.com/state-of-subscription-apps-2024/)

### Inferences
- Revenue per install for the model: conservative $0.15–0.25 (freemium), base $0.35–0.60, optimistic $1.50–3.00 (hard paywall). Combined with the Adapty value per payer of about $50, a 2.5% download-to-paid rate gives about $1.25 of lifetime gross revenue per install before Apple's commission.
- The base rate for reaching $10k MRR is about 1 in 20 apps. A neutral prior for a Productivity planner should be below that average, given RevenueCat's "hardest categories" finding and the rising number of launches.

### Gaps
- I found no median annual price for the Productivity category in 2025–2026. Indicative competitor prices should come from App Store listings.
- I found no top-quartile revenue per install for Productivity.

## 4. Acquisition costs: Apple Ads, Meta, organic

### Takeaway
On Apple Ads in the US, Productivity costs about $1.55 per tap and $3.13 per install (AppTweak, 2025 data). With a 2.5% download-to-paid rate, that is about $125 per paying subscriber, well above a value per payer of about $50. Paid acquisition at median conversion therefore loses money; ASO and organic channels must carry the business. I found no reliable figures for Gulf states or Egypt.

### Cited Findings
- AppTweak, US, 2025 data: Productivity cost per tap $1.55, cost per install median $3.13. Utilities $2.90, Music $2.11. Overall US cost per tap $1.91; global median $0.92 — [AppTweak Apple Ads benchmarks](https://www.apptweak.com/aso-blog/apple-ads-benchmarks)
- Adapty Apple Ads benchmarks 2026 (90 countries): US cost per tap $1.58 and cost per acquisition $2.51 across all categories. Within Productivity, AI Chatbots cost $2.32 per acquisition and PDF Reader $4.31 — [Adapty Apple Ads benchmarks 2026](https://adapty.io/blog/apple-ads-benchmarks-2026/)
- SplitMetrics (2024 data): Productivity acquisition costs are "more stable and affordable"; EMEA is described as a "balanced alternative". No numbers were given — [AppDeveloperMagazine](https://appdevelopermagazine.com/apple-ads-search-results-benchmarks-report-2025/)
- A 2025 guide gives typical US Apple Search Ads costs of $2.50–4.00 per install — [Mobile Action, ASO for indie developers](https://www.mobileaction.co/blog/aso-for-indie-developers)
- Meta, UAE (Superads.ai, one vendor, uneven samples): average cost per app install across all industries is $17.06 vs a $21.83 baseline. Industry figures range from $0.91 (entertainment) to $29.90 (SaaS). This mixes app types and platforms, so treat it as directional only — [Superads UAE](https://www.superads.ai/facebook-ads-costs/cost-per-app-install/united-arab-emirates)
- Adapty's Meta Ads benchmark (Q3 2026) covers 5,000 subscription apps in 45 countries, and notes that Meta models iOS installs. I could not see its country-level figures — [Adapty Meta Ads benchmarks](https://adapty.io/meta-ads-benchmarks/)
- Organic: about 60–65% of App Store downloads come from search (a figure attributed to Apple, cited second-hand) — [Mobile Action](https://www.mobileaction.co/blog/aso-for-indie-developers)
- TikTok and creator marketing: I found only qualitative claims (e.g. "goldmines for organic reach" for Gen Z and Millennial consumer apps), with no reliable conversion data for indie apps — [Indie Hackers](https://www.indiehackers.com/post/why-indie-hackers-should-rethink-mobile-app-marketing-in-2025-8bc7b2998c); [dev.to channel review](https://dev.to/snake_sun/i-researched-10-ios-distribution-channels-for-2026-here-is-what-indie-devs-should-skip-58gj)
- Indie developers on Apple's forums describe ASO as a constant uphill battle in 2025 — [Apple Developer Forums](https://developer.apple.com/forums/thread/803716)

### Inferences
- US cost per paying subscriber: $3.13 / 2.5% ≈ $125 (base); $3.13 / 10.7% ≈ $29 (hard paywall); $3.13 / 1% ≈ $313 (conservative). Only a hard paywall, or a much higher value per payer, makes paid Apple Ads profitable at Adapty's roughly $50 value per payer.
- Gulf storefronts probably have lower Apple Ads costs than the US (the global median cost per tap is half the US figure), but this is not verified for Productivity.

### Gaps
- I found no cost per install for Apple Ads or Meta in Saudi Arabia or Egypt, and no iOS-specific Meta cost per install for the UAE.
- I found no cost per trial or cost per subscriber for Productivity from a primary source.
- I found no quantified results for TikTok or creator marketing for indie apps.

## 5. Platform fees, legal changes and fixed costs

### Takeaway
A solo founder earning under $1M a year pays a 15% commission (Small Business Program). Subscriptions also drop to 15% after a subscriber's first year. In the US, external payment links are allowed, but Apple can now charge a "reasonable" commission on them; the amount is still being set by the district court, and the Supreme Court has agreed to hear Apple's appeal (2026). In the EU, from October 2026, App Store in-app purchases carry a 26% commission.

### Cited Findings
- Small Business Program: 15% commission instead of 30% for developers earning up to $1M a year, launched in 2020 — [TechCrunch, Nov 2020](https://techcrunch.com/2020/11/18/apple-to-reduce-app-store-fees-for-small-businesses-with-under-1-million-in-revenues); [Adapty SBP guide 2026](https://adapty.io/blog/app-store-small-business-program/)
- EU (Apple newsroom, Aug 2026): 15% for Small Business Program participants and for auto-renewing subscriptions after the first year. 26% for App Store apps using Apple in-app purchase. The per-install Core Technology Fee is replaced by a 5% Core Technology Commission on digital sales in apps distributed outside the App Store. The changes take effect on 1 October 2026 — [Apple Newsroom, Aug 2026](https://apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union); [MacRumors, Aug 2026](https://macrumors.com/2026/08/18/eu-app-store-fee-change)
- US, Epic v. Apple: in April 2025 the court found Apple in contempt. From May 2025 Apple had to allow external purchase links with no commission — [MacRumors, Apr 2025](https://www.macrumors.com/2025/04/30/apple-app-store-anti-steering-injunction-violation)
- In December 2025 the Ninth Circuit upheld the contempt finding but allowed Apple to charge a "reasonable" commission on purchases through external links. It called 27% too high and sent the fee calculation back to the district court — [MacRumors, Dec 2025](https://www.macrumors.com/2025/12/11/apple-app-store-fees-external-payment-links/)
- Rehearing was denied in March 2026. In April 2026 the stay was reversed and the case returned to Judge Gonzalez Rogers to set the fee — [AppleInsider, Mar 2026](https://appleinsider.com/articles/26/03/30/the-epic-vs-apple-case-wont-get-a-rehearing-for-app-store-fees); [MacRumors, Apr 2026](https://www.macrumors.com/2026/04/29/epic-games-wins-reversal-app-store-fee-battle/)
- In June 2026 the Supreme Court agreed to hear Apple's appeal of the contempt ruling. The district-court fee takes effect only if the contempt ruling stands — [MacRumors, Jun 2026](https://macrumors.com/2026/06/30/apple-epic-games-supreme-court)
- Apple changes storefront prices and taxes periodically. One notice updated Egypt, Nigeria, Tanzania and Türkiye prices for apps and in-app purchases but excluded auto-renewable subscriptions — [Apple Developer News](https://developer.apple.com/news/?id=9o2nwe38)
- iOS developer rates (marketplace listings, 2025): US mid-level freelancers about $51–61/hr (Flexiple, Contra). One vendor gives $108–165/hr, which looks high. UAE and Egypt Upwork listings are about $18–35/hr — [Flexiple](https://flexiple.com/ios/hourly-rate); [Contra 2025](https://contra.com/p/W3bZqPv6-the-true-cost-of-hiring-i-os-developers-a-2025-global-breakdown); [Secondtalent](https://www.secondtalent.com/cost-to-hire/ios-developer/); [Upwork Egypt](https://www.upwork.com/hire/ios-developers/eg/); [Upwork UAE](https://www.upwork.com/hire/ios-developers/ae/)

### Inferences
- Effective commission for the model: 15% (Small Business Program). External US web checkout could lower it further, but the fee is legally unsettled, and conversion on a web checkout is usually lower. Do not rely on it in the base case.
- An offline-only app with no backend has close to zero server cost. Fixed costs are mainly the developer membership, a domain and privacy-policy hosting, design assets and the founder's time.

### Gaps
- Apple Developer Program fee: the widely known $99 a year was NOT confirmed by a source in this session. Check developer.apple.com/programs.
- I found no sourced cost for a sync or token backend. Options to price: CloudKit (no separate charge for typical use), RevenueCat (free tier up to a revenue threshold). Neither was confirmed here.
- VAT/tax: Apple collects and remits VAT in many storefronts (UAE 5%, KSA 15%, Egypt 14%). These rates were not confirmed by a source in this session.

## 6. Regional pricing: UAE, Saudi Arabia, Egypt

### Takeaway
Egypt has among the lowest relative subscription prices on the App Store (Adapty Pricing Index). Gulf storefronts can usually keep prices close to the US level. Sourced data on how regional pricing changes conversion in the Middle East and North Africa (MENA) is thin.

### Cited Findings
- The Adapty Pricing Index (median prices from about 11,000 apps) shows Egypt and Nigeria with the lowest subscription prices relative to the US. The exact index values were not extracted — [Adapty Pricing Index PDF](https://uploads.adapty.io/adapty_pricing_index.pdf)
- A vendor guide (2026) suggests Apple's equivalent pricing as the baseline for Saudi Arabia and the UAE, treated as separate storefronts, and an Egypt price of about $2.50–3.00 USD-equivalent against $9.99 in the UAE — [AppsOps MENA pricing guide](https://appsops.store/blog/app-store-pricing-mena-saudi-uae-egypt-2026)
- Subscription price increases above Apple's per-storefront thresholds require subscribers to consent, which affects later price rises — [App Store Connect Help](https://developer.apple.com/help/app-store-connect/reference/auto-renewable-subscription-price-increase-thresholds)
- Lower-priced apps keep subscribers better (36% vs 23% median), which supports lower prices in markets with less purchasing power — [9to5Mac](https://9to5mac.com/2026/03/04/new-report-looks-into-the-sustainability-of-the-subscription-app-market-for-2026/)

### Inferences
- Egypt can bring volume and reviews but little revenue: at $2.50–3.00 a year-equivalent price, each install there is worth roughly a quarter of a US install. The Gulf (UAE and Saudi Arabia) can be priced close to US levels.

### Gaps
- I found no conversion-rate data by MENA country for subscription apps.
- I found no current Apple price-tier tables for the UAE, Saudi Arabia or Egypt; check them in App Store Connect.
- I found no sourced smartphone-share or iOS-share figures for these markets.
