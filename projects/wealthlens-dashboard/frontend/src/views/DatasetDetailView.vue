<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import { useDataStore, type DatasetMetadata, type DatasetRow } from "@/stores/data"
import { usePageMeta } from "@/composables/usePageMeta"
import ExternalLink from "@/components/ExternalLink.vue"
import { SITE_URL } from "@/constants/site"
import { WAS_DATASET_NOTES } from "@/constants/wasCaveat"
import { datasetTitle, SUPPORTED_CHART_NAMES } from "@/utils/chartConstants"

const route = useRoute()
const store = useDataStore()

const datasetName = computed(() => route.params.name as string)

const metadata = ref<DatasetMetadata | null>(null)
const sources = computed(() => {
  const meta = metadata.value
  if (!meta) return []
  return meta.sources?.length ? meta.sources : [{ name: meta.source, url: meta.source_url }]
})
const rows = ref<DatasetRow[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const hasChart = computed(() => SUPPORTED_CHART_NAMES.has(datasetName.value))

const surveyNote = computed(() => WAS_DATASET_NOTES[datasetName.value])

const pageTitle = computed(() => datasetTitle(datasetName.value))

usePageMeta({
  title: computed(() => `${pageTitle.value} — Data Source`),
  description: computed(
    () => `Data source details and preview for the ${pageTitle.value} dataset on WealthLens UK.`,
  ),
  url: computed(() => `${SITE_URL}/datasets/${datasetName.value}`),
  image: computed(() => `${SITE_URL}/og/${datasetName.value}.png`),
  imageAlt: computed(() => `${pageTitle.value} dataset — WealthLens UK`),
})

onMounted(async () => {
  try {
    // Go through the store so the static deploy (VITE_STATIC_DATA) reads the
    // published JSON — a direct /api/... fetch has no backend on GitHub Pages.
    const [meta, dataRows] = await Promise.all([
      store.fetchMetadata(datasetName.value),
      store.fetchDataset(datasetName.value),
    ])
    metadata.value = meta
    rows.value = dataRows.data.slice(0, 10)
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Failed to load dataset"
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="max-w-6xl mx-auto px-6 py-10">
    <router-link
      to="/#datasets"
      class="inline-flex items-center text-sm text-blue-600 hover:text-blue-800 mb-6"
    >
      &larr; Back to datasets
    </router-link>

    <div v-if="loading" class="py-20 text-center">
      <p class="text-gray-500 text-lg">Loading dataset...</p>
    </div>

    <div v-else-if="error" class="py-10 text-center" role="alert">
      <p class="text-red-600 font-medium">{{ error }}</p>
      <p class="text-gray-500 text-sm mt-2">
        The data did not load. Check your connection, then reload the page.
      </p>
    </div>

    <template v-else-if="metadata">
      <header class="mb-8">
        <h1 class="text-2xl font-bold mb-2">{{ pageTitle }}</h1>
        <p class="text-gray-600">{{ metadata.description }}</p>
      </header>

      <section class="mb-8" aria-labelledby="source-heading">
        <h2 id="source-heading" class="text-lg font-semibold mb-3">Data Source</h2>
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div>
            <dt class="text-gray-500">{{ sources.length === 1 ? "Source" : "Sources" }}</dt>
            <dd>
              <ul class="space-y-1">
                <li v-for="source in sources" :key="source.url">
                  <ExternalLink :href="source.url">{{ source.name }}</ExternalLink>
                  <template v-if="source.publication">: {{ source.publication }}</template>
                  <span v-if="source.access_date && source.access_date !== metadata.access_date">
                    (accessed {{ source.access_date }})
                  </span>
                </li>
              </ul>
            </dd>
          </div>
          <div>
            <dt class="text-gray-500">Access Date</dt>
            <dd class="font-medium">{{ metadata.access_date }}</dd>
          </div>
          <div>
            <dt class="text-gray-500">Row Count</dt>
            <dd class="font-medium">{{ metadata.row_count.toLocaleString() }}</dd>
          </div>
        </dl>
      </section>

      <div v-if="hasChart" class="mb-8">
        <router-link :to="`/charts/${datasetName}`" class="wl-btn wl-btn--red">
          View Chart &rarr;
        </router-link>
      </div>

      <section aria-labelledby="preview-heading">
        <h2 id="preview-heading" class="text-lg font-semibold mb-3">
          Data Preview
          <span class="text-sm font-normal text-gray-500">
            (first {{ rows.length }} of {{ metadata.row_count.toLocaleString() }} rows)
          </span>
        </h2>
        <p
          v-if="surveyNote"
          id="survey-note"
          class="mb-3 max-w-2xl text-sm text-gray-600 dark:text-gray-300"
        >
          {{ surveyNote }}
        </p>
        <div class="overflow-x-auto border rounded-lg">
          <table
            class="min-w-full text-sm"
            :aria-describedby="surveyNote ? 'survey-note' : undefined"
          >
            <thead class="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th
                  v-for="col in metadata.columns"
                  :key="col"
                  scope="col"
                  class="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-300"
                >
                  {{ col }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
              <tr v-for="(row, i) in rows" :key="i">
                <td
                  v-for="col in metadata.columns"
                  :key="col"
                  class="px-4 py-2 text-gray-900 dark:text-gray-100 whitespace-nowrap"
                >
                  {{ row[col] ?? "—" }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
