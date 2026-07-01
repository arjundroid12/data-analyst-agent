export const metadata = {
  title: "Data Analyst Agent",
  description: "Upload a CSV, ask questions in plain English, get AI-powered analysis with charts. Runs Python in your browser via Pyodide.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {/* Load Chart.js from CDN for rendering charts */}
        <script src="https://cdn.jsdelivr.net/npm/chart.js@4" async></script>
      </head>
      <body style={{ margin: 0, background: "#0a0a0f", color: "#f1f5f9", fontFamily: "system-ui, -apple-system, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
