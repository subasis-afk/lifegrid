/* MapLibre GL JS loader (self-hosted, vendored copy). The app falls back to its bundled outline map if it cannot load. */
(async () => {
  try {
    const maplibregl = await import(new URL('../vendor/maplibre-gl/maplibre-gl.mjs', import.meta.url).href);
    window.LifegridMapLibre = maplibregl;
  } catch (error) {
    window.LifegridMapLibreError = error instanceof Error ? error.message : 'Map library could not be loaded.';
  } finally {
    window.dispatchEvent(new Event('lifegrid-maplibre-ready'));
  }
})();
