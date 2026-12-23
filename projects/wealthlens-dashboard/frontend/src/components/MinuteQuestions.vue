<script setup lang="ts">
/**
 * MinuteQuestions: the front page's way in to the pages that ask for a guess first.
 * One drawing and one question each; the answers stay on the pages themselves.
 */
import QuestionCard from "@/components/QuestionCard.vue"
import { MINUTE_QUESTIONS } from "@/config/questions"

/** The heading counts the list, so adding a question cannot leave it wrong. */
const NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"]
const count = NUMBER_WORDS[MINUTE_QUESTIONS.length] ?? String(MINUTE_QUESTIONS.length)
</script>

<template>
  <section class="minute" aria-labelledby="minute-heading">
    <div class="rule-head"><span>Guess first</span></div>
    <h2 id="minute-heading" class="section-title">{{ count }} questions, a minute each</h2>
    <ul class="minute-grid" role="list">
      <li v-for="{ slug } in MINUTE_QUESTIONS" :key="slug">
        <QuestionCard :slug="slug" stacked />
      </li>
    </ul>
    <p class="minute-source">
      The answers are official figures from the ONS and HMRC. Your guesses are not stored or sent.
    </p>
  </section>
</template>

<style scoped>
.minute {
  margin-bottom: 56px;
}

.rule-head {
  border-top: 2px solid var(--wl-ink);
  padding-top: 8px;
  margin-bottom: 8px;
}

.rule-head span {
  font-family: var(--wl-mono);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--wl-red);
  font-weight: 500;
}

.section-title {
  font-family: var(--wl-serif);
  font-size: clamp(22px, 3vw, 30px);
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--wl-ink);
  margin-bottom: 20px;
}

.minute-grid {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.minute-source {
  margin: 10px 0 0;
  font-family: var(--wl-mono);
  font-size: 12px;
  color: var(--wl-ink-muted);
}

/* Five cards: three above two on a tablet, then all in one row. */
@media (min-width: 760px) {
  .minute-grid {
    grid-template-columns: repeat(6, 1fr);
    gap: 20px;
  }

  .minute-grid li {
    grid-column: span 2;
  }

  .minute-grid li:nth-child(n + 4) {
    grid-column: span 3;
  }
}

@media (min-width: 1080px) {
  .minute-grid {
    grid-template-columns: repeat(5, 1fr);
    gap: 14px;
  }

  .minute-grid li:nth-child(n) {
    grid-column: auto;
  }
}
</style>
