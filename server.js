// server.js
const express = require("express");
const cors = require("cors");
const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

/*
  Simulate multiple farms. Each farm has its own "latest" reading.
  SSE endpoint supports: /stream?farm=<farmId>
  GET /farms -> list farms
  GET /latest?farm=<farmId> -> latest reading JSON
  POST /push?farm=<farmId> -> post custom reading to override latest
*/

const farms = [
  { id: "farm-a", name: "Kisan Sugarcane Farm A", location: "Maharashtra" },
  { id: "farm-b", name: "Kisan Sugarcane Farm B", location: "Uttar Pradesh" },
  { id: "farm-c", name: "Kisan Greenhouse C", location: "Tamil Nadu" },
];

function rand(min, max, fixed = 2) {
  return +((min + Math.random() * (max - min)).toFixed(fixed));
}

function makeReading(prev = {}) {
  const weather = {
    rain: prev.weather ? +(prev.weather.rain + Math.random() * 0.6).toFixed(2) : rand(0, 10),
    windSpeed: prev.weather ? Math.max(0, +(prev.weather.windSpeed + (Math.random() - 0.5) * 4).toFixed(1)) : rand(0, 20, 1),
    windAngle: prev.weather ? (prev.weather.windAngle + (Math.random() - 0.5) * 30 + 360) % 360 : rand(0, 360, 1),
    rawADC: 2980 + Math.floor(Math.random() * 40),
  };

  const environment = {
    temp: rand(24, 36),               // sugarcane likes warm temps
    humidity: rand(50, 90, 1),
    pressure: rand(940, 960, 2),
    gas: Math.round(70000 + Math.random() * 1500),
  };

  const soil = {
    moisture: prev.soil ? Math.min(100, Math.max(0, +(prev.soil.moisture + (Math.random() - 0.6) * 3).toFixed(1))) : rand(12, 45, 1),
    temp: rand(18, 33, 1),
    cond: Math.round(100 + Math.random() * 600),
  };

  const light = { lux: rand(200, 100000, 2) };

  return {
    weather,
    environment,
    soil,
    light,
    timestamp: new Date().toISOString(),
  };
}

// initialize latest per farm
const latest = {};
for (const f of farms) latest[f.id] = makeReading();

// regularly update each farm reading in the background (server-side simulation)
setInterval(() => {
  for (const f of farms) {
    latest[f.id] = makeReading(latest[f.id]);
  }
}, 5000);

app.get("/farms", (req, res) => res.json(farms));

app.get("/latest", (req, res) => {
  const farm = req.query.farm;
  if (!farm || !latest[farm]) return res.status(400).json({ error: "missing/unknown farm query param" });
  return res.json(latest[farm]);
});

app.post("/push", (req, res) => {
  const farm = req.query.farm;
  if (!farm || !latest[farm]) return res.status(400).json({ error: "missing/unknown farm query param" });
  // accept custom reading body - merge and add timestamp
  if (!req.body || typeof req.body !== "object") return res.status(400).json({ error: "missing body" });

  latest[farm] = { ...latest[farm], ...req.body, timestamp: new Date().toISOString() };
  return res.json({ ok: true });
});

// SSE stream per farm: /stream?farm=<id>
app.get("/stream", (req, res) => {
  const farmId = req.query.farm;
  if (!farmId || !latest[farmId]) {
    res.status(400).json({ error: "missing/unknown farm query param, use /farms to list ids" });
    return;
  }

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();

  // send immediate current reading
  res.write(`data: ${JSON.stringify(latest[farmId])}\n\n`);

  // send every 5s (server already updates latest in background)
  const interval = setInterval(() => {
    if (latest[farmId]) {
      res.write(`data: ${JSON.stringify(latest[farmId])}\n\n`);
    }
  }, 5000);

  req.on("close", () => {
    clearInterval(interval);
  });
});

app.listen(PORT, () => {
  console.log(`✅ SSE server running on http://localhost:${PORT}`);
  console.log("Available farms (GET /farms):", farms.map(f => f.id).join(", "));
});
