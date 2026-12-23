<script setup lang="ts">
/**
 * HomeView — the editorial front page.
 *
 * Broadsheet structure: one sourced headline figure (the lead), the story, the one-minute
 * questions, the featured chart inline, a tools row, the full chart index grouped by pillar, then
 * the dataset/download layer. Every figure on this page is grounded in the
 * WID p90p100/p99p100 series the wealth-shares article plots (values
 * verified 2026-06-19 against public/data/wealth-shares.json — see the
 * provenance comment in chartArticles.ts).
 */
import { onMounted, computed, ref, defineAsyncComponent } from "vue"
import { useDataStore } from "@/stores/data"
import DatasetCard from "@/components/DatasetCard.vue"
import DatasetSearch from "@/components/DatasetSearch.vue"
import ResponsiveGrid from "@/components/ResponsiveGrid.vue"
import ChartSkeleton from "@/components/ChartSkeleton.vue"
import ChartLoadError from "@/components/ChartLoadError.vue"
import MinuteQuestions from "@/components/MinuteQuestions.vue"
import { CHART_METADATA } from "@/utils/chartConstants"
import { prefetchRouteComponents } from "@/utils/prefetch"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import { chartDisplayTitle } from "@/config/chartArticles"
import { HOME_PILLARS } from "@/config/homePillars"
import { MINUTE_QUESTIONS, questionPath } from "@/config/questions"
import { MAP_CREDIT } from "@/config/mapCredit"
import { STORY_ON_FRONT_PAGE, TOOLS } from "@/config/tools"

/** Featured chart is lazy so the echarts chunk loads after first paint. */
const WealthSharesChart = defineAsyncComponent({
  loader: () => import("@/components/WealthSharesChart.vue"),
  loadingComponent: ChartSkeleton,
  errorComponent: ChartLoadError,
  delay: 200,
  timeout: 10000,
})

const store = useDataStore()
const searchFilter = ref<{ active: boolean; names: string[] }>({
  active: false,
  names: [],
})

usePageMeta({
  title: "UK Wealth Inequality Dashboard",
  description:
    "The wealthiest 10% hold 57% of UK personal wealth (WID, 2025). Open-source, source-backed charts, calculators, and a policy simulator — every figure cites its source.",
  url: `${SITE_URL}/`,
  image: `${SITE_URL}/og/og-landing.png`,
  imageAlt: "WealthLens UK — UK Wealth Inequality. 57% of wealth held by top 10%.",
  twitterCard: "summary_large_image",
})

/**
 * The tools list leaves out the questions, which have their own section above it. With the story
 * switched off here, its line goes too.
 */
const asked = new Set(MINUTE_QUESTIONS.map(({ slug }) => questionPath(slug)))
const tools = TOOLS.filter(
  (tool) => !asked.has(tool.to) && (STORY_ON_FRONT_PAGE || tool.to !== "/story"),
)

/** All 10 datasets in display order (the downloadable data layer). */
const ALL_DATASETS = [
  "wealth-shares",
  "housing-affordability",
  "cgt-concentration",
  "wealth-by-decile",
  "wealth-by-age",
  "productivity-pay",
  "gdhi-by-region",
  "tax-composition",
  "boe-rates",
  "child-poverty",
] as const

/** Fallback descriptions for datasets without chart metadata. */
const FALLBACK_DESCRIPTIONS: Record<string, string> = {
  "wealth-shares": "Top 1% and 10% share of UK net personal wealth since 1820 (WID)",
  "housing-affordability": "House price to earnings ratio by region, 1997-2025 (ONS)",
  "cgt-concentration": "Capital gains concentration by size of gain (HMRC)",
  "wealth-by-decile": "Total net wealth by decile group in Great Britain (ONS WAS)",
  "wealth-by-age":
    "Median household wealth by age of the household head, 2006 to 2008 and 2018 to 2020 (ONS WAS)",
  "productivity-pay": "Output per hour and real average weekly earnings since 2000 (ONS)",
  "gdhi-by-region": "Gross disposable household income by UK region (ONS)",
  "tax-composition": "Cash receipts from five UK taxes (HMRC)",
  "boe-rates":
    "Monthly-average official Bank Rate (BoE IUMABEDR) and CPI annual rate (ONS D7G7, MM23)",
  "child-poverty": "Children in relative poverty by UK region and nation (DWP)",
}

/** Local state for metadata enrichment (does not gate card rendering). */
const metadataLoading = ref(true)
const metadataError = ref<string | null>(null)

