# Changelog

All notable changes to WealthLens HQ are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Four chart pages that were a chart under a label now open with a plain headline and what the figures say: house prices against pay, capital gains, weekly pay and inheritance tax. The house price chart draws all ten regions, where it left out the North West and the North East
- "The same age, twelve years on" (`/charts/wealth-by-age`): median household wealth by age of the household head, 2006 to 2008 against 2018 to 2020, from published ONS tables, with its dataset

### Fixed
- The wealth calculator's row of amounts cut £1,200,500 short, and the Calculate button on both calculators stood shorter than the box beside it
- On a phone, pages with a chart opened as wide as a desktop until the app had loaded, and an amount typed into a calculator in that time was lost
- The older overview page at `/charts/` said the poorest tenth of households have negative wealth, that the richest tenth hold nearly half, and that output has outgrown pay since the 1970s. None of the three matched the charts it links to. Its sentences now quote the site's own data, and a test keeps them in step
- The capital gains picture at `/charts/hmrc_cgt_concentration.html` quotes HMRC's share for gains of £2m or more instead of "the vast majority"

### Removed
- The newsletter form at the foot of every page. The mailing list behind it was never created, so every address typed into it was refused and lost. The site asks for no email address until a real list is set up
- The chart of wealth by generation, with its data: its figures could not be matched to a published table (taken down 2026-12-23)

### Changed
- Every page, link card and dataset table with household wealth figures for April 2020 to March 2022 now says that ONS found errors in some private pensions on 3 December 2026 and will publish corrected tables. Only the wealth-by-age and children pages said so before
- The wealth-by-tenth chart says which period its figures cover
- The wealth-by-tenth picture gives the survey's corrected response rate, 43% (ONS first published 41%)

## [0.2.0] - 2026-05-16

### Added
- 10 data pipelines: WID, ONS housing, ONS wealth, HMRC CGT, wealth-by-decile, productivity-pay, GDHI, tax composition, BoE rates, child poverty, generational wealth
- FastAPI backend: health, data listing, metadata, columns, summary stats, CSV download endpoints
- Security headers, GZip compression, rate limiting, error envelope middleware
- Vue 3 frontend: 40+ components and composables (Tooltip, Modal, Toast, Badge, ProgressBar, SkeletonLoader, Accordion, TabGroup, NavBar, ConfirmDialog, etc.)
- Dark mode with system preference detection
- Broadsheet-aesthetic chart page redesign
- WCAG AA accessibility: keyboard navigation, focus management, reduced motion, ARIA labels, skip links
- Privacy-respecting analytics integration
- DatasetDetailView with metadata and data preview
- WealthCalculatorView tool
- About page, methodology section, 404 page
- PWA manifest for installable web app
- chart_to_social.py for social media image generation (4 platform sizes)
- CodeQL security scanning workflow
- 874 tests (156 root + 135 backend + 583 frontend)
- Dependabot for Python, npm, and GitHub Actions

### Fixed
- CI mypy scoped to backend only
- Replaced IOError alias with OSError (ruff UP024)
- Suppressed mypy false positive on DataFrame.where(None)
- Seed CSV alignment for all 10 pipeline integration tests
- TypeScript strict mode errors across all frontend components
- ESLint unused imports and variables

## [0.1.0] - 2026-05-15 (retroactive, no git tag)

### Added
- Initial repository scaffold (tasks, research, strategy, docs)
- Data pipelines: WID wealth shares, ONS housing affordability, ONS wealth, HMRC CGT
- Static HTML chart pages generated from pipeline output
- GitHub Pages deployment workflow
- Weekly data update workflow
