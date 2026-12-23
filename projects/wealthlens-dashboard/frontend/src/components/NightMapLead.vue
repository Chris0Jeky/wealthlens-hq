<script setup lang="ts">
/**
 * NightMapLead: the first thing on the front page. The night map as it stood in 1997, and one
 * button. Pressing it, or the map, opens /tools/night-map with the years already running. The
 * link below it goes to the list of councils there.
 *
 * The picture is drawn by scripts/generate-og-images.ts from the figures of the map itself, so
 * the front page does not load them. It leaves the latest year for the visitor to find out.
 */
import { MAP_CREDIT } from "@/config/mapCredit"
</script>

<template>
  <section class="night-lead" aria-labelledby="lead-heading">
    <div class="night-lead__inner">
      <router-link
        to="/tools/night-map#play"
        class="night-lead__link"
        aria-labelledby="night-lead-press lead-heading"
      >
        <span class="night-lead__kicker">Wealth in the UK, from public figures</span>
        <h1 id="lead-heading" class="night-lead__title">
          Every light is a place where a typical home cost less than five years' pay
        </h1>
        <span class="night-lead__map">
          <span class="night-lead__now" aria-hidden="true">
            <span class="night-lead__year">1997</span>
            <span>England and Wales</span>
            <span class="night-lead__key is-dark">5 years or more</span>
            <span class="night-lead__key is-none">No figure</span>
          </span>
          <img
            src="@/assets/night-1997.png"
            width="800"
            height="913"
            alt="England and Wales by night in 1997: most councils are lit, some are dark, and some are hatched for want of a figure."
          />
        </span>
        <span id="night-lead-press" class="night-lead__press">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M3 1.5v13l11-6.5z" fill="currentColor" />
          </svg>
          Play 1997 to 2025
        </span>
      </router-link>
      <router-link to="/tools/night-map#find" class="night-lead__find">
        Or find your own council
      </router-link>
      <p class="night-lead__source">
        Source: ONS, House price to workplace-based earnings ratio, England and Wales.
        {{ MAP_CREDIT }}.
      </p>
    </div>
  </section>
</template>

<style scoped>
/* Always night, in both themes, in the colours of NightMapView. */
.night-lead {
  margin-bottom: 0;
  background: #0e0d0b;
  color: #f4efe6;
}

.night-lead__inner {
  max-width: 72rem;
  margin: 0 auto;
  padding: 14px 24px 20px;
}

.night-lead__kicker {
  justify-self: start;
  margin-bottom: -6px;
  font-family: var(--wl-mono);
  font-size: 12px;
  color: #ffcb52;
}

.night-lead__link {
  display: grid;
  justify-items: center;
  gap: 12px;
  color: inherit;
  text-decoration: none;
}

.night-lead__link:focus-visible {
  outline: 3px solid #f4efe6;
  outline-offset: 6px;
}

.night-lead__title {
  margin: 0;
  font-family: var(--wl-serif);
  font-size: clamp(27px, min(7.2vw, 8svh), 52px);
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: -0.02em;
  text-wrap: balance;
}

.night-lead__map {
  position: relative;
  display: block;
  width: 100%;
}

/* As tall as leaves the button on the first screen of a phone. */
.night-lead__map img {
  display: block;
  width: auto;
  max-width: 100%;
  height: clamp(220px, calc(100svh - 415px), 460px);
  margin: 0 auto;
  object-fit: contain;
}

/* In the Irish Sea, left of the land. */
.night-lead__now {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 13px;
  line-height: 1.35;
  color: #b9b1a4;
}

.night-lead__key::before {
  display: inline-block;
  width: 11px;
  height: 11px;
  margin-right: 6px;
  border: 1px solid #857c6e;
  vertical-align: -1px;
  content: "";
}

.night-lead__key.is-dark::before {
  background: #675f52;
}

.night-lead__key.is-none::before {
  background: repeating-linear-gradient(135deg, #857c6e 0 1.5px, transparent 1.5px 4px);
}

.night-lead__year {
  color: #f4efe6;
  font-family: var(--wl-serif);
  font-size: clamp(44px, min(13vw, 16svh), 72px);
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.03em;
}

.night-lead__press {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-height: 54px;
  padding: 0 28px;
  border-radius: 3px;
  background: #ffcb52;
  color: #111;
  font-size: 18px;
  font-weight: 600;
}

.night-lead__link:hover .night-lead__press {
  background: #ffdc8a;
}

.night-lead__find {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  color: #f4efe6;
  font-size: 16px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.night-lead__find:hover {
  color: #ffcb52;
}

.night-lead__find:focus-visible {
  outline: 3px solid #f4efe6;
}

.night-lead__source {
  margin: 4px 0 0;
  font-family: var(--wl-mono);
  font-size: 12px;
  line-height: 1.5;
  color: #b9b1a4;
}

/* The words on the left, low enough for both ways in to stand together; the map on the right. */
@media (min-width: 760px) {
  .night-lead__inner {
    padding: 32px 24px 24px;
  }

  .night-lead__link {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr auto auto;
    justify-items: start;
    gap: 20px 48px;
  }

  .night-lead__kicker {
    align-self: end;
  }

  .night-lead__map {
    grid-area: 1 / 2 / 4 / 3;
  }

  .night-lead__map img {
    height: clamp(220px, calc(100svh - 240px), 600px);
  }

  .night-lead__press {
    width: auto;
  }

  .night-lead__find {
    justify-content: flex-start;
    width: max-content;
    margin: 8px 0;
  }
}
</style>
