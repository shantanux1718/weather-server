const express = require("express");
const cors = require("cors");
const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

function makeReading(prev = {}) {
  const rand = (min, max, fixed = 2) =>
    +((min + Math.random() * (max - min)).toFixed(fixed));

  const weather = {
    rain: rand(0, 5),
    windSpeed: rand(0, 20, 1),
    windAngle: rand(0, 360, 1),
    rawADC: 2980 + Math.floor(Math.random() * 40),
  };

  const environment = {
    temp: rand(20, 35),
    humidity: rand(40, 90),
    pressure: rand(940, 960),
    gas: Math.round(70000 + Math.random() * 1500),
  };

  const soil = { moisture: rand(10, 40), temp: rand(18, 30), cond: Math.round(Math.random() * 60) };
  const light = { lux: rand(100, 1000) };

  return { weather, environment, soil, light, timestamp: new Date().toISOString() };
}

let latest = makeReading();

app.get("/latest", (req, res) => res.json(latest));

app.get("/stream", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();

  res.write(`data: ${JSON.stringify(latest)}\n\n`);

  const interval = setInterval(() => {
    latest = makeReading();
    res.write(`data: ${JSON.stringify(latest)}\n\n`);
  }, 5000);

  req.on("close", () => clearInterval(interval));
});

app.listen(PORT, () => {
  console.log(`SSE server running on http://localhost:${PORT}`);
});
