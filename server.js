import express from "express";
import fetch from "node-fetch";
import cors from "cors";

const app = express();
app.use(cors());

const API_KEY = process.env.FOOTBALL_DATA_API_KEY;
const BASE_URL = "https://api.football-data.org/v4";

// 🔹 Mock de estatísticas históricas
function getMockStats(teamId) {
  return {
    last5: { goalsFor: 7, goalsAgainst: 5 },
    last10: { goalsFor: 13, goalsAgainst: 12 },
    season: { goalsFor: 35, goalsAgainst: 28 }
  };
}

// 🔹 Avaliação de estratégias cruzando live + histórico
function evaluateStrategies(match, homeStats, awayStats, liveStats) {
  const estrategias = [];
  const score = match.score.fullTime;
  const totalGoals = liveStats.goalsTotal || 0;

  // Lay 1-1
  if (
    score.home === 1 &&
    score.away === 1 &&
    homeStats.last5.goalsFor / 5 > 1 &&
    awayStats.last5.goalsFor / 5 > 1 &&
    liveStats.minute <= 80
  ) {
    estrategias.push({
      code: "LAY_1_1",
      label: "Lay 1-1",
      reason: `Placar 1x1, gol recente (${liveStats.lastGoalTime}') e médias >1 gol/jogo`
    });
  }

  // Lay 1-0
  if (
    score.home === 1 &&
    score.away === 0 &&
    awayStats.last10.goalsFor / 10 >= 1 &&
    liveStats.minute < 70
  ) {
    estrategias.push({
      code: "LAY_1_0",
      label: "Lay 1-0",
      reason: `Time perdendo costuma marcar (≥1 gol/jogo nos últimos 10)`
    });
  }

  // Lay 0-1
  if (
    score.home === 0 &&
    score.away === 1 &&
    homeStats.last10.goalsFor / 10 >= 1 &&
    liveStats.minute < 70
  ) {
    estrategias.push({
      code: "LAY_0_1",
      label: "Lay 0-1",
      reason: `Mandante atrás mas com média ≥1 gol/jogo nos últimos 10`
    });
  }

  // Lay Goleada
  if (Math.abs(score.home - score.away) >= 3 && liveStats.minute < 75) {
    estrategias.push({
      code: "LAY_GOLEADA",
      label: "Lay Goleada",
      reason: "Diferença ≥3 gols e tempo suficiente para reação"
    });
  }

  // Under Goals
  if (
    totalGoals <= 1 &&
    liveStats.minute <= 60 &&
    (homeStats.last10.goalsFor + awayStats.last10.goalsFor) / 20 < 2
  ) {
    estrategias.push({
      code: "UNDER",
      label: "Under Goals",
      reason: "Jogo com tendência de poucos gols e minuto <60"
    });
  }

  return estrategias;
}

// 🔹 Endpoint /matches
app.get("/matches", async (req, res) => {
  try {
    const response = await fetch(`${BASE_URL}/matches?status=LIVE,SCHEDULED`, {
      headers: { "X-Auth-Token": API_KEY }
    });
    const data = await response.json();

    const matches = (data.matches || []).map((m) => {
      const homeStats = getMockStats(m.homeTeam.id);
      const awayStats = getMockStats(m.awayTeam.id);

      const liveStats = {
        minute: m.minute || 0,
        goalsTotal: (m.score.fullTime.home || 0) + (m.score.fullTime.away || 0),
        lastGoalTime: m.lastGoal ? m.lastGoal.minute : null
      };

      const estrategias = evaluateStrategies(m, homeStats, awayStats, liveStats);

      return {
        id: m.id,
        status: m.status,
        utcDate: m.utcDate,
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        score: m.score,
        liveStats,
        estrategias,
        homeStats,
        awayStats
      };
    });

    res.json(matches);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao buscar partidas" });
  }
});

app.get("/health", (req, res) => res.json({ ok: true, service: "scoutlay-backend" }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`✅ Backend rodando na porta ${PORT}`));

