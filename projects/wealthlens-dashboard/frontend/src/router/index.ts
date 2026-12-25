import { createRouter, createWebHistory } from "vue-router"
import { VALID_CHART_NAMES, withdrawnChart } from "@/constants/charts"

/** A published chart, or a taken-down one whose old links still get a notice. */
function hasChartPage(slug: string): boolean {
  return VALID_CHART_NAMES.has(slug) || withdrawnChart(slug) !== undefined
}

// The /simulator scenario page is always registered. In dev it reads the live
// /api/simulator endpoint; on the static deploy it reads the JSON published by
// scripts/generate_static_api.py (useSimulatorDashboard switches on VITE_STATIC_DATA).
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    // Stop short of the target by the height of the sticky header, so it does not cover it.
    if (to.hash) return { el: to.hash, top: 120 }
    return { top: 0 }
  },
  routes: [
    {
      path: "/",
      name: "home",
      component: () => import("@/views/HomeView.vue"),
    },
    {
      path: "/datasets/:name",
      name: "dataset-detail",
      component: () => import("@/views/DatasetDetailView.vue"),
    },
    {
      path: "/charts/:name",
      name: "chart",
      component: () => import("@/views/ChartView.vue"),
    },
    {
      path: "/methodology",
      name: "methodology",
      component: () => import("@/views/MethodologyView.vue"),
    },
    {
      path: "/data-sources",
      name: "data-sources",
      component: () => import("@/views/DataSourcesView.vue"),
    },
    {
      path: "/about",
      name: "about",
      component: () => import("@/views/AboutView.vue"),
    },
    {
      path: "/contribute",
      name: "contribute",
      component: () => import("@/views/ContributeView.vue"),
    },
    {
      path: "/tools",
      name: "tools",
      component: () => import("@/views/ToolsView.vue"),
    },
    {
      // A shared result ends in a tenth of households, such as /tools/wealth-calculator/7.
      path: "/tools/wealth-calculator/:tenth([1-9]|10)?",
      name: "wealth-calculator",
      component: () => import("@/views/WealthCalculatorView.vue"),
    },
    {
      path: "/tools/middle-household",
      name: "middle-household",
      component: () => import("@/views/MiddleHouseholdView.vue"),
    },
    {
      path: "/tools/hundred-children",
      name: "hundred-children",
      component: () => import("@/views/HundredChildrenView.vue"),
    },
    {
      path: "/tools/year-you-turned-18",
      name: "year-you-turned-18",
      component: () => import("@/views/YearYouTurned18View.vue"),
    },
    {
      path: "/tools/inheritance-tax-guess",
      name: "inheritance-tax-guess",
      component: () => import("@/views/InheritanceTaxGuessView.vue"),
    },
    {
      path: "/tools/pay-since-2008",
      name: "pay-since-2008",
      component: () => import("@/views/PayDrawingView.vue"),
    },
    {
      path: "/tools/capital-gains-guess",
      name: "capital-gains-guess",
      component: () => import("@/views/CapitalGainsGuessView.vue"),
    },
    {
      // With a council, such as /tools/night-map/leeds, the map opens on it.
      path: "/tools/night-map/:council?",
      name: "night-map",
      component: () => import("@/views/NightMapView.vue"),
    },
    {
      path: "/tools/wealth-scale",
      name: "wealth-scale",
      component: () => import("@/views/WealthScaleView.vue"),
    },
    {
      // One full-screen scene the reader scrolls through (src/story/).
      path: "/story",
      name: "story",
      component: () => import("@/views/HundredHouseholdsView.vue"),
    },
    {
      path: "/faq",
      name: "faq",
      component: () => import("@/views/FaqView.vue"),
    },
    {
      path: "/tools/wealth-tax-simulator",
      name: "wealth-tax-simulator",
      component: () => import("@/views/WealthTaxSimulatorView.vue"),
    },
    {
      path: "/tools/tax-calculator",
      name: "tax-calculator",
      component: () => import("@/views/TaxCalculatorView.vue"),
    },
    {
      path: "/simulator",
      name: "simulator",
      component: () => import("@/views/SimulatorView.vue"),
    },
    {
      // Chrome-free chart shell for third-party iframes (RFC-001f).
      // meta.embed suppresses the site header/footer in App.vue; the route is
      // prerendered (noindex) but excluded from the sitemap.
      path: "/embed/:name",
      name: "embed",
      component: () => import("@/views/EmbedChartView.vue"),
      meta: { embed: true },
    },
    {
      path: "/:pathMatch(.*)*",
      name: "not-found",
      component: () => import("@/views/NotFoundView.vue"),
    },
  ],
})

// A per-record beforeEnter does not run when only :name changes. Validate on
// every navigation so a reused route cannot bypass a withdrawal or a 404.
router.beforeEach((to) => {
  const name = to.params.name as string
  if (to.name === "dataset-detail" && withdrawnChart(name)) {
    return { name: "chart", params: { name }, replace: true }
  }
  if ((to.name === "chart" || to.name === "embed") && !hasChartPage(name)) {
    const prefix = to.name === "chart" ? "charts" : "embed"
    return { name: "not-found", params: { pathMatch: [prefix, name] } }
  }
})

export default router
