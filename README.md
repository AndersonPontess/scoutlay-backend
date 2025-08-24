
# ScoutLay Backend

API em Node.js que consome a Football-Data.org e expõe os endpoints:

- `GET /health`
- `GET /matches` (aceita `?competitions=PL,PD,BL1` etc.)

## Variáveis de ambiente
- `FOOTBALL_DATA_API_KEY` (obrigatória) — sua chave da Football-Data.org
- `PORT` (opcional) — porta do servidor (padrão 3000)

## Rodar localmente
```bash
npm install
FOOTBALL_DATA_API_KEY=SEU_TOKEN npm start
```

## Deploy no Render
Use o `render.yaml`. No painel do Render, adicione a env var `FOOTBALL_DATA_API_KEY`.