/** Connectivity warning when fetchDatasets fails (non-blocking — cards are hardcoded). */
const datasetsError = ref<string | null>(null)

const visibleDatasets = computed(() => {
  if (!searchFilter.value.active) return ALL_DATASETS
  const allowed = new Set(searchFilter.value.names)
  return ALL_DATASETS.filter((name) => allowed.has(name))
})

function onSearchFiltered(payload: { active: boolean; names: string[] }) {
  searchFilter.value = payload
}

/** Get description for a dataset from metadata or fallback. */
function getDescription(name: string): string {
  const meta = store.metadata.get(name)
  if (meta?.description) return meta.description
  const chart = Object.values(CHART_METADATA).find((c) => c.name === name)
  if (chart?.description) return chart.description
  return FALLBACK_DESCRIPTIONS[name] ?? "UK inequality dataset"
}

onMounted(async () => {
  // Track both fetches with Promise.allSettled so neither silently fails
  const results = await Promise.allSettled([
    store.fetchDatasets(),
    store.fetchAllMetadata(),
    store.fetchFreshness(),
  ])

  metadataLoading.value = false

  // Report dataset fetch failure (non-blocking — card list is hardcoded)
  if (results[0].status === "rejected") {
    datasetsError.value =
      results[0].reason instanceof Error
        ? results[0].reason.message
        : "Failed to connect to data service"
  }

  // Report metadata enrichment failure (non-blocking — fallback descriptions used)
  if (results[1].status === "rejected") {
    metadataError.value =
      results[1].reason instanceof Error ? results[1].reason.message : "Failed to load metadata"
  }

  // Prefetch the most likely next navigations after idle
  prefetchRouteComponents([
    () => import("@/views/ChartView.vue"),
    () => import("@/views/DatasetDetailView.vue"),
  ])
})
</script>

