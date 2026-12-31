import type { Map as LiveMap, StyleSpecification } from "maplibre-gl";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Group, dayLabel, titleOf } from "../lib/media";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import type { Library } from "./Album";
import { Modal } from "./Modal";
import { Spinner } from "./Loading";
import { Photo } from "./Photo";

type Placed = Group & { lat: number; lng: number };
interface Cluster {
  key: string;
  lat: number;
  lng: number;
  groups: Placed[];
}

/** Pins closer than this many pixels share one marker. */
const TOO_CLOSE = 60;

const color = {
  land: "#f8f3e7", green: "#d9eccb", water: "#acd8f0", road: "#ffffff", edge: "#e6dac3", ink: "#6b553b", trail: "#c22f80",
};
const zoomed = (...stops: number[]) => ["interpolate", ["exponential", 1.5], ["zoom"], ...stops];

/** Our own colors over OpenFreeMap's free map tiles. */
const style = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: { world: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
  layers: [
    { id: "land", type: "background", paint: { "background-color": color.land } },
    { id: "woods", type: "fill", source: "world", "source-layer": "landcover", filter: ["in", ["get", "class"], ["literal", ["wood", "grass"]]], paint: { "fill-color": color.green, "fill-opacity": 0.6 } },
    { id: "parks", type: "fill", source: "world", "source-layer": "park", paint: { "fill-color": color.green } },
    { id: "water", type: "fill", source: "world", "source-layer": "water", paint: { "fill-color": color.water } },
    { id: "rivers", type: "line", source: "world", "source-layer": "waterway", paint: { "line-color": color.water, "line-width": zoomed(8, 0.5, 16, 5) } },
    { id: "road-edges", type: "line", source: "world", "source-layer": "transportation", minzoom: 11, filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary"]]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color.edge, "line-width": zoomed(11, 1.6, 17, 15) } },
    { id: "small-roads", type: "line", source: "world", "source-layer": "transportation", minzoom: 13, filter: ["in", ["get", "class"], ["literal", ["minor", "service", "path"]]], layout: { "line-cap": "round" }, paint: { "line-color": color.road, "line-width": zoomed(13, 0.6, 17, 6) } },
    { id: "roads", type: "line", source: "world", "source-layer": "transportation", minzoom: 6, filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary"]]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["step", ["zoom"], color.edge, 11, color.road], "line-width": zoomed(6, 0.6, 11, 1, 17, 12) } },
    { id: "borders", type: "line", source: "world", "source-layer": "boundary", filter: ["<=", ["get", "admin_level"], 4], paint: { "line-color": "#c9b896", "line-width": 1, "line-dasharray": [3, 2] } },
    { id: "road-names", type: "symbol", source: "world", "source-layer": "transportation_name", minzoom: 14, layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11 }, paint: { "text-color": color.ink, "text-halo-color": color.land, "text-halo-width": 1.5 } },
    { id: "places", type: "symbol", source: "world", "source-layer": "place", filter: ["in", ["get", "class"], ["literal", ["state", "city", "town", "village", "suburb", "neighbourhood"]]], layout: { "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]], "text-font": ["Noto Sans Regular"], "text-size": ["match", ["get", "class"], "city", 15, "state", 13, "town", 13, 11], "text-max-width": 8 }, paint: { "text-color": color.ink, "text-halo-color": color.land, "text-halo-width": 1.5 } },
  ],
} as unknown as StyleSpecification;

export function MapView({ groups, library, onOpen }: { groups: Group[]; library: Library; onOpen: (key: string) => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<LiveMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [choosing, setChoosing] = useState<Cluster | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  const [trouble, setTrouble] = useState(false);

  const placed = useMemo(
    () => groups.filter((group): group is Placed => group.lat !== null && group.lng !== null),
    [groups],
  );
  const urls = usePhotoUrls(clusters.map((cluster) => cluster.groups[0]!.photos[0]?.id ?? null), "thumb");

  // The map library is big, so it only loads when someone opens the map.
  useEffect(() => {
    let live: LiveMap | undefined;
    let active = true;
    import("../lib/maplibre").then((maplibre) => {
      if (!active) return;
      const start = placed.length > 0
        ? { bounds: boundsOf(placed), fitBoundsOptions: { padding: { top: 95, bottom: 60, left: 60, right: 60 }, maxZoom: 13 } }
        : { center: [-98, 39] as [number, number], zoom: 3 };
      live = new maplibre.Map({ container: holder.current!, style, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, ...start });
      live.touchZoomRotate.disableRotation();
      live.once("load", () => {
        // Start with the credits folded away, so they don't cover the map on a phone
        holder.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        if (active) setMap(live!);
      });
      live.on("error", (event) => console.error(event.error));
    }).catch((error) => {
      console.error(error);
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      live?.remove();
    };
    // Only the starting view depends on the photos, so later changes don't rebuild the map.
  }, []);

  useEffect(() => {
    if (!map) return;
    const update = () => setClusters(cluster(placed, map));
    update();
    map.on("zoomend", update);
    return () => void map.off("zoomend", update);
  }, [map, placed]);

  // A dotted trail through everything, in order
  useEffect(() => {
    if (!map) return;
    const trail = { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: placed.map(({ lng, lat }) => [lng, lat]) } };
    const source = map.getSource("trail");
    if (source) {
      (source as unknown as { setData(data: object): void }).setData(trail);
    } else {
      map.addSource("trail", { type: "geojson", data: trail });
      map.addLayer({ id: "trail", type: "line", source: "trail", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color.trail, "line-width": 2.5, "line-dasharray": [0.1, 2.6], "line-opacity": 0.65 } }, "places");
    }
  }, [map, placed]);

  function openCluster(cluster: Cluster) {
    if (cluster.groups.length === 1) return onOpen(cluster.groups[0]!.key);
    const [[west, south], [east, north]] = boundsOf(cluster.groups);
    const together = Math.max(east - west, north - south) < 0.0005;
    if (together || map!.getZoom() >= 16) return setChoosing(cluster);
    map!.fitBounds([[west, south], [east, north]], { padding: 90, maxZoom: 17 });
  }

  async function putHere() {
    const { lat, lng } = map!.getCenter();
    setTrouble(false);
    try {
      await library.events.change(placing!, { lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
      setPlacing(null);
    } catch (error) {
      console.error(error);
      setTrouble(true);
    }
  }

  function startPlacing(id: string) {
    setTrouble(false);
    setPlacing(id);
    const group = placed.find((one) => one.key === id);
    if (group) map!.jumpTo({ center: [group.lng, group.lat], zoom: Math.max(14, map!.getZoom()) });
  }

  const events = groups.filter((group) => group.event);
  const missing = events.filter((group) => group.lat === null);
  const moving = events.find((group) => group.key === placing);

  return (
    <>
      <div className="map paper">
        <div ref={holder} className="map-canvas" />
        {failed && <p className="empty">Couldn't load the map. Check your connection and refresh.</p>}
        {moving && <svg className="map-target" viewBox="0 0 32 40" aria-hidden="true"><path d="M16 39C9 28 3 22 3 15A13 13 0 0 1 29 15C29 22 23 28 16 39Z" /><circle cx="16" cy="15" r="5" /></svg>}
      </div>

      {map && !placing && clusters.map((one) => (
        <Pin key={one.key} map={map} at={one}>
          <button className="pin" onClick={() => openCluster(one)} aria-label={one.groups.map(titleOf).join(", ")}>
            <span className="print-frame">
              {urls[one.groups[0]!.photos[0]?.id ?? ""] ? <Photo src={urls[one.groups[0]!.photos[0]!.id]!} alt="" /> : <Spinner />}
            </span>
            {one.groups.length > 1 && <span className="count-badge">{one.groups.length}</span>}
          </button>
        </Pin>
      ))}

      {moving ? (
        <div className="map-bar">
          <span>Move the map until the pin is at <strong>{titleOf(moving)}</strong></span>
          {trouble && <span className="error" role="alert">Couldn't save that. Try again.</span>}
          <button className="button quiet" onClick={() => setPlacing(null)}>Cancel</button>
          <button className="button" onClick={putHere}>Put it here</button>
        </div>
      ) : map && events.length > 0 && (
        <label className="map-bar">
          <span>{missing.length > 0 ? `${missing.length} not on the map yet` : "Move a pin"}</span>
          <select value="" onChange={(event) => startPlacing(event.target.value)}>
            <option value="" disabled>Choose an event</option>
            {[...missing, ...events.filter((group) => group.lat !== null)].map((group) => (
              <option key={group.key} value={group.key}>{titleOf(group)}{group.lat === null ? "" : " (move)"}</option>
            ))}
          </select>
        </label>
      )}

      {choosing && (
        <Modal title="Right here" onClose={() => setChoosing(null)}>
          <ul className="visit-list">
            {choosing.groups.map((group) => (
              <li key={group.key}>
                <button onClick={() => { setChoosing(null); onOpen(group.key); }}>
                  <strong>{titleOf(group)}</strong> <small>{dayLabel(group.day)}</small>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}

/** Puts React content on the map at a spot. */
function Pin({ map, at, children }: { map: LiveMap; at: Cluster; children: ReactNode }) {
  const [element] = useState(() => document.createElement("div"));
  useEffect(() => {
    let marker: { remove(): unknown } | undefined;
    let active = true;
    void import("../lib/maplibre").then(({ Marker }) => {
      if (active) marker = new Marker({ element, anchor: "bottom" }).setLngLat([at.lng, at.lat]).addTo(map);
    });
    return () => {
      active = false;
      marker?.remove();
    };
  }, [map, element, at.lng, at.lat]);
  return createPortal(children, element);
}

function boundsOf(spots: { lat: number; lng: number }[]): [[number, number], [number, number]] {
  const lats = spots.map((spot) => spot.lat);
  const lngs = spots.map((spot) => spot.lng);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

/** Gathers pins that would overlap at this zoom. The first one keeps the spot. */
function cluster(groups: Placed[], map: LiveMap): Cluster[] {
  const clusters: (Cluster & { x: number; y: number })[] = [];
  for (const group of groups) {
    const { x, y } = map.project([group.lng, group.lat]);
    const near = clusters.find((one) => Math.hypot(one.x - x, one.y - y) < TOO_CLOSE);
    if (near) near.groups.push(group);
    else clusters.push({ key: group.key, lat: group.lat, lng: group.lng, groups: [group], x, y });
  }
  return clusters;
}
