# Data Analyst Agent 📊

> Upload a CSV, ask questions in plain English, and the AI agent writes Python code, executes it **in your browser** via Pyodide, and returns charts + insights. Your data never leaves your browser.

![CI](https://github.com/arjundroid12/data-analyst-agent/actions/workflows/ci.yml/badge.svg)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Next.js](https://img.shields.io/badge/Next.js-14-black)

## ✨ What It Does

1. **Upload a CSV file** (or use the sample sales data)
2. **Ask a question** in plain English (e.g., "What's the monthly sales trend?")
3. **The agent writes Python code** using pandas to analyze your data
4. **Python runs in your browser** via Pyodide (WebAssembly) — no server needed
5. **Get results**: text summary + interactive chart + data table

## 🔒 Privacy-First Architecture

```
┌─────────────────────────────────────────────────────┐
│  Your Browser                                        │
│                                                     │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐      │
│  │ CSV File │───▶│ Pyodide  │───▶│ Results  │      │
│  │ (local)  │    │ (Python) │    │ + Chart  │      │
│  └──────────┘    └────┬─────┘    └──────────┘      │
│                       │                            │
│                  pandas + numpy                    │
│                  (in WebAssembly)                  │
└───────────────────────┼─────────────────────────────┘
                        │ (only the schema + question
                        │  go to the server — never
                        │  the actual data)
                        ▼
              ┌──────────────────┐
              │  Next.js API     │
              │  (Cerebras LLM)  │
              │  Writes Python   │
              └──────────────────┘
```

**Your CSV data NEVER leaves your browser.** Only the column names, row count, and 5 sample rows are sent to the LLM so it can write appropriate Python code.

## 🚀 Live Demo

### ⚡ Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Farjundroid12%2Fdata-analyst-agent)

**Steps (~3 minutes):**
1. Click the button above
2. Sign in to Vercel with GitHub
3. Set `CEREBRAS_API_KEY` env var (get one at https://cloud.cerebras.ai)
4. Click "Deploy"

## 📦 Run Locally

```bash
git clone https://github.com/arjundroid12/data-analyst-agent.git
cd data-analyst-agent
npm install

export CEREBRAS_API_KEY="csk-your-key-here"

npm run dev
# Visit http://localhost:3000
```

## 🛠️ Tech Stack

| Layer | Tech | Cost |
|-------|------|------|
| Framework | Next.js 14 (App Router) | Free |
| LLM Provider | Cerebras (OpenAI-compatible) | Free tier |
| Python runtime | Pyodide (WebAssembly) | Free, in-browser |
| Data analysis | pandas + numpy (via Pyodide) | Free |
| Charts | Chart.js via CDN | Free |
| Hosting | Vercel | Free tier |

**Total cost: $0**

## 🎯 Key Concepts Demonstrated

- **Code generation** — AI writes Python to analyze data
- **Sandboxed execution** — Pyodide runs Python safely in browser
- **Privacy-first** — raw data never sent to server
- **Data visualization** — dynamic charts from analysis results
- **Natural language to code** — plain English → executable Python

## 📁 Project Structure

```
data-analyst-agent/
├── app/
│   ├── api/analyze/route.js   # SSE endpoint — agent writes Python
│   ├── layout.js              # Root layout (loads Chart.js)
│   └── page.js                # UI: CSV upload, Pyodide, chart display
├── lib/
│   └── analyst.js             # The agent that writes Python code
├── jsconfig.json
├── next.config.js
└── package.json
```

## 📄 License

MIT © Arjun Vashishtha
