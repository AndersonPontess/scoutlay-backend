import express from "express";
import fetch from "node-fetch";
import cors from "cors";

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.FOOTBALL_DATA_API_KEY; // chave configurada no Render

app.use(cors());

// 🔹 Endpoint de saúde
app.get("/health", (req, res) => {
  res.json({ status: "ok", message: "ScoutLay Backend rodando!" });
});

// 🔹 Endpoint de partidas
app.get("/matches", async (req, res) => {
  try {
    const today = new Date();
    const fromDate = new Date(today);
    fromDate.setDate(today.getDate() - 2); // últimos 2 dias
    const toDate = new Date(today);
    toDate.setDate(today.getDate() + 2); // próximos 2 dias

    const url = `https://api.football-data.org/v4/matches?dateFrom=${fromDate
      .toISOString()
      .slice(0, 10)}&dateTo=${toDate.toISOString().slice(0, 10)}`;

    const response = await fetch(url, {
      headers: { "X-Auth-Token": API_KEY },
    });

    if (!response.ok) {
      throw new Error(`Erro na API Football-Data: ${response.statusText}`);
    }

    const data = await response.json();

    // 🔹 Ajusta estrutura para facilitar no frontend
    const matches = data.matches.map((match) => ({
      id: match.id,
      homeTeam: match.homeTeam?.name,
      awayTeam: match.awayTeam?.name,
      status: match.status, // LIVE, TIMED, FINISHED etc.
      competition: match.competition?.name,
      utcDate: match.utcDate,
      score: match.score,
    }));

    res.json({
      count: matches.length,
      matches,
    });
  } catch (error) {
    console.error("Erro ao buscar partidas:", error.message);
    res.status(500).json({ error: "Erro ao buscar partidas" });
  }
});

app.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
});


