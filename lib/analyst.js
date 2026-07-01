/**
 * Data Analyst Agent
 *
 * Role: Given a CSV's schema (column names + sample rows) and a user question,
 * write Python code that:
 *   1. Loads the data into a pandas DataFrame
 *   2. Performs the requested analysis
 *   3. Returns results as JSON with:
 *      - summary: text summary of findings
 *      - chart: { type, data, options } for Chart.js
 *      - table: optional table data for display
 *
 * The Python code runs in Pyodide (in-browser Python via WebAssembly).
 */

import OpenAI from "openai";

const SYSTEM_PROMPT = `You are a data analyst agent. The user has uploaded a CSV file and asked a question about it. Your job is to write Python code that analyzes the data and returns results.

The Python code will run in Pyodide (in-browser Python) with pandas and numpy available.

Your code must:
1. Load the CSV data from the variable \`csv_string\` (already provided as a Python string)
2. Perform the analysis the user requested
3. Print a JSON object to stdout with this exact structure:
   {
     "summary": "Plain text summary of findings (2-4 sentences)",
     "chart": {
       "type": "bar" | "line" | "pie" | "doughnut" | "scatter",
       "data": {
         "labels": ["label1", "label2", ...],
         "datasets": [{"label": "Dataset name", "data": [val1, val2, ...]}]
       },
       "title": "Chart title"
     },
     "table": {
       "headers": ["col1", "col2", ...],
       "rows": [[val1, val2, ...], ...]
     }
   }

Rules:
- Use pandas for data manipulation
- Handle errors gracefully (try/except)
- Keep numbers rounded to 2 decimal places
- For dates, parse them properly
- If the question can't be answered with the data, return {"summary": "Cannot answer with available columns", "chart": null, "table": null}
- ALWAYS print valid JSON — use json.dumps()
- Do NOT use matplotlib — return chart data as JSON for Chart.js rendering

Output ONLY the Python code, nothing else. No markdown fences, no explanations.`;

export async function runAnalyst(question, csvSchema, { onStep, onCodeGenerated } = {}) {
  const client = new OpenAI({
    apiKey: process.env.CEREBRAS_API_KEY,
    baseURL: "https://api.cerebras.ai/v1",
  });
  const MODEL = process.env.CEREBRAS_MODEL || "gpt-oss-120b";

  if (onStep) onStep({ action: "thinking" });

  const response = await client.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `CSV Schema:
- Columns: ${csvSchema.columns.join(", ")}
- Row count: ${csvSchema.rowCount}
- Sample rows:
${csvSchema.sampleRows}

User question: "${question}"

Write Python code to analyze this data and answer the question. The CSV content is available as \`csv_string\` variable (a Python string). Print the results as JSON.`,
      },
    ],
    temperature: 0.2,
  });

  let code = response.choices[0].message.content.trim();
  // Strip markdown code fences if present
  code = code.replace(/^```python\n?/, "").replace(/```$/, "").trim();

  if (onCodeGenerated) onCodeGenerated({ code });
  return { code };
}
