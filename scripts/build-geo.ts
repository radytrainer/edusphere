/**
 * Regenerates data/gazetteer.json and public/geo/cambodia-provinces.json from public sources.
 *   npx tsx scripts/build-geo.ts
 * See data/README.md for provenance and licences.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { parse } from "yaml";
import type { FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";

const PUMI = "https://raw.githubusercontent.com/dwilkie/pumi/master/data";
const ADM1 = "https://www.geoboundaries.org/api/current/gbOpen/KHM/ADM1/";

type PumiUnit = { name: { km: string; latin: string }; administrative_unit: { en: string } };
type Row = [code: string, km: string, en: string, type: string];

async function text(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.text();
}

async function level(name: string, digits: number): Promise<Row[]> {
  const doc = parse(await text(`${PUMI}/${name}.yml`)) as Record<string, Record<string, PumiUnit>>;
  return Object.entries(doc[name]).map(([code, u]) => {
    if (code.length !== digits) throw new Error(`Bad ${name} code ${code}`);
    return [code, u.name.km, u.name.latin, u.administrative_unit.en];
  });
}

const signedArea = (ring: Position[]) =>
  ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length];
    return sum + (x * ny - nx * y);
  }, 0);

/** d3-geo expects clockwise outer rings, the opposite of RFC 7946. */
function cleanRing(ring: Position[], outer: boolean): Position[] {
  const out: Position[] = [];
  for (const [x, y] of ring) {
    const p = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
    const last = out.at(-1);
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  const clockwise = signedArea(out) < 0;
  return clockwise === outer ? out : out.reverse();
}

async function main() {
  const provinces = await level("provinces", 2);
  const districts = await level("districts", 4);
  const communes = await level("communes", 6);
  const villages = await level("villages", 8);
  const has = (rows: Row[]) => new Set(rows.map((r) => r[0]));
  for (const [children, parents, n] of [[districts, provinces, 2], [communes, districts, 4], [villages, communes, 6]] as const) {
    const codes = has(parents);
    const orphan = children.find((c) => !codes.has(c[0].slice(0, n)));
    if (orphan) throw new Error(`Orphan location ${orphan[0]}`);
  }
  mkdirSync("data", { recursive: true });
  writeFileSync("data/gazetteer.json", JSON.stringify({ provinces, districts, communes, villages }));

  const meta = JSON.parse(await text(ADM1)) as { simplifiedGeometryGeoJSON: string };
  const geo = JSON.parse(await text(meta.simplifiedGeometryGeoJSON)) as FeatureCollection<Polygon | MultiPolygon, { shapeName: string; shapeISO: string }>;
  const features = geo.features.map((f) => {
    const code = f.properties.shapeISO.replace("KH-", "").padStart(2, "0");
    const province = provinces.find((p) => p[0] === code);
    if (!province) throw new Error(`No province for ${f.properties.shapeISO}`);
    console.log(code, f.properties.shapeName, "->", province[2]);
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const coordinates = polys
      .map((poly) => poly.map((r, i) => cleanRing(r, i === 0)).filter((r) => r.length > 3))
      .filter((p) => p.length);
    return { type: "Feature", properties: { code }, geometry: { type: "MultiPolygon", coordinates } };
  });
  if (features.length !== 25) throw new Error(`Expected 25 provinces, got ${features.length}`);
  mkdirSync("public/geo", { recursive: true });
  writeFileSync("public/geo/cambodia-provinces.json", JSON.stringify({ type: "FeatureCollection", features }));
  console.log({ provinces: provinces.length, districts: districts.length, communes: communes.length, villages: villages.length });
}
main().catch((e) => { console.error(e); process.exit(1); });
