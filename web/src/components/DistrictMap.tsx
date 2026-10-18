"use client";

import { useEffect, useRef, useState } from "react";
import { GeolocateControl, Map as MapLibre, NavigationControl, setWorkerUrl, type GeoJSONSource, type MapMouseEvent } from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import { cellToBoundary, cellToLatLng, latLngToCell, polygonToCells } from "h3-js";
import { H3_RES, tagColor } from "@/lib/config";
import { fullStrength, liveStrength, nowSec, type GameState } from "@/lib/game";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const STYLE = "https://tiles.openfreemap.org/styles/dark";
const GRID_MIN_ZOOM = 8;
const GRID_MAX_CELLS = 4000;

type Props = {
  state?: GameState;
  mine: Set<number>;
  selected?: string;
  focus?: { cell: string; key: number };
  onSelect: (cell: string) => void;
};

const empty = { type: "FeatureCollection", features: [] } as FeatureCollection;

const polygon = (cell: string, properties: Record<string, unknown> = {}): Feature => ({
  type: "Feature",
  properties,
  geometry: { type: "Polygon", coordinates: [cellToBoundary(cell, true)] },
});

export function DistrictMap({ state, mine, selected, focus, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const [loaded, setLoaded] = useState(false);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    if (!container.current) return;
    const m = new MapLibre({
      container: container.current,
      style: STYLE,
      center: [3.38, 6.52],
      zoom: 2,
      attributionControl: { compact: true },
    });
    map.current = m;
    m.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    m.addControl(new GeolocateControl({ fitBoundsOptions: { maxZoom: 10 } }), "bottom-right");
    m.on("styleimagemissing", (e) => {
      if (!m.hasImage(e.id)) m.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
    });
    const resize = new ResizeObserver(() => m.resize());
    resize.observe(container.current);

    const drawGrid = () => {
      const source = m.getSource("grid") as GeoJSONSource | undefined;
      if (!source) return;
      if (m.getZoom() < GRID_MIN_ZOOM) return source.setData(empty);
      const b = m.getBounds();
      const ring = [
        [b.getWest(), b.getSouth()],
        [b.getEast(), b.getSouth()],
        [b.getEast(), b.getNorth()],
        [b.getWest(), b.getNorth()],
        [b.getWest(), b.getSouth()],
      ];
      const cells = polygonToCells(ring, H3_RES, true);
      source.setData({ type: "FeatureCollection", features: cells.slice(0, GRID_MAX_CELLS).map((c) => polygon(c)) });
    };

    m.on("load", () => {
      m.addSource("grid", { type: "geojson", data: empty });
      m.addSource("districts", { type: "geojson", data: empty });
      m.addSource("dots", { type: "geojson", data: empty });
      m.addSource("selected", { type: "geojson", data: empty });
      m.addLayer({ id: "grid", type: "line", source: "grid", paint: { "line-color": "#2B2440", "line-width": 1 } });
      m.addLayer({
        id: "district-fill",
        type: "fill",
        source: "districts",
        paint: { "fill-color": ["get", "color"], "fill-opacity": ["get", "opacity"] },
      });
      m.addLayer({
        id: "district-line",
        type: "line",
        source: "districts",
        paint: { "line-color": ["get", "color"], "line-width": 1.5, "line-opacity": ["get", "lineOpacity"] },
      });
      m.addLayer({
        id: "district-mine",
        type: "line",
        source: "districts",
        filter: ["==", ["get", "mine"], true],
        paint: { "line-color": "#F4F1FA", "line-width": 3 },
      });
      m.addLayer({
        id: "district-dots",
        type: "circle",
        source: "dots",
        maxzoom: 7,
        paint: {
          "circle-color": ["get", "color"],
          "circle-opacity": ["get", "opacity"],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 3, 7, 7],
          "circle-stroke-color": "#F4F1FA",
          "circle-stroke-width": ["case", ["==", ["get", "mine"], true], 1.5, 0],
        },
      });
      m.addLayer({
        id: "selected",
        type: "line",
        source: "selected",
        paint: { "line-color": "#836EF9", "line-width": 3, "line-dasharray": [2, 1] },
      });
      drawGrid();
      setLoaded(true);
    });
    m.on("moveend", drawGrid);
    m.on("click", (e: MapMouseEvent) => selectRef.current(latLngToCell(e.lngLat.lat, e.lngLat.lng, H3_RES)));

    return () => {
      resize.disconnect();
      setLoaded(false);
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const draw = () => {
      if (!loaded || !state) return;
      const now = nowSec();
      const districts: Feature[] = [];
      const dots: Feature[] = [];
      for (const d of state.districts) {
        const full = fullStrength(d, state.players) || 1;
        const fade = liveStrength(d, state.players, now) / full;
        const props = {
          color: tagColor(d.tagColor),
          opacity: fade > 0 ? 0.2 + 0.55 * fade : 0.06,
          lineOpacity: fade > 0 ? 0.9 : 0.25,
          mine: fade > 0 && mine.has(d.tokenId),
        };
        districts.push(polygon(d.cell, props));
        const [lat, lng] = cellToLatLng(d.cell);
        dots.push({ type: "Feature", properties: { ...props, opacity: fade > 0 ? 1 : 0.3 }, geometry: { type: "Point", coordinates: [lng, lat] } });
      }
      (m.getSource("districts") as GeoJSONSource).setData({ type: "FeatureCollection", features: districts });
      (m.getSource("dots") as GeoJSONSource).setData({ type: "FeatureCollection", features: dots });
    };
    draw();
  }, [state, mine, loaded]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const draw = () => {
      if (!loaded) return;
      const data = selected ? { type: "FeatureCollection", features: [polygon(selected)] } : empty;
      (m.getSource("selected") as GeoJSONSource).setData(data as FeatureCollection);
    };
    draw();
  }, [selected, loaded]);

  useEffect(() => {
    if (!focus || !map.current) return;
    const [lat, lng] = cellToLatLng(focus.cell);
    map.current.flyTo({ center: [lng, lat], zoom: Math.max(map.current.getZoom(), 9) });
  }, [focus]);

  return <div ref={container} style={{ position: "absolute", inset: 0 }} />;
}