<template>
  <div class="front max-w-6xl mx-auto px-6 py-10">
    <!-- ================= LEAD STORY ================= -->
    <section class="lead" aria-labelledby="lead-heading">
      <p class="kicker">The headline</p>
      <h1 id="lead-heading" class="lead-claim">
        The wealthiest 10% hold
        <span class="lead-figure"
          >57<sup aria-hidden="true">%</sup><span class="sr-only"> per cent</span></span
        >
        of all UK personal wealth
      </h1>
      <p class="lead-standfirst">
        The top 1% alone hold 21%. The other nine in ten adults share 43%, less than the top tenth
        holds by itself. In every year of the series, back to 1820, the top tenth has held more than
        half.
      </p>
      <p class="lead-source">
        Source:
        <a href="https://wid.world" target="_blank" rel="noopener">World Inequality Database</a>
        · net personal wealth, UK, 2025 · accessed 22 December 2026 · CC-BY 4.0
      </p>
      <div class="lead-actions">
        <router-link to="/charts/wealth-shares" class="wl-btn wl-btn--red">
          Read the full story →
        </router-link>
        <router-link to="/methodology" class="wl-btn wl-btn--ghost">How we source this</router-link>
      </div>
    </section>

    <!-- ================= STORY ================= -->
    <section v-if="STORY_ON_FRONT_PAGE" class="story-lead" aria-labelledby="story-heading">
      <router-link to="/story" class="story-link">
        <img
          src="@/assets/hundred-households.webp"
          width="1200"
          height="977"
          alt="A hundred wooden pegs on stacks of coloured coins: almost flat at the front, one tower at the back."
        />
        <span class="story-text">
          <span class="kicker">Two-minute story</span>
          <span id="story-heading" class="story-name">A hundred households, a thousand coins</span>
          <span class="story-blurb"
            >All the household wealth in Great Britain, shared out as the survey found it. One of
            the hundred is yours.</span
          >
          <span class="wl-btn wl-btn--red">Start the story</span>
        </span>
      </router-link>
      <p class="story-source">
        Source: ONS Wealth and Assets Survey, April 2020 to March 2022, households in Great Britain.
      </p>
    </section>

    <!-- ================= ONE-MINUTE QUESTIONS ================= -->
    <MinuteQuestions />

    <!-- ================= THE NIGHT MAP ================= -->
    <section class="map-lead" aria-labelledby="map-heading">
      <router-link to="/tools/night-map" class="story-link">
        <img
          src="@/assets/night-map.png"
          width="1200"
          height="760"
          loading="lazy"
          alt="Two maps of England and Wales by night: 1997 with most councils lit and some hatched for want of a figure, 2025 with few lit."
        />
        <span class="story-text">
          <span class="kicker">One map, twelve seconds</span>
          <span id="map-heading" class="story-name">The lights of 1997</span>
          <span class="story-blurb"
            >Every light is a council where a typical home cost less than five years' pay. Press
            play, and look for your own.</span
          >
          <span class="wl-btn wl-btn--red">See the map</span>
        </span>
      </router-link>
      <p class="story-source">
        Source: ONS, House price to workplace-based earnings ratio, 1997 to 2025, England and Wales.
        Hatched: no figure that year. {{ MAP_CREDIT }}.
      </p>
    </section>

    <!-- ================= FEATURED CHART ================= -->
    <section class="featured" aria-labelledby="featured-heading">
      <div class="rule-head"><span>Featured chart</span></div>
      <h2 id="featured-heading" class="section-title">Two centuries of concentration</h2>
      <figure class="featured-figure">
        <WealthSharesChart />
        <figcaption class="featured-caption">
          Share of UK net personal wealth held by the top 10% and the top 1%, 1820–2025. Source:
          <a href="https://wid.world" target="_blank" rel="noopener">World Inequality Database</a>
          (accessed 22 December 2026) · CC-BY 4.0.
        </figcaption>
      </figure>
      <router-link to="/charts/wealth-shares" class="section-more">
        Open the full article →
      </router-link>
    </section>

    <!-- ================= TOOLS ================= -->
    <section class="tools" aria-labelledby="tools-heading">
      <div class="rule-head"><span>Do the numbers yourself</span></div>
      <h2 id="tools-heading" class="section-title">Interactive tools</h2>
      <ul class="tools-grid" role="list">
        <li v-for="tool in tools" :key="tool.to" class="tool-card">
          <router-link :to="tool.to" class="tool-link">
            <span class="tool-name">{{ tool.name }}</span>
            <span class="tool-blurb">{{ tool.blurb }}</span>
          </router-link>
        </li>
      </ul>
    </section>

    <!-- ================= ALL CHARTS BY PILLAR ================= -->
    <section id="charts" class="pillars" aria-labelledby="charts-heading">
      <div class="rule-head"><span>The data</span></div>
      <h2 id="charts-heading" class="section-title">All 12 charts</h2>
      <div class="pillars-grid">
        <div v-for="pillar in HOME_PILLARS" :key="pillar.label" class="pillar">
          <h3 class="pillar-label">{{ pillar.label }}</h3>
          <ul class="pillar-list" role="list">
            <li v-for="slug in pillar.charts" :key="slug">
              <router-link :to="`/charts/${slug}`" class="pillar-link">
                {{ chartDisplayTitle(slug) }}
              </router-link>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- ================= DATA LAYER ================= -->
    <section class="datasets" aria-labelledby="datasets-heading">
      <div class="rule-head"><span>Downloads</span></div>
      <h2 id="datasets-heading" class="section-title">Datasets &amp; downloads</h2>

      <!-- Dataset search/filter -->
      <DatasetSearch @filtered-change="onSearchFiltered" />

      <!-- Dataset connectivity warning (non-blocking — cards are hardcoded) -->
      <div
        v-if="datasetsError"
        role="status"
        class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 p-4 mb-4"
      >
        <p class="text-sm text-amber-800 dark:text-amber-200">
          Unable to reach the data service — showing cached dataset list.
        </p>
      </div>

      <!-- Metadata enrichment error (non-blocking) -->
      <div
        v-if="metadataError"
        role="status"
        class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 p-4 mb-4"
      >
        <p class="text-sm text-amber-800 dark:text-amber-200">
          Metadata enrichment unavailable — showing default descriptions.
        </p>
      </div>

      <!-- Dataset cards always render (hardcoded data, no API dependency) -->
      <ResponsiveGrid min-width="280px" gap="1.5rem" role="list">
        <div v-for="name in visibleDatasets" :key="name" role="listitem">
          <DatasetCard
            :name="name"
            :description="getDescription(name)"
            :freshness="store.freshness?.[name]"
          />
        </div>
      </ResponsiveGrid>
    </section>
  </div>
</template>

<style scoped>
/* ---------- shared section furniture (broadsheet rules) ---------- */
.kicker,
.rule-head span {
  font-family: var(--wl-mono);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--wl-red);
  font-weight: 500;
}

.rule-head {
  border-top: 2px solid var(--wl-ink);
  padding-top: 8px;
  margin-bottom: 8px;
}

.section-title {
  font-family: var(--wl-serif);
  font-size: clamp(22px, 3vw, 30px);
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--wl-ink);
  margin-bottom: 20px;
}

