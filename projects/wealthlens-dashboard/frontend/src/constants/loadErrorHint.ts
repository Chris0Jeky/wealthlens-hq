/**
 * What to try when a chart's data does not load. The published site reads static files,
 * so only a copy that talks to the API should mention the API.
 */
export const LOAD_ERROR_HINT =
  import.meta.env.VITE_STATIC_DATA === "true"
    ? "Check your connection, then reload the page."
    : "Make sure the backend API is running on port 8000."
