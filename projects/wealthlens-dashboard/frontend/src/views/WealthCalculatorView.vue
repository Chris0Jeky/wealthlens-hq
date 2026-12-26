<script setup lang="ts">
/**
 * WealthCalculatorView — page wrapper for the wealth calculator tool.
 *
 * Renders a breadcrumb trail and the WealthCalculator component. The address of a shared result
 * ends in a tenth of households, and the page then starts with that place (utils/wealthResult.ts).
 * Route: /tools/wealth-calculator and /tools/wealth-calculator/<1 to 10>
 */
import { computed } from "vue"
import { useRoute } from "vue-router"
import WealthCalculator from "@/components/WealthCalculator.vue"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import { CALCULATOR_PATH, tenthMeans, tenthMeta, tenthName } from "@/utils/wealthResult"

const PAGE_URL = SITE_URL + CALCULATOR_PATH

const route = useRoute()
/** The tenth in a shared link; 0 without one. */
const shared = computed(() => Number(route.params.tenth || 0))
const meta = computed(() => (shared.value ? tenthMeta(shared.value) : undefined))

usePageMeta({
  title: computed(() => meta.value?.title ?? "Where do you fit in British wealth?"),
  description: computed(
    () =>
      meta.value?.description ??
      "Enter your household wealth and see where you stand among households in Great Britain, using ONS data for April 2020 to March 2022. A source-cited calculator from WealthLens UK.",
  ),
  url: computed(() => (shared.value ? `${PAGE_URL}/${shared.value}` : PAGE_URL)),
  image: computed(() =>
    shared.value ? `${SITE_URL}/og/wealth-calculator/${shared.value}.png` : undefined,
  ),
  imageAlt: computed(() => meta.value?.imageAlt),
})
</script>

<template>
  <div class="calculator-page">
    <!-- Breadcrumb -->
    <nav class="crumb" aria-label="Breadcrumb">
      <ol class="crumb__list">
        <li class="crumb__item">
          <router-link to="/" class="crumb__link">Home</router-link>
          <span class="crumb__sep" aria-hidden="true">/</span>
        </li>
        <li class="crumb__item">
          <router-link to="/tools" class="crumb__link">Tools</router-link>
          <span class="crumb__sep" aria-hidden="true">/</span>
        </li>
        <li class="crumb__item">
          <span class="crumb__current" aria-current="page"> Wealth Calculator </span>
        </li>
      </ol>
    </nav>

    <aside v-if="shared" class="shared" aria-label="A shared result">
      <p class="shared__place">
        This link is for a household in <b>{{ tenthName(shared) }}</b> by wealth.
      </p>
      <p>{{ tenthMeans(shared) }}. Find your own place below.</p>
    </aside>

    <WealthCalculator />
  </div>
</template>

<style scoped>
.calculator-page {
  max-width: 1320px;
  margin: 0 auto;
}

.crumb {
  padding: 18px 32px 0;
  font-family: var(--wl-mono);
  font-size: 11px;
  color: var(--wl-ink-muted);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.crumb__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}
.crumb__item {
  display: inline-flex;
  align-items: center;
}
.crumb__link {
  color: var(--wl-ink-muted);
  text-decoration: none;
}
.crumb__link:hover {
  color: var(--wl-red);
}
.crumb__link:focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.crumb__sep {
  margin: 0 8px;
  color: var(--wl-rule-strong);
}
.crumb__current {
  color: var(--wl-ink);
}

.shared {
  max-width: 820px;
  margin: 24px auto 0;
  padding: 16px 20px;
  border-left: 4px solid var(--wl-red);
  background: var(--wl-card);
  color: var(--wl-ink-body);
  font-size: 16px;
  line-height: 1.5;
}
.shared__place {
  margin-bottom: 4px;
  font-family: var(--wl-serif);
  font-size: 22px;
  line-height: 1.3;
  color: var(--wl-ink);
}

@media (max-width: 768px) {
  .shared {
    margin: 16px 16px 0;
  }
  .crumb {
    padding-left: 16px;
    padding-right: 16px;
  }
}
</style>
