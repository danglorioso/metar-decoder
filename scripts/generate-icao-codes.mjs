// Writes the ICAO codes from public/airports.csv to a JSON file that the fetchMetar route
// imports, since files in public/ are not guaranteed to be in the serverless function bundle.
import { readFileSync, writeFileSync } from "node:fs";

const source = new URL("../public/airports.csv", import.meta.url);
const target = new URL("../src/app/api/fetchMetar/icaoCodes.json", import.meta.url);

const codes = new Set();
for (const line of readFileSync(source, "utf8").split("\n").slice(1)) {
  // Columns: "IATA","ICAO","Airport name",... (the ICAO is empty for some airports)
  const icao = line.match(/^"?[^",]*"?,"?([A-Za-z]{4})"?,/)?.[1];
  if (icao) codes.add(icao.toUpperCase());
}

// An empty list would make the route reject every airport, so fail the build instead.
if (codes.size === 0) {
  throw new Error("No ICAO codes found in public/airports.csv");
}

writeFileSync(target, JSON.stringify([...codes].sort()));
console.log(`Generated ${codes.size} ICAO codes`);
