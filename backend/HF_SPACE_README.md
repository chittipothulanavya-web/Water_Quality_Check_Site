---
title: AquaSense AI API
emoji: 💧
colorFrom: blue
colorTo: green
sdk: docker
app_port: 7860
pinned: false
---

# AquaSense AI — FastAPI + PyTorch Backend

Copy this file as `README.md` inside your Hugging Face Docker Space alongside `Dockerfile`, `requirements.txt`, `main.py`, and `models/`.

- Health check: `GET /health`
- Prediction endpoint: `POST /predict`
- Interactive docs: `GET /docs`
- Required Secret/Variable in Space Settings:
  - `ALLOWED_ORIGINS` = `https://YOUR-VERCEL-APP.vercel.app`
