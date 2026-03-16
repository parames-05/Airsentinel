/* ===== BAUHAUS AIR CONTROL — DASHBOARD JS ===== */

// ---- State ----
let sensorData = null;
let predictionData = null;
let statsData = null;
let logsData = [];
let currentView = "dashboard";

// ---- Utility ----
function sampleArray(arr, maxLen) {
  if (arr.length <= maxLen) return arr;
  const step = arr.length / maxLen;
  const result = [];
  for (let i = 0; i < maxLen; i++) {
    result.push(arr[Math.floor(i * step)]);
  }
  return result;
}

// ---- Init ----
async function init() {
  await loadData();
  setupNav();
  renderView(currentView);
}

// ---- Data Fetching ----
async function loadData() {
  try {
    const res = await fetch("/api/data");
    if (!res.ok) throw new Error("No data");
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    sensorData = data.sensors;
    predictionData = data.prediction;
    statsData = data.stats;
  } catch (err) {
    console.error("Data load error:", err);
    showError();
    return;
  }

  try {
    const logRes = await fetch("/api/logs");
    if (logRes.ok) logsData = await logRes.json();
  } catch (e) {
    console.warn("Logs fetch failed:", e);
  }
}

async function refreshLogs() {
  try {
    const logRes = await fetch("/api/logs");
    if (logRes.ok) logsData = await logRes.json();
  } catch (e) { /* silent */ }
}

function showError() {
  const vc = document.getElementById("view-container");
  vc.innerHTML = `
    <div class="error-state view-fade-in">
      <h2>No Data Available</h2>
      <p>Upload a CSV file with sensor data first to view the dashboard.</p>
      <a href="/">← GO TO UPLOAD</a>
    </div>`;
}

// ---- Navigation ----
function setupNav() {
  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.view;
      if (view === currentView) return;
      currentView = view;
      document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      updateHeaderTitle(view);
      renderView(view);
    });
  });
}

function updateHeaderTitle(view) {
  const titles = {
    dashboard: "DASHBOARD MANAGEMENT",
    sensors: "SENSORS MANAGEMENT",
    analytics: "ANALYTICS MANAGEMENT",
    logs: "LOGS MANAGEMENT"
  };
  document.getElementById("header-title").textContent = titles[view] || "DASHBOARD";
}

function renderView(view) {
  if (!sensorData) return;
  const vc = document.getElementById("view-container");
  switch (view) {
    case "dashboard": vc.innerHTML = renderDashboardView(); break;
    case "sensors":   vc.innerHTML = renderSensorsView(); break;
    case "analytics": vc.innerHTML = renderAnalyticsView(); break;
    case "logs":      vc.innerHTML = renderLogsView(); break;
  }
}

// ===============================================
//  DASHBOARD VIEW
// ===============================================
function renderDashboardView() {
  const failPct = Math.round((predictionData.failure_probability) * 100);
  const circumference = 2 * Math.PI * 60;
  const offset = circumference - (failPct / 100) * circumference;

  // Sample data down to max 30 points for clean chart display
  const MAX_BARS = 30;
  const temps = sampleArray(sensorData.temperature, MAX_BARS);
  const vibs = sampleArray(sensorData.vibration, MAX_BARS);
  const maxT = Math.max(...temps, 1);
  const maxV = Math.max(...vibs, 1);

  // Interleave actual (temp) & predicted (vibration) bars
  let interleavedBars = "";
  for (let i = 0; i < Math.max(temps.length, vibs.length); i++) {
    if (i < temps.length) {
      const h = Math.max(6, (temps[i] / maxT) * 100);
      interleavedBars += `<div class="chart-bar" style="height:${h}%" title="Temp ${i + 1}: ${temps[i]}°C"></div>`;
    }
    if (i < vibs.length) {
      const h = Math.max(6, (vibs[i] / maxV) * 80);
      interleavedBars += `<div class="chart-bar predicted" style="height:${h}%" title="Vibration ${i + 1}: ${vibs[i]} mm/s"></div>`;
    }
  }

  const status = failPct > 50 ? "STATUS: RISK" : "STATUS: NOMINAL";

  return `<div class="view-fade-in">
    <div class="dash-grid">
      <!-- System Load Trend -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">System Load Trend</h3>
          <div class="card-legend">
            <span><span class="legend-dot" style="background:var(--black);display:inline-block"></span> ACTUAL</span>
            <span><span class="legend-dot" style="background:var(--blue);display:inline-block"></span> PREDICTED</span>
          </div>
        </div>
        <div class="chart-area">${interleavedBars}</div>
      </div>
      <!-- Failure Probability -->
      <div class="card failure-card">
        <h3 class="card-title" style="font-size:1.1rem;">FAILURE PROBABILITY</h3>
        <div class="donut-wrapper">
          <div class="donut-container">
            <svg class="donut-svg" viewBox="0 0 140 140">
              <circle class="donut-bg" cx="70" cy="70" r="60"/>
              <circle class="donut-fill" cx="70" cy="70" r="60"
                stroke-dasharray="${circumference - offset} ${offset}"
              />
            </svg>
            <div class="donut-text">${failPct}%</div>
          </div>
        </div>
        <p class="failure-status">${status}</p>
      </div>
    </div>
    <!-- Stat cards -->
    <div class="stat-row">
      ${renderStatCard("VIBRATION", statsData.avg_vibration, "MM/S", "var(--yellow)")}
      ${renderStatCard("PRESSURE", statsData.avg_pressure, "BAR", "var(--blue)")}
      ${renderStatCard("TEMP", statsData.avg_temperature, "°C", "var(--red)")}
      ${renderStatCard("UPTIME", (((statsData.healthy_count / statsData.record_count) * 100) || 0).toFixed(1), "%", "var(--black)")}
    </div>
  </div>`;
}

