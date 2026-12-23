<script setup lang="ts">
/** The "Chart facts" card of a chart article: source, series, coverage, licence. */
import type { ChartConfig } from "@/config/chartArticles"

defineProps<{ facts: ChartConfig["meta"] }>()
</script>

<template>
  <aside class="meta-card" aria-label="Chart metadata">
    <h2 class="meta-card__heading">Chart facts</h2>
    <dl class="meta-card__list">
      <template v-for="(m, i) in facts" :key="i">
        <dt>{{ m.label }}</dt>
        <dd>
          <a v-if="m.href" :href="m.href" target="_blank" rel="noopener" class="meta-card__link">
            {{ m.value }}
          </a>
          <span v-else :class="{ 'wl-num': m.label === 'Data points' || m.label === 'Chart ID' }">
            {{ m.value }}
          </span>
        </dd>
      </template>
    </dl>
  </aside>
</template>

<style scoped>
.meta-card {
  background: var(--wl-card);
  border: 1px solid var(--wl-ink);
  padding: 24px;
  font-family: var(--wl-mono);
  font-size: 12px;
}
.meta-card__heading {
  margin: 0 0 16px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.16em;
  color: var(--wl-ink-muted);
  text-transform: uppercase;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--wl-rule);
}
.meta-card__list {
  margin: 0;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px 18px;
}
.meta-card__list dt {
  color: var(--wl-ink-muted);
}
.meta-card__list dd {
  margin: 0;
  color: var(--wl-ink);
  font-weight: 500;
}
.meta-card__link {
  color: var(--wl-red);
  text-decoration: none;
  border-bottom: 1px solid var(--wl-red);
}
.meta-card__link:focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
</style>
