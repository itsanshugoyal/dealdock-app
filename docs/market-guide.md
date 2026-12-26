# The market guide

The last resort for "what could this be worth?", researched in December 2026. Code: `packages/core/src/market-guide.ts` (the figures) and `packages/core/src/deal-estimate.ts` (the order).

## Where an estimate comes from

DealDock uses the best thing it knows, in this order, and says which on screen:

1. **The budget the brand named** ("their budget"). It carries to their follow-ups in the same conversation for 14 days.
2. **The creator's own offers** for what was asked, with their usage and exclusivity prices ("from your prices").
3. **Past deals of the same kind**, at least two in the last 18 months ("from your past deals").
4. **The usual range** saved in onboarding or Settings ("your usual range").
5. **This guide**, from follower count and what was asked ("rough market guide", with a "~"). Brand deals only.

A message that says it is gifted only has no fee, so it shows none. The newest message about money wins, not the highest. No model is involved: the same facts always give the same number. Saving a price, a range or audience numbers works out the open conversations again. Drafts quote offers only, never an estimate.

## The figures

One Instagram Reel, one-off, organic use only. The guide shows the middle half of the band, not the whole of it.

| Followers | India (₹) | US ($) |
|---|---|---|
| 1,000 | 700–2,500 | 50–150 |
| 3,000 | 1,100–4,500 | 100–200 |
| 8,000 | between the rows | 150–300 |
| 30,000 | 4,000–24,000 | 300–900 |
| 75,000 | 8,000–40,000 | between the rows |
| 120,000 | between the rows | 1,200–2,500 |
| 220,000 | 17,000–75,000 | 1,800–4,000 |
| 500,000 | between the rows | 4,000–7,700 |
| 700,000 | 85,000–4,00,000 | between the rows |
| 3 million | 2,00,000–12,00,000 | 7,000–15,000 |
| 10 million | 6,00,000–25,00,000 | 15,000–50,000 |

Sizes in between are read off the line joining the rows. Under 1,000 followers there is no guide. UK, euro and Gulf prices are the US ones × 0.62, 0.7 and 2.85 (exchange rate and local level together); these are the thinnest part of the guide.

Then, in order:

- **Views.** If the average views per Reel are known: the square root of (views ÷ what's usual for that size), kept between 0.6 and 2. Otherwise engagement against what's usual, between 0.75 and 1.35.
- **Niche.** Finance 1.5, tech 1.35, education and business 1.3, beauty, health, parenting and travel 1.1, fashion 0.95, food 0.9, comedy 0.8.
- **What was asked,** against one Reel: Story 0.3 (0.05 for each next one), post 0.6, carousel 0.7, Short 0.6, YouTube video 1.4, live 1, UGC 0.6. Two or more pieces 10% off, six or more 20% off.
- **Usage.** Reposting rights 1.2, paid ads 1.4, for good 1.8.
- **Exclusivity.** 1.25, or 1.5 from three months.

It never goes below the creator's own minimum fee, and rounds to two figures.

## What it rests on

Published prices for one Reel in India, by size:

| Source | Under 10K | 10–100K | 100K–1M | 1M+ |
|---|---|---|---|---|
| Qolab marketplace, 1,414 creators, Dec 2026 (median) | 1,087 | 3,050 | 11,200 | |
| Qolab, 385 creators, Oct 2026 (median) | 1,212 | 5,095 | 19,367 | |
| Hypee, about 5,700 creators | 1,500 | 3,000–5,000 | 5,000 | |
| Digital Berries, 1,063 rate cards | 8,000 | 25,000–40,000 | 60,000–85,000 | 1,60,000 |
| BrandGrow (median) | 4,500 | 22,000 | 75,000 | |
| Veridian Code, 63 quotes (middle) | 3,200 | 24,500 | 1,06,000–3,97,000 | 11,73,000 |
| Kofluence card, July 2026 | 1,000–12,000 | 2,000–80,000 | 84,000–7.9 lakh | 8 lakh+ |

US prices: Aspire (June 2026, about 1,200 creators: $250, $750, $1,800 and $4,000 for 2.5–25K, 25–60K, 60–250K and 250K–1M), Later, Virev and HypeAuditor. UK, euro and Gulf levels: Influencity and Kolect. Usual views and engagement by size: Innex (1.4 million creators), Virev, Kofluence and Qolab. Format, usage, exclusivity and niche factors: the middle of what these and other rate guides publish.

Links: [Qolab](https://qolab.in/blog/how-much-do-influencers-charge-india-brand-guide), [BrandGrow](https://brandgrowagency.com/research/india-influencer-pricing-report-2026), [Veridian Code](https://veridiancode.com/guides/influencer-marketing-cost-india), [Kofluence](https://kofluence.com/?p=68787), [Virev](https://virev.ai/blog/influencer-rates-study), [Influencity](https://influencity.com/resources/studies/influencer-pricing-benchmark), [Innex](https://innexai.ai/data-lab/instagram-reels-views-by-follower-count).

## How far to trust it

- Sources for the same size differ by up to ten times. Marketplaces (small creators, open to offers) sit low and agencies sit high, so each band runs from the first to the second.
- Nearly all are **asking** prices. Where both are known, what's paid is about 10% lower (Collabstr).
- Nearly every source sells creator services, and much of the Indian agreement traces back to one set of 63 quotes.
- The factors are our reading of ranges, not measurements.

So it is a starting point for a creator who has told DealDock nothing, and the first offer, range or two recorded deals replace it. DealDock's own recorded deals will be better evidence than any of this: once there are enough across creators, check the bands against them. Look at the figures again by December 2027.
