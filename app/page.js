"use client";
import { useState, useRef, useEffect } from "react";

const SAMPLE_CSV = `date,product,category,quantity,price,region
2026-01-15,Laptop,Electronics,5,1200,North
2026-01-20,Mouse,Electronics,50,25,South
2026-02-03,Keyboard,Electronics,30,45,East
2026-02-14,Laptop,Electronics,3,1200,West
2026-03-05,Monitor,Electronics,12,300,North
2026-03-18,Mouse,Electronics,45,25,South
2026-04-01,Keyboard,Electronics,28,45,East
2026-04-22,Laptop,Electronics,7,1200,West
2026-05-10,Monitor,Electronics,15,300,North
2026-05-25,Mouse,Electronics,60,25,South
2026-06-05,Keyboard,Electronics,35,45,East
2026-06-20,Laptop,Electronics,4,1200,West
2026-01-10,T-Shirt,Clothing,100,20,North
2026-02-15,Jeans,Clothing,40,50,South
2026-03-22,T-Shirt,Clothing,120,20,East
2026-04-18,Jeans,Clothing,35,50,West
2026-05-12,T-Shirt,Clothing,110,20,North
2026-06-08,Jeans,Clothing,45,50,South`;

const SAMPLE_QUESTIONS = [
  "What's the monthly sales trend?",
  "Which product generates the most revenue?",
  "Compare revenue by region",
  "What's the average order value by category?",
];

