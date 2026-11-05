"use client";

import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import { setWorkerUrl } from "maplibre-gl";
import { useEffect } from "react";
import { AttributionControl, useMap } from "react-leaflet";

import "maplibre-gl/dist/maplibre-gl.css";

// MapLibre v6 derives its worker URL from its own module URL at runtime,
// which the bundler can't follow. `new URL(…, import.meta.url)` makes the
// bundler emit the (self-contained) worker file and gives us its URL.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

/**
 * Light-gray vector basemap (OpenFreeMap "Positron") rendered by MapLibre
 * inside the surrounding react-leaflet MapContainer. Keyless and free —
 * replaces CARTO's raster basemap, which started requiring an API key.
 *
 * Render as the first child of a MapContainer created with
 * `attributionControl={false}`; this adds a compact attribution itself.
 */
export function Basemap() {
  const map = useMap();

  useEffect(() => {
    const layer = maplibreGL({
      style: "https://tiles.openfreemap.org/styles/positron",
      // Leaflet's AttributionControl below credits the data instead.
      attributionControl: false,
    }).addTo(map);
    return () => {
      layer.remove();
    };
  }, [map]);

  return (
    <AttributionControl
      position="bottomright"
      prefix='<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
    />
  );
}
