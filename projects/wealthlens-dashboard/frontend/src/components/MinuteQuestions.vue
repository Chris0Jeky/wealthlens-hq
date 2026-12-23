<script setup lang="ts">
/**
 * MinuteQuestions: the front page's way in to the pages that ask for a guess first.
 * One drawing and one question each; the answers stay on the pages themselves.
 */
import { MINUTE_QUESTIONS, questionPath } from "@/config/questions"
import hundredChildren from "@/assets/questions/hundred-children.svg"
import middleHousehold from "@/assets/questions/middle-household.svg"
import inheritanceTaxGuess from "@/assets/questions/inheritance-tax-guess.svg"
import yearYouTurned18 from "@/assets/questions/year-you-turned-18.svg"

const DRAWINGS: Record<string, string> = {
  "middle-household": middleHousehold,
  "hundred-children": hundredChildren,
  "year-you-turned-18": yearYouTurned18,
  "inheritance-tax-guess": inheritanceTaxGuess,
}

/** The heading counts the list, so adding a question cannot leave it wrong. */
const NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"]
const count = NUMBER_WORDS[MINUTE_QUESTIONS.length] ?? String(MINUTE_QUESTIONS.length)
</script>

<template>
  <section class="minute" aria-labelledby="minute-heading">
    <div class="rule-head"><span>Guess first</span></div>
    <h2 id="minute-heading" class="section-title">{{ count }} questions, a minute each</h2>
    <ul class="minute-grid" role="list">
      <li v-for="{ slug, question } in MINUTE_QUESTIONS" :key="slug">
        <router-link :to="questionPath(slug)" class="minute-link">
          <!-- The question beside it says everything the drawing does. -->
          <img :src="DRAWINGS[slug]" width="400" height="300" alt="" />
          <span class="minute-question">{{ question }}</span>
        </router-link>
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

/* On a phone: the drawing on the left, the question on the right, four to a screen. */
.minute-link {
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
.minute-link img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 10px;
  background: #f4efe6;
}

.minute-question {
  padding: 14px 16px;
  font-family: var(--wl-serif);
  font-size: 19px;
  font-weight: 700;
  line-height: 1.22;
  letter-spacing: -0.01em;
  color: var(--wl-ink);
}

.minute-link:hover .minute-question {
  color: var(--wl-red);
}

.minute-link:focus-visible {
  outline: 3px solid var(--wl-red);
  outline-offset: 3px;
}

.minute-source {
  margin: 10px 0 0;
  font-family: var(--wl-mono);
  font-size: 12px;
  color: var(--wl-ink-muted);
}

@media (min-width: 760px) {
  .minute-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 20px;
  }

  .minute-link {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr;
    align-items: start;
  }

  .minute-link img {
    height: auto;
    padding: 18px 24px;
  }

  .minute-question {
    padding: 18px 20px 22px;
    font-size: 23px;
  }
}

/* Room for all four in a row. */
@media (min-width: 1080px) {
  .minute-grid {
    grid-template-columns: repeat(4, 1fr);
  }

  .minute-link img {
    padding: 14px 16px;
  }

  .minute-question {
    padding: 16px 16px 20px;
    font-size: 20px;
  }
}
</style>
