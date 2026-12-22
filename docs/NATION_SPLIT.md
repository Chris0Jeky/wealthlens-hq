# Why the scenario explorer has no results by nation

Decided 2026-12-22. The published data does not support a split of wealth tax revenue between
England, Scotland and Wales, so the site shows none. Readers get the short version at
`/methodology#nations-heading`.

## What the model does

`synth/population.py` draws every household from one Great Britain wealth curve and then assigns a
nation at random by household share. Any difference per head between nations is chance. With more
households the split settles on the household shares, which is not a finding about wealth.

| Nation | ONS total, £bn | Live file (2,000 households), £bn | Gap | 200,000 households, £bn | Gap |
| --- | --- | --- | --- | --- | --- |
| England | 11,952 | 11,764 | 2% low | 11,915 | under 1% low |
| Scotland | 1,042 | 797 | 23% low | 1,287 | 23% high |
| Wales | 574 | 743 | 29% high | 684 | 19% high |

ONS gives a 95% margin for each total: £11,606bn to £12,298bn for England, £947bn to £1,136bn for
Scotland and £508bn to £639bn for Wales ([quality indicators](https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/wealthingreatbritainwave5qualityindicators),
Table 1.1, accessed 2026-12-22). The live file's Scotland and Wales totals fall outside theirs.

The Great Britain headline does hold: the live £18.9bn sits beside a mean of £18.9bn over 200 other
seeds at 2,000 households (nine in ten between £14.6bn and £24.6bn) and £19.2bn over four seeds at
50,000.

## What is published

ONS, Total Wealth in Great Britain, April 2020 to March 2022, released 24 January 2025, accessed
2026-12-22 ([dataset](https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain)),
Tables 2.7 and 2.8:

| Nation | Total, £m | Households | Interviewed | 25th percentile | Median | 75th percentile |
| --- | --- | --- | --- | --- | --- | --- |
| England | 11,952,170 | 23,136,000 | 13,081 | £72,200 | £300,100 | £681,100 |
| Scotland | 1,041,963 | 2,506,000 | 1,229 | £57,500 | £239,500 | £546,100 |
| Wales | 573,756 | 1,348,000 | 820 | £72,900 | £266,900 | £585,100 |

A tax above £1m needs the share of households above £1m and their wealth. Table 2.5 gives the share
for Great Britain only (14%). ONS says an estimate for Wales would be a bespoke, probably chargeable,
analysis ([FOI-2026-3784](https://www.ons.gov.uk/aboutus/transparencyandgovernance/freedomofinformationfoi/householdwealthandchildrenunderfiveinwales),
accessed 2026-12-22). The Scottish Government's Wealth in Scotland 2006-2020 gives decile medians for
2018 to 2020 and warns that its top tenth is "a small, diverse sample". Its 2006-2022 edition could
not be read: the only copy found, at the Scottish web archive, answered with a bot check.

## How much the missing figure matters

Each curve below matches a nation's published total and all three quartile points exactly. Only the
top quarter varies: the start of the top tenth moves in steps of £5,000, wealth rises in equal
proportions from the 75th percentile to that point, and the Pareto exponent above it (kept between
1.5 and 4) is solved so that the total still matches. These are the extremes of one family of curves,
not bounds: other shapes that fit the same figures could fall outside them. Revenue is 1% of
household wealth above £1m, before any change in behaviour.

| Nation | Lowest | Highest | Highest over lowest |
| --- | --- | --- | --- |
| England | £26.4bn | £33.1bn | 1.3 |
| Scotland | £1.57bn | £2.61bn | 1.7 |
| Wales | £0.74bn | £1.33bn | 1.8 |

Run `python automation/data-pipelines/nation_split_range.py` to print this table.

## What would change the decision

Any one of: a published share above £1m or top tenth by nation for the same period; a bespoke ONS
table; or licensed survey microdata (UK Data Service). The first two would also need a sampling error,
given 820 and 1,229 interviews.