export default function Home() {
  const [csvData, setCsvData] = useState(null);
  const [csvSchema, setCsvSchema] = useState(null);
  const [fileName, setFileName] = useState("");
  const [question, setQuestion] = useState("");
  const [running, setRunning] = useState(false);
  const [events, setEvents] = useState([]);
  const [pythonCode, setPythonCode] = useState(null);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [pyodideStatus, setPyodideStatus] = useState("idle"); // idle, loading, ready, running
  const pyodideRef = useRef(null);
  const chartRef = useRef(null);
  const chartInstanceRef = useRef(null);
  const fileInputRef = useRef(null);

  // ---------- Load Pyodide when CSV is uploaded ----------
  useEffect(() => {
    if (!csvData || pyodideRef.current || pyodideStatus !== "idle") return;
    loadPyodide();
  }, [csvData]);

  async function loadPyodide() {
    setPyodideStatus("loading");
    try {
      // Load Pyodide from CDN
      if (!window.loadPyodide) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js";
          script.onload = resolve;
          script.onerror = reject;
          document.head.appendChild(script);
        });
      }
      const pyodide = await window.loadPyodide();
      setPyodideStatus("loading-packages");
      await pyodide.loadPackage(["pandas", "numpy"]);
      pyodideRef.current = pyodide;
      setPyodideStatus("ready");
    } catch (err) {
      setError("Failed to load Pyodide: " + err.message);
      setPyodideStatus("idle");
    }
  }

  // ---------- CSV parsing ----------
  function parseCsv(text) {
    const lines = text.trim().split("\n");
    const headers = lines[0].split(",").map((h) => h.trim());
    const rows = lines.slice(1).map((line) => line.split(",").map((c) => c.trim()));
    return { headers, rows };
  }

  function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      const parsed = parseCsv(text);
      setCsvData(text);
      setCsvSchema({
        columns: parsed.headers,
        rowCount: parsed.rows.length,
        sampleRows: parsed.rows.slice(0, 5).map((r) => parsed.headers.map((h, i) => `${h}: ${r[i]}`).join(", ")).join("\n"),
      });
      // Reset previous results
      setEvents([]);
      setPythonCode(null);
      setResults(null);
      setError(null);
    };
    reader.readAsText(file);
  }

  function loadSample() {
    const parsed = parseCsv(SAMPLE_CSV);
    setFileName("sample-sales-data.csv");
    setCsvData(SAMPLE_CSV);
    setCsvSchema({
      columns: parsed.headers,
      rowCount: parsed.rows.length,
      sampleRows: parsed.rows.slice(0, 5).map((r) => parsed.headers.map((h, i) => `${h}: ${r[i]}`).join(", ")).join("\n"),
    });
    setEvents([]);
    setPythonCode(null);
    setResults(null);
    setError(null);
  }

  // ---------- Ask question ----------
  async function ask(q) {
    const questionText = q || question;
    if (!questionText.trim() || running || !csvSchema) return;

    setQuestion(questionText);
    setRunning(true);
    setEvents([]);
    setPythonCode(null);
    setResults(null);
    setError(null);

    try {
      const r = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: questionText, csvSchema }),
      });

      if (!r.ok) throw new Error("API error");

      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            handleEvent(evt, questionText);
          } catch {}
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  async function handleEvent(evt, questionText) {
    const { type, data } = evt;
    setEvents((prev) => [...prev, evt]);

    if (type === "code") {
      setPythonCode(data.code);
      // Execute the Python code in Pyodide
      await executePython(data.code, questionText);
    }
  }

  // ---------- Execute Python in Pyodide ----------
  async function executePython(code, questionText) {
    if (!pyodideRef.current) {
      setError("Pyodide not loaded yet. Please wait...");
      return;
    }

    setPyodideStatus("running");
    setEvents((prev) => [...prev, { type: "pyodide", data: { action: "running" } }]);

    try {
      const pyodide = pyodideRef.current;
      // Set the CSV string variable
      pyodide.globals.set("csv_string", csvData);

      // Capture stdout
      pyodide.runPython(`
import sys
import io
sys.stdout = io.StringIO()
      `);

      // Run the analysis code
      pyodide.runPython(code);

      // Get the output
      const output = pyodide.runPython("sys.stdout.getvalue()");

      setEvents((prev) => [...prev, { type: "pyodide", data: { action: "complete", outputPreview: output.slice(0, 200) } }]);

      // Parse the JSON output
      let result;
      try {
        result = JSON.parse(output);
      } catch {
        throw new Error("Python code did not produce valid JSON. Output: " + output.slice(0, 500));
      }

      setResults(result);
      setPyodideStatus("ready");
    } catch (err) {
      setError("Python execution error: " + err.message);
      setPyodideStatus("ready");
      setEvents((prev) => [...prev, { type: "error", data: { message: err.message } }]);
    }
  }

  // ---------- Render chart when results change ----------
  useEffect(() => {
    if (!results || !results.chart || !chartRef.current || !window.Chart) return;

    // Destroy previous chart
    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const cfg = results.chart;
    chartInstanceRef.current = new window.Chart(chartRef.current.getContext("2d"), {
      type: cfg.type,
      data: {
        labels: cfg.data.labels,
        datasets: cfg.data.datasets.map((ds, i) => ({
          ...ds,
          backgroundColor: ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#3b82f6", "#ec4899", "#8b5cf6", "#14b8a6"][i % 8] + "80",
          borderColor: ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#3b82f6", "#ec4899", "#8b5cf6", "#14b8a6"][i % 8],
          borderWidth: 2,
        })),
      },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: cfg.title, color: "#f1f5f9", font: { size: 14 } },
          legend: { labels: { color: "#94a3b8" } },
        },
        scales: {
          x: { ticks: { color: "#94a3b8" }, grid: { color: "#334155" } },
          y: { ticks: { color: "#94a3b8" }, grid: { color: "#334155" } },
        },
      },
    });
  }, [results]);

  // ---------- UI ----------
  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: 24, minHeight: "100vh" }}>
      <header style={{ marginBottom: 24, textAlign: "center" }}>
        <h1 style={{ fontSize: "2rem", margin: 0, background: "linear-gradient(135deg, #6366f1, #10b981)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
          📊 Data Analyst Agent
        </h1>
        <p style={{ color: "#94a3b8", marginTop: 8 }}>
          Upload a CSV, ask questions in English, get AI analysis with charts — Python runs in your browser
        </p>
      </header>

      {/* Upload section */}
      {!csvData && (
        <div style={{ background: "#0f0f1e", border: "2px dashed #334155", borderRadius: 12, padding: 40, textAlign: "center" }}>
          <div style={{ fontSize: "3rem", marginBottom: 12 }}>📁</div>
          <h2 style={{ margin: "0 0 8px", fontSize: "1.2rem" }}>Upload your CSV file</h2>
          <p style={{ color: "#64748b", fontSize: "0.85rem", marginBottom: 16 }}>Your data stays in your browser — nothing is uploaded to a server</p>
          <input ref={fileInputRef} type="file" accept=".csv" onChange={handleFileUpload} style={{ display: "none" }} />
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button onClick={() => fileInputRef.current?.click()} style={{ padding: "10px 20px", background: "#6366f1", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontWeight: 600 }}>
              Choose CSV file
            </button>
            <button onClick={loadSample} style={{ padding: "10px 20px", background: "#1a1a2e", color: "#94a3b8", border: "1px solid #334155", borderRadius: 8, cursor: "pointer" }}>
              Try sample data
            </button>
          </div>
        </div>
      )}

      {/* CSV loaded */}
      {csvData && (
        <>
          <div style={{ background: "#0f0f1e", border: "1px solid #334155", borderRadius: 12, padding: 16, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div>
                <strong>📄 {fileName}</strong>
                <span style={{ color: "#64748b", marginLeft: 12 }}>
                  {csvSchema.rowCount} rows · {csvSchema.columns.length} columns
                </span>
              </div>
              <button onClick={() => { setCsvData(null); setCsvSchema(null); setFileName(""); }} style={{ background: "transparent", border: "1px solid #334155", color: "#94a3b8", padding: "4px 10px", borderRadius: 6, cursor: "pointer", fontSize: "0.8rem" }}>
                Change file
              </button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {csvSchema.columns.map((c) => (
                <span key={c} style={{ background: "#1a1a2e", color: "#6366f1", padding: "3px 10px", borderRadius: 999, fontSize: "0.75rem", fontFamily: "monospace" }}>
                  {c}
                </span>
              ))}
            </div>
            <div style={{ marginTop: 8, fontSize: "0.75rem", color: pyodideStatus === "ready" ? "#10b981" : "#f59e0b" }}>
              {pyodideStatus === "idle" && ""}
              {pyodideStatus === "loading" && "⏳ Loading Python runtime..."}
              {pyodideStatus === "loading-packages" && "⏳ Loading pandas & numpy..."}
              {pyodideStatus === "ready" && "✅ Python ready (Pyodide + pandas + numpy loaded)"}
              {pyodideStatus === "running" && "⚡ Running Python analysis..."}
            </div>
          </div>

          {/* Question input */}
          <form onSubmit={(e) => { e.preventDefault(); ask(); }} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about your data..."
              disabled={running || pyodideStatus !== "ready"}
              style={{
                flex: 1, padding: "12px 16px", background: "#1a1a2e", color: "#f1f5f9",
                border: "1px solid #334155", borderRadius: 8, fontSize: "1rem", outline: "none",
              }}
            />
            <button
              type="submit"
              disabled={running || !question.trim() || pyodideStatus !== "ready"}
              style={{
                padding: "0 24px", background: running ? "#475569" : "#6366f1", color: "#fff",
                border: "none", borderRadius: 8, cursor: running ? "not-allowed" : "pointer", fontWeight: 600,
              }}
            >
              {running ? "Analyzing..." : "Analyze →"}
            </button>
          </form>

          {/* Suggested questions */}
          {!running && events.length === 0 && !results && (
            <div style={{ marginBottom: 16 }}>
              <p style={{ color: "#64748b", fontSize: "0.85rem", marginBottom: 8 }}>Try asking:</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {SAMPLE_QUESTIONS.map((q) => (
                  <button key={q} onClick={() => ask(q)} disabled={pyodideStatus !== "ready"} style={{
                    padding: "8px 14px", background: "#1a1a2e", color: "#94a3b8",
                    border: "1px solid #334155", borderRadius: 999, cursor: "pointer", fontSize: "0.85rem",
                  }}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Activity log */}
          {events.length > 0 && (
            <div style={{ background: "#0f0f1e", border: "1px solid #334155", borderRadius: 12, padding: 16, marginBottom: 16, maxHeight: 300, overflowY: "auto" }}>
              <div style={{ color: "#64748b", fontSize: "0.75rem", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Agent Activity {running && <span style={{ color: "#10b981" }}>● live</span>}
              </div>
              {events.map((evt, i) => <EventItem key={i} evt={evt} />)}
            </div>
          )}

          {/* Python code viewer */}
          {pythonCode && (
            <div style={{ background: "#0f0f1e", border: "1px solid #334155", borderRadius: 12, padding: 16, marginBottom: 16 }}>
              <h3 style={{ margin: "0 0 8px", fontSize: "0.9rem", color: "#f59e0b" }}>🐍 Generated Python Code</h3>
              <pre style={{ background: "#0a0a0f", padding: 12, borderRadius: 8, overflowX: "auto", fontSize: "0.8rem", lineHeight: 1.5, color: "#e2e8f0", fontFamily: "monospace" }}>
{pythonCode}
              </pre>
            </div>
          )}

          {/* Error */}
          {error && (
            <div style={{ background: "#2a0a0e", border: "1px solid #7f1d1d", borderRadius: 12, padding: 16, marginBottom: 16, color: "#fca5a5" }}>
              ❌ {error}
            </div>
          )}

          {/* Results */}
          {results && (
            <div style={{ background: "#0f0f1e", border: "1px solid #10b981", borderRadius: 12, padding: 24 }}>
              <h2 style={{ margin: "0 0 12px", fontSize: "1.1rem", color: "#10b981" }}>📈 Analysis Results</h2>
              {results.summary && (
                <div style={{ marginBottom: 16, lineHeight: 1.7, color: "#e2e8f0" }}>
                  <p>{results.summary}</p>
                </div>
              )}
              {results.chart && (
                <div style={{ background: "#1a1a2e", padding: 16, borderRadius: 8, marginBottom: 16 }}>
                  <canvas ref={chartRef} width={600} height={300}></canvas>
                </div>
              )}
              {results.table && (
                <div>
                  <h3 style={{ fontSize: "0.9rem", color: "#94a3b8", marginBottom: 8 }}>Data Table</h3>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                    <thead>
                      <tr>{results.table.headers.map((h) => <th key={h} style={{ padding: "8px", textAlign: "left", borderBottom: "2px solid #334155", color: "#94a3b8" }}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {results.table.rows.slice(0, 20).map((row, i) => (
                        <tr key={i}>
                          {row.map((cell, j) => <td key={j} style={{ padding: "8px", borderBottom: "1px solid #1a1a2e", color: "#e2e8f0" }}>{String(cell)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}

function EventItem({ evt }) {
  const { type, data } = evt;
  if (type === "step") {
    return <div style={{ marginBottom: 6, color: "#64748b", fontSize: "0.85rem" }}>🤔 {data.action}...</div>;
  }
  if (type === "code") {
    return <div style={{ marginBottom: 6, color: "#f59e0b", fontSize: "0.85rem" }}>✍️ Generated Python code ({data.code.length} chars)</div>;
  }
  if (type === "pyodide") {
    return <div style={{ marginBottom: 6, color: "#10b981", fontSize: "0.85rem" }}>⚡ Pyodide: {data.action}{data.outputPreview ? ` — ${data.outputPreview.slice(0, 100)}...` : ""}</div>;
  }
  if (type === "error") {
    return <div style={{ marginBottom: 6, color: "#fca5a5", fontSize: "0.85rem" }}>❌ {data.message}</div>;
  }
  return null;
}
