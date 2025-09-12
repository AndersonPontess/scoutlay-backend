const express = require('express');
const axios = require('axios');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();

const app = express();
app.use(cors());

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.FOOTBALL_DATA_API_KEY;
const API_BASE = 'https://api.football-data.org/v4';

if(!API_KEY){
  console.warn("⚠️ WARNING: FOOTBALL_DATA_API_KEY não está configurado!");
}

// ----------------------
// Mock de estatísticas
// ----------------------
function mockStatsForTeam(teamId){
  const seedStr = String(teamId || '');
  let seed = 0;
  for(let i=0;i<seedStr.length;i++){ seed = (seed*31 + seedStr.charCodeAt(i))|0; }
  const mod = Math.abs(seed % 7);

  const last5_gf = 6 + mod;
  const last5_ga = 4 + (mod%3);
  const last10_gf = 12 + mod;
  const last10_ga = 9 + (mod%4);
  const temporada_gf = 35 + mod*2;
  const temporada_ga = 25 + (mod%5);

  return {
    teamId,
    last5: { jogos: 5, vitorias: 3, empates: 1, derrotas: 1, golsFeitos: last5_gf, golsSofridos: last5_ga, avgGoalsFor: last5_gf/5, avgGoalsAgainst: last5_ga/5 },
    last10: { jogos: 10, vitorias: 6, empates: 2, derrotas: 2, golsFeitos: last10_gf, golsSofridos: last10_ga, avgGoalsFor: last10_gf/10, avgGoalsAgainst: last10_ga/10 },
    temporada: { jogos: 25, vitorias: 14, empates: 6, derrotas: 5, golsFeitos: temporada_gf, golsSofridos: temporada_ga, avgGoalsFor: temporada_gf/25, avgGoalsAgainst: temporada_ga/25 }
  };
}

// ----------------------
// Estratégias (ao vivo + histórico)
// ----------------------
function evaluateStrategies(matchLike, homeStats, awayStats){
  const results = [];
  const status = matchLike.status;
  const score = matchLike.score?.fullTime || { home: 0, away: 0 };
  const home = score.home || 0;
  const away = score.away || 0;
  const total = home + away;

  const home_last5_avg = homeStats?.last5?.avgGoalsFor || 0;
  const away_last5_avg = awayStats?.last5?.avgGoalsFor || 0;
  const home_last10_avg = homeStats?.last10?.avgGoalsFor || 0;
  const away_last10_avg = awayStats?.last10?.avgGoalsFor || 0;

  // LIVE
  if(status === 'LIVE'){
    if(home === 1 && away === 1){
      if(home_last5_avg >= 0.8 && away_last5_avg >= 0.8){
        results.push({ code: 'LAY_1_1', label: 'Lay 1-1', reason: 'Empate 1x1 com média alta de gols recentes' });
      } else {
        results.push({ code: 'LAY_1_1_WEAK', label: 'Lay 1-1 (fraco)', reason: 'Empate 1x1 mas baixa média de gols' });
      }
    }
    if(home === 1 && away === 0 && awayStats?.last5?.avgGoalsFor >= 0.6){
      results.push({ code: 'LAY_1_0', label: 'Lay 1-0', reason: 'Casa 1-0 e visitante com média de gols razoável' });
    }
    if(home === 0 && away === 1 && homeStats?.last5?.avgGoalsFor >= 0.6){
      results.push({ code: 'LAY_0_1', label: 'Lay 0-1', reason: 'Visitante 1-0 e mandante com média de gols razoável' });
    }
    if(Math.abs(home-away) >= 3){
      const losingStats = home>away ? awayStats : homeStats;
      if(losingStats?.last10?.vitorias >= 3){
        results.push({ code: 'LAY_GOLEADA', label: 'Lay Goleada', reason: 'Diferença >=3 e time perdendo tem histórico de recuperação' });
      } else {
        results.push({ code: 'LAY_GOLEADA_WEAK', label: 'Lay Goleada (fraco)', reason: 'Diferença >=3 sem histórico forte de recuperação' });
      }
    }
    const combined_last10_avg = home_last10_avg + away_last10_avg;
    if(combined_last10_avg < 2.0 && total <= 2){
      results.push({ code: 'UNDER_2_5', label: 'Under 2.5', reason: 'Baixa média de gols nos últimos 10 jogos e placar baixo' });
    }
  }

  // SCHEDULED
  if(status === 'SCHEDULED'){
    const combined_last10_avg = home_last10_avg + away_last10_avg;
    if(combined_last10_avg > 2.8){
      results.push({ code: 'PRE_OVER', label: 'Pré-jogo Over', reason: 'Altas médias de gols nos últimos 10 jogos' });
    } else {
      results.push({ code: 'PRE_MONITOR', label: 'Pré-jogo Monitorar', reason: 'Agendado - observar ao vivo' });
    }
  }

  return results;
}

// ----------------------
// Buscar partidas
// ----------------------
async function fetchMatchesByStatus(status){
  try{
    const url = `${API_BASE}/matches?status=${status}`;
    const resp = await axios.get(url, { headers: { 'X-Auth-Token': API_KEY } });
    return resp.data.matches || [];
  }catch(err){
    console.error("Erro em fetchMatchesByStatus:", err?.response?.data || err.message);
    return [];
  }
}

app.get('/matches', async (req, res) => {
  try{
    const live = await fetchMatchesByStatus('LIVE');
    const scheduled = await fetchMatchesByStatus('SCHEDULED');
    const combined = [...live, ...scheduled];

    const out = combined.map(m => {
      const homeId = m.homeTeam?.id || m.homeTeam?.name;
      const awayId = m.awayTeam?.id || m.awayTeam?.name;
      const homeStats = mockStatsForTeam(homeId);
      const awayStats = mockStatsForTeam(awayId);

      const matchLike = { status: m.status, score: { fullTime: { home: m.score?.fullTime?.home || 0, away: m.score?.fullTime?.away || 0 } } };
      const estrategias = evaluateStrategies(matchLike, homeStats, awayStats);

      return {
        id: m.id,
        utcDate: m.utcDate,
        status: m.status,
        competition: m.competition?.name || null,
        homeTeam: { id: homeId, name: m.homeTeam?.name },
        awayTeam: { id: awayId, name: m.awayTeam?.name },
        score: m.score || {},
        estrategias,
        homeStatsSummary: { last5_avg: homeStats.last5.avgGoalsFor, last10_avg: homeStats.last10.avgGoalsFor, temporada_avg: homeStats.temporada.avgGoalsFor },
        awayStatsSummary: { last5_avg: awayStats.last5.avgGoalsFor, last10_avg: awayStats.last10.avgGoalsFor, temporada_avg: awayStats.temporada.avgGoalsFor }
      };
    });

    res.json({ count: out.length, matches: out });
  }catch(err){
    console.error('Erro em /matches', err);
    res.status(500).json({ error: 'Erro ao buscar partidas' });
  }
});

// ----------------------
// Estatísticas mock
// ----------------------
app.get('/stats/:teamId', (req, res) => {
  const { teamId } = req.params;
  res.json(mockStatsForTeam(teamId));
});

// ----------------------
// Health check
// ----------------------
app.get('/health', (req, res) => res.json({ ok:true, service:'scoutlay-backend', ts:new Date().toISOString() }));

app.listen(PORT, ()=> console.log(`✅ ScoutLay backend rodando na porta ${PORT}`));