function renderStatCard(label, value, unit, color) {
  return `
    <div class="stat-card">
      <div class="stat-label-row">
        <span class="stat-label">${label}</span>
        <div class="stat-color-dot" style="background:${color}"></div>
      </div>
      <div class="stat-value-row">
        <span class="stat-value">${value}</span>
        <span class="stat-unit">${unit}</span>
      </div>
    </div>`;
}

// ===============================================
//  SENSORS VIEW
// ===============================================
function renderSensorsView() {
  const sensors = [
    { key: "temperature", label: "Temperature", unit: "°C", color: "var(--red)" },
    { key: "pressure",    label: "Pressure",    unit: "BAR", color: "var(--blue)" },
    { key: "vibration",   label: "Vibration",   unit: "mm/s", color: "var(--yellow)" },
  ];

  const cards = sensors.map(s => {
    const vals = sensorData[s.key];
    const latest = vals[vals.length - 1];
    const avg = (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1);
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    const maxVal = Math.max(...vals, 1);

    const miniBars = vals.slice(-30).map(v => {
      const h = Math.max(3, (v / maxVal) * 100);
      return `<div class="mini-bar" style="height:${h}%;background:${s.color}"></div>`;
    }).join("");

    return `
      <div class="card sensor-detail-card">
        <h3 class="card-title">${s.label}</h3>
        <p class="sensor-subtitle">Real-time sensor readings</p>
        <div class="sensor-big-value" style="color:${s.color}">${latest} <span class="stat-unit">${s.unit}</span></div>
        <div class="sensor-mini-chart">${miniBars}</div>
        <table class="sensor-stats-table">
          <tr><th>Metric</th><th>Value</th></tr>
          <tr><td>Average</td><td>${avg} ${s.unit}</td></tr>
          <tr><td>Maximum</td><td>${max} ${s.unit}</td></tr>
          <tr><td>Minimum</td><td>${min} ${s.unit}</td></tr>
          <tr><td>Points</td><td>${vals.length}</td></tr>
        </table>
      </div>`;
  }).join("");

  return `<div class="view-fade-in"><div class="sensors-grid">${cards}</div></div>`;
}

