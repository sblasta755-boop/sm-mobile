import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import type { MapConfig } from "@/domain/delivery";
import { colors, radius, themedStyles } from "@/theme";

export interface MapMark {
  id: string;
  lat: number;
  lng: number;
  kind: "rider" | "stop";
  label?: string;
  faded?: boolean;
}

/** A read-only map in a web view (Leaflet, the same way the geofence map is drawn), so no native map package is
 * needed. The tile provider and its attribution come from the server, never from here. */
export function DeliveryMapView({ map, marks, line, height = 280 }: { map: MapConfig; marks: MapMark[]; line?: { lat: number; lng: number }[]; height?: number }) {
  const html = useMemo(() => buildHtml(map, marks, line ?? []), [map, marks, line]);
  return (
    <View style={[styles.frame, { height }]}>
      <WebView
        source={{ html }}
        style={styles.webview}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        mixedContentMode="always"
        nestedScrollEnabled
        onShouldStartLoadWithRequest={(r) => r.url.startsWith("about:") || r.url.startsWith("data:")}
      />
    </View>
  );
}

const safe = (v: string) => JSON.stringify(v).replace(/</g, "\\u003c");

function buildHtml(map: MapConfig, marks: MapMark[], line: { lat: number; lng: number }[]): string {
  return `<!doctype html>
<html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>html, body, #map { height: 100%; margin: 0; padding: 0; background: #eef3f5; }</style></head>
<body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
if (typeof L === 'undefined') {
  document.getElementById('map').innerHTML = '<p style="font:13px sans-serif;padding:16px;color:#555">The map could not load. Check your connection and open it again.</p>';
  throw new Error('leaflet missing');
}
var map = L.map('map', { zoomControl: true });
L.tileLayer(${safe(map.tileUrl)}, { maxZoom: 19, attribution: ${safe(map.attribution)} }).addTo(map);
var marks = ${safe(JSON.stringify(marks))};
var line = ${safe(JSON.stringify(line))};
marks = JSON.parse(marks); line = JSON.parse(line);
var pts = [];
if (line.length > 1) { L.polyline(line.map(function (p) { return [p.lat, p.lng]; }), { weight: 4, opacity: 0.7 }).addTo(map); line.forEach(function (p) { pts.push([p.lat, p.lng]); }); }
marks.forEach(function (m) {
  var at = [m.lat, m.lng]; pts.push(at);
  var item = m.kind === 'rider'
    ? L.circleMarker(at, { radius: 9, weight: 3, color: '#ffffff', fillColor: '#2563eb', fillOpacity: m.faded ? 0.4 : 1 })
    : L.marker(at);
  if (m.label) item.bindTooltip(m.label);
  item.addTo(map);
});
function fit() { map.invalidateSize(); if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.3), { maxZoom: 17 }); else map.setView([0, 0], 2); }
fit(); setTimeout(fit, 300); setTimeout(fit, 900);
window.addEventListener('resize', fit);
</script></body></html>`;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    frame: { width: "100%", borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.border, backgroundColor: "#eef3f5" },
    webview: { flex: 1, backgroundColor: "#eef3f5" },
  }),
);
