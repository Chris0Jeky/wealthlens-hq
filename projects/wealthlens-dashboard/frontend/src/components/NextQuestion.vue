<script setup lang="ts">
/**
 * NextQuestion: leads from one one-minute question to the next, at the end of its answer.
 */
import QuestionCard from "@/components/QuestionCard.vue"
import { nextQuestion } from "@/config/questions"

defineProps<{
  /** The question the visitor has just answered. */
  after: string
}>()
</script>

<template>
  <section class="next-question" aria-labelledby="next-question-heading">
    <h2 id="next-question-heading">Next question</h2>
    <QuestionCard :slug="nextQuestion(after)" />
  </section>
</template>

<style scoped>
.next-question {
  margin: 28px 0;
}

.next-question h2 {
  margin: 0 0 10px;
  font-family: var(--wl-serif);
  font-size: 22px;
  font-weight: 600;
  color: var(--wl-ink);
}
</style>
