<script setup lang="ts">
/**
 * ChartQuestion: leads from a chart page to a one-minute question the chart does not answer.
 */
import QuestionCard from "@/components/QuestionCard.vue"
import { CHART_QUESTIONS } from "@/config/questions"

defineProps<{
  /** The chart's name, as in its address. */
  chart: string
}>()
</script>

<template>
  <section
    v-if="CHART_QUESTIONS[chart]"
    class="chart-question"
    aria-labelledby="chart-question-heading"
  >
    <h2 id="chart-question-heading">Guess first: one question, one minute</h2>
    <QuestionCard :slug="CHART_QUESTIONS[chart]" />
  </section>
</template>

<style scoped>
.chart-question {
  max-width: 760px;
  margin: 48px auto;
  padding: 0 32px;
}

.chart-question h2 {
  margin: 0 0 12px;
  font-family: var(--wl-serif);
  font-size: 24px;
  font-weight: 600;
  line-height: 1.15;
  color: var(--wl-ink);
}

@media (max-width: 768px) {
  .chart-question {
    padding: 0 16px;
  }
}
</style>
