
const express = require("express");
const axios = require("axios");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
app.use(cors());

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.FOOTBALL_DATA_API_KEY;

app.get("/health", (req, res) => {
  res.json({ ok: true, service: "scoutlay-backend", ts: new Date().toISOString() });
});

app.get("/matches", async (req, res) => {
  try {
    if (!API_KEY) {
      return res.status(400).json({ error: "A variável FOOTBALL_DATA_API_KEY não está definida." });
    }
    const { competitions } = req.query;
    const url = new URL("https://api.football-data.org/v4/matches");
    if (competitions) url.searchParams.set("competitions", competitions);

    const response = await axios.get(url.toString(), {
      headers: { "X-Auth-Token": API_KEY }
    });

    const matches = (response.data.matches || []).map(m => ({
      id: m.id,
      utcDate: m.utcDate,
      status: m.status,
      minute: m.minute ?? null,
      competition: m.competition?.name,
      homeTeam: m.homeTeam?.name,
      awayTeam: m.awayTeam?.name,
      score: m.score ?? null
    }));

    res.json({ count: matches.length, matches });
  } catch (err) {
    const status = err?.response?.status || 500;
    res.status(status).json({
      error: "Falha ao obter partidas",
      detail: err?.response?.data || err.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`✅ ScoutLay backend online em http://localhost:${PORT}`);
});