.section-more {
  display: inline-block;
  margin-top: 14px;
  font-size: 14px;
  font-weight: 600;
  color: var(--wl-red);
  text-decoration: none;
}

.section-more:hover {
  color: var(--wl-red-deep);
}

section {
  margin-bottom: 56px;
}

/* ---------- the story's way in ---------- */
.story-link {
  display: grid;
  border: 1px solid var(--wl-ink);
  color: inherit;
  text-decoration: none;
  background: #f4efe6;
}

.map-lead {
  margin-bottom: 56px;
}

.map-lead .story-link {
  background: #0e0d0b; /* the night of the picture */
}

.story-link img {
  display: block;
  width: 100%;
  height: auto;
}

.story-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 18px 20px 22px;
  background: var(--wl-card);
}

.story-name {
  font-family: var(--wl-serif);
  font-size: clamp(27px, 3.6vw, 42px);
  font-weight: 700;
  line-height: 1.06;
  letter-spacing: -0.02em;
  color: var(--wl-ink);
  text-wrap: balance;
}

.story-blurb {
  font-size: 17px;
  line-height: 1.5;
  color: var(--wl-ink-body);
}

.story-link:focus-visible {
  outline: 3px solid var(--wl-red);
  outline-offset: 3px;
}

@media (min-width: 760px) {
  .story-link {
    grid-template-columns: 1.6fr 1fr;
  }

  .story-text {
    justify-content: center;
    padding: 28px;
  }
}

/* ---------- lead story ---------- */
.lead {
  padding-top: 8px;
}

.lead-claim {
  font-family: var(--wl-serif);
  font-size: clamp(30px, 5vw, 52px);
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: -0.02em;
  color: var(--wl-ink);
  max-width: 21ch;
  margin: 10px 0 18px;
}

.lead-figure {
  color: var(--wl-red);
  font-size: 1.9em;
  line-height: 1;
  vertical-align: -0.08em;
  padding: 0 0.04em;
}

.lead-figure sup {
  font-family: var(--wl-mono);
  font-size: 0.32em;
  font-weight: 500;
  vertical-align: top;
  position: relative;
  top: 0.35em;
  opacity: 0.75;
}

.lead-standfirst {
  font-size: clamp(16px, 2vw, 19px);
  line-height: 1.55;
  color: var(--wl-ink-body);
  max-width: 58ch;
  margin-bottom: 12px;
}

.lead-source,
.story-source {
  font-family: var(--wl-mono);
  font-size: 12px;
  color: var(--wl-ink-muted);
  margin-bottom: 22px;
}
.story-source {
  margin: 10px 0 0;
}

.lead-source a {
  color: inherit;
  text-decoration: underline;
}

.lead-source a:hover {
  color: var(--wl-ink);
}

.lead-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

/* ---------- featured chart ---------- */
.featured-figure {
  margin: 0;
}

.featured-caption {
  font-family: var(--wl-mono);
  font-size: 12px;
  line-height: 1.6;
  color: var(--wl-ink-muted);
  margin-top: 10px;
}

.featured-caption a {
  color: inherit;
  text-decoration: underline;
}

/* ---------- tools row ---------- */
.tools-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 1px;
  background: var(--wl-rule);
  border: 1px solid var(--wl-rule);
  padding: 0;
  margin: 0;
  list-style: none;
}

.tool-card {
  background: var(--wl-card);
}

.tool-link {
  display: flex;
  flex-direction: column;
  gap: 6px;
  height: 100%;
  padding: 18px 16px;
  text-decoration: none;
  transition: background 0.15s ease;
}

.tool-link:hover {
  background: var(--wl-bg-muted);
}

.tool-name {
  font-family: var(--wl-serif);
  font-size: 18px;
  font-weight: 700;
  color: var(--wl-ink);
}

.tool-link:hover .tool-name {
  color: var(--wl-red);
}

.tool-blurb {
  font-size: 13px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
}

/* ---------- pillar chart index ---------- */
.pillars-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 28px;
}

.pillar-label {
  font-family: var(--wl-mono);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--wl-ink-muted);
  font-weight: 500;
  border-bottom: 1px solid var(--wl-rule-strong);
  padding-bottom: 6px;
  margin-bottom: 10px;
}

.pillar-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
}

.pillar-link {
  display: block;
  padding: 8px 0;
  font-family: var(--wl-serif);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--wl-ink);
  text-decoration: none;
  border-bottom: 1px solid var(--wl-rule);
}

.pillar-link:hover {
  color: var(--wl-red);
}
</style>
