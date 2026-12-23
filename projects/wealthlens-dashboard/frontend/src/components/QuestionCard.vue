<script setup lang="ts">
/**
 * QuestionCard: a link to one of the one-minute questions, its drawing beside its words.
 * Used by the front page (stacked, from tablet width) and at the end of each question's answer.
 */
import { computed } from "vue"
import { MINUTE_QUESTIONS, questionPath } from "@/config/questions"
import capitalGainsGuess from "@/assets/questions/capital-gains-guess.svg"
import hundredChildren from "@/assets/questions/hundred-children.svg"
import middleHousehold from "@/assets/questions/middle-household.svg"
import inheritanceTaxGuess from "@/assets/questions/inheritance-tax-guess.svg"
import paySince2008 from "@/assets/questions/pay-since-2008.svg"
import yearYouTurned18 from "@/assets/questions/year-you-turned-18.svg"

const DRAWINGS: Record<string, string> = {
  "middle-household": middleHousehold,
  "hundred-children": hundredChildren,
  "year-you-turned-18": yearYouTurned18,
  "inheritance-tax-guess": inheritanceTaxGuess,
  "pay-since-2008": paySince2008,
  "capital-gains-guess": capitalGainsGuess,
}

const props = defineProps<{
  slug: string
  /** Put the drawing above the words where there is room for cards side by side. */
  stacked?: boolean
}>()

const question = computed(
  () => MINUTE_QUESTIONS.find((entry) => entry.slug === props.slug)?.question,
)
</script>

<template>
  <router-link
    v-if="question"
    :to="questionPath(slug)"
    class="question-card"
    :class="{ 'is-stacked': stacked }"
  >
    <!-- The question beside it says everything the drawing does. -->
    <img :src="DRAWINGS[slug]" width="400" height="300" alt="" />
    <span class="question-card__text">{{ question }}</span>
  </router-link>
</template>

<style scoped>
/* The drawing on the left, the question on the right. */
.question-card {
  display: grid;
  grid-template-columns: 132px 1fr;
  align-items: center;
  height: 100%;
  border: 1px solid var(--wl-ink);
  background: var(--wl-card);
  color: inherit;
  text-decoration: none;
}

/* The drawings are made for paper, so they keep it in the dark theme too. */
.question-card img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 10px;
  background: #f4efe6;
}

.question-card__text {
  padding: 14px 16px;
  font-family: var(--wl-serif);
  font-size: 19px;
  font-weight: 700;
  line-height: 1.22;
  letter-spacing: -0.01em;
  color: var(--wl-ink);
}

.question-card:hover .question-card__text {
  color: var(--wl-red);
}

.question-card:focus-visible {
  outline: 3px solid var(--wl-red);
  outline-offset: 3px;
}

@media (min-width: 760px) {
  .is-stacked {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr;
    align-items: start;
  }

  .is-stacked img {
    height: 170px;
    padding: 14px 16px;
  }

  .is-stacked .question-card__text {
    padding: 18px 20px 22px;
    font-size: 21px;
  }
}

@media (min-width: 1080px) {
  .is-stacked .question-card__text {
    padding: 14px 14px 18px;
    font-size: 19px;
  }
}
</style>