// ===============================================
//  ANALYTICS VIEW
// ===============================================
function renderAnalyticsView() {
  const failCount = statsData.failure_count;
  const healthyCount = statsData.healthy_count;
  const total = statsData.record_count;
  const failPct = total ? Math.round((failCount / total) * 100) : 0;
  const healthyPct = 100 - failPct;

  // SVG pie chart segments
  const failAngle = (failPct / 100) * 360;
  const failArc = describeArc(60, 60, 50, 0, failAngle || 1);
  const healthyArc = describeArc(60, 60, 50, failAngle, 360);

  return `<div class="view-fade-in">
    <div class="analytics-grid">

      <!-- Health Distribution -->
      <div class="card analytics-card">
        <h3 class="card-title">Health Distribution</h3>
        <div class="pie-container">
          <svg class="pie-svg" viewBox="0 0 120 120">
            <path d="${healthyArc}" fill="var(--blue)" stroke="var(--white)" stroke-width="2"/>
            <path d="${failArc}" fill="var(--red)" stroke="var(--white)" stroke-width="2"/>
          </svg>
          <div class="pie-legend">
            <div class="pie-legend-item">
              <div class="pie-legend-dot" style="background:var(--blue)"></div>
              Healthy: ${healthyCount} (${healthyPct}%)
            </div>
            <div class="pie-legend-item">
              <div class="pie-legend-dot" style="background:var(--red)"></div>
              Failure: ${failCount} (${failPct}%)
            </div>
          </div>
        </div>
      </div>

      <!-- Sensor Summary -->
      <div class="card analytics-card">
        <h3 class="card-title">Sensor Summary</h3>
        <table class="corr-table">
          <tr>
            <th></th><th>Avg</th><th>Max</th><th>Min</th>
          </tr>
          <tr>
            <th>Temp (°C)</th>
            <td class="${statsData.avg_temperature > 70 ? 'corr-high' : 'corr-low'}">${statsData.avg_temperature}</td>
            <td class="${statsData.max_temperature > 85 ? 'corr-high' : 'corr-med'}">${statsData.max_temperature}</td>
            <td class="corr-low">${statsData.min_temperature}</td>
          </tr>
          <tr>
            <th>Pressure (bar)</th>
            <td class="corr-low">${statsData.avg_pressure}</td>
            <td class="${statsData.max_pressure > 10 ? 'corr-med' : 'corr-low'}">${statsData.max_pressure}</td>
            <td class="corr-low">${statsData.min_pressure}</td>
          </tr>
          <tr>
            <th>Vibration (mm/s)</th>
            <td class="${statsData.avg_vibration > 5 ? 'corr-high' : 'corr-low'}">${statsData.avg_vibration}</td>
            <td class="${statsData.max_vibration > 8 ? 'corr-high' : 'corr-med'}">${statsData.max_vibration}</td>
            <td class="corr-low">${statsData.min_vibration}</td>
          </tr>
        </table>
      </div>

      <!-- Overall Stats -->
      <div class="card analytics-card" style="grid-column: span 2;">
        <h3 class="card-title">System Overview</h3>
        <div class="stat-row" style="margin-top:16px;">
          ${renderStatCard("TOTAL RECORDS", total, "pts", "var(--black)")}
          ${renderStatCard("FAILURE RATE", failPct, "%", "var(--red)")}
          ${renderStatCard("HEALTHY RATE", healthyPct, "%", "var(--blue)")}
          ${renderStatCard("AVG TEMP", statsData.avg_temperature, "°C", "var(--yellow)")}
        </div>
      </div>

    </div>
  </div>`;
}

// SVG arc helper
function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = (angleDeg - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}
function describeArc(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} L ${cx} ${cy} Z`;
}

// ===============================================
//  LOGS VIEW
// ===============================================
function renderLogsView() {
  if (!logsData.length) {
    return `<div class="view-fade-in">
      <div class="card logs-card">
        <div class="logs-header">
          <h3 class="card-title">System Event Logs</h3>
        </div>
        <div class="logs-empty">No log entries yet.</div>
      </div>
    </div>`;
  }

  const rows = logsData.map(log => {
    let badgeClass = "badge-info";
    if (log.level === "WARNING") badgeClass = "badge-warning";
    if (log.level === "CRITICAL") badgeClass = "badge-critical";

    return `<tr>
      <td>${log.timestamp}</td>
      <td><span class="log-badge ${badgeClass}">${log.level}</span></td>
      <td>${log.source}</td>
      <td>${log.message}</td>
    </tr>`;
  }).join("");

  return `<div class="view-fade-in">
    <div class="card logs-card">
      <div class="logs-header">
        <h3 class="card-title">System Event Logs</h3>
        <button class="export-btn" onclick="exportLogs()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          EXPORT
        </button>
      </div>
      <table class="logs-table">
        <thead><tr>
          <th>TIMESTAMP</th><th>LEVEL</th><th>SOURCE</th><th>MESSAGE</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>`;
}

function exportLogs() {
  const header = "TIMESTAMP,LEVEL,SOURCE,MESSAGE\n";
  const csv = header + logsData.map(l =>
    `"${l.timestamp}","${l.level}","${l.source}","${l.message}"`
  ).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "system_event_logs.csv";
  a.click();
}

// ---- Start ----
init();