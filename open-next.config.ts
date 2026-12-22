import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Prerendered pages are served from the build's own files (read-only: Outpost doesn't use revalidation).
// No cache interception: it doesn't work with Partial Prerendering (cacheComponents).
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
