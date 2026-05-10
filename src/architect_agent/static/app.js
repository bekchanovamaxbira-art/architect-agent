(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const goal = $("#goal");
  const planPanel = $("#plan-panel");
  const reportPanel = $("#report-panel");
  const planMeta = $("#plan-meta");
  const planSummary = $("#plan-summary");
  const successList = $("#success-list");
  const riskList = $("#risk-list");
  const agentsBody = $("#agents-body");
  const reportMeta = $("#report-meta");
  const finalSummary = $("#final-summary");
  const resultsOutput = $("#results-output");
  const healthDot = $("#health-dot");
  const healthText = $("#health-text");
  const modelArchitect = $("#model-architect");
  const modelWorker = $("#model-worker");

  const btnPlan = $("#btn-plan");
  const btnRun = $("#btn-run");
  const btnDemo = $("#btn-demo");

  let busy = false;

  async function loadHealth() {
    try {
      const r = await fetch("/api/health");
      const j = await r.json();
      modelArchitect.textContent = j.architect_model;
      modelWorker.textContent = j.worker_model;
      if (j.has_api_key) {
        healthDot.className = "dot dot-ok";
        healthText.textContent = "API key tayyor";
      } else {
        healthDot.className = "dot dot-warn";
        healthText.textContent = "API key yo'q — faqat demo";
      }
    } catch (e) {
      healthDot.className = "dot dot-err";
      healthText.textContent = "ulanishda xato";
    }
  }

  function setBusy(on) {
    busy = on;
    btnPlan.disabled = on;
    btnRun.disabled = on;
    btnDemo.disabled = on;
  }

  function clearAll() {
    planPanel.hidden = true;
    reportPanel.hidden = true;
    planSummary.textContent = "";
    successList.innerHTML = "";
    riskList.innerHTML = "";
    agentsBody.innerHTML = "";
    finalSummary.textContent = "";
    resultsOutput.innerHTML = "";
    document.querySelectorAll(".error-banner").forEach((n) => n.remove());
  }

  function showError(msg) {
    const banner = document.createElement("div");
    banner.className = "error-banner";
    banner.textContent = msg;
    planPanel.before(banner);
    planPanel.hidden = true;
    reportPanel.hidden = true;
  }

  function statusPill(status) {
    return `<span class="status-pill status-${status}">${status}</span>`;
  }

  function renderPlan(plan) {
    planPanel.hidden = false;
    planMeta.textContent = `${plan.agents.length} agent · model: ${plan.architect_model || "—"}`;
    planSummary.textContent = plan.summary;

    successList.innerHTML = "";
    (plan.success_criteria || []).forEach((s) => {
      const li = document.createElement("li");
      li.textContent = s;
      successList.appendChild(li);
    });

    riskList.innerHTML = "";
    (plan.risks || []).forEach((s) => {
      const li = document.createElement("li");
      li.textContent = s;
      riskList.appendChild(li);
    });

    agentsBody.innerHTML = "";
    plan.agents.forEach((a) => {
      const tr = document.createElement("tr");
      tr.dataset.agentId = a.id;
      tr.innerHTML = `
        <td class="id-cell">${a.id}</td>
        <td>${a.role}</td>
        <td class="status-cell">${statusPill("pending")}</td>
        <td>${escape(a.objective)}</td>
        <td class="deps-cell">${(a.depends_on || []).join(", ") || "—"}</td>
      `;
      agentsBody.appendChild(tr);
    });
  }

  function updateAgentStatus(result) {
    const tr = agentsBody.querySelector(`tr[data-agent-id="${result.agent_id}"]`);
    if (!tr) return;
    tr.querySelector(".status-cell").innerHTML = statusPill(result.status);
  }

  function renderReport(report) {
    reportPanel.hidden = false;
    reportMeta.textContent = `${report.results.filter((r) => r.status === "succeeded").length}/${report.results.length} succeeded · mode: ${report.mode}`;
    finalSummary.textContent = report.final_summary || "(empty synthesis)";

    resultsOutput.innerHTML = "";
    report.results.forEach((r) => {
      const card = document.createElement("div");
      card.className = "result-card";
      card.innerHTML = `
        <div class="head">
          <span class="id">${r.agent_id}</span>
          ${statusPill(r.status)}
        </div>
        <pre>${escape(r.output || r.error || "")}</pre>
      `;
      resultsOutput.appendChild(card);
    });

    // also reflect final statuses in the agents table
    report.results.forEach((r) => updateAgentStatus(r));
  }

  function escape(text) {
    const div = document.createElement("div");
    div.textContent = String(text || "");
    return div.innerHTML;
  }

  async function callPlan() {
    if (!goal.value.trim()) {
      showError("Avval maqsadni yozing.");
      return;
    }
    clearAll();
    setBusy(true);
    try {
      const r = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: goal.value.trim() }),
      });
      if (!r.ok) {
        const text = await r.text();
        showError(`Plan failed (${r.status}): ${text}`);
        return;
      }
      const plan = await r.json();
      renderPlan(plan);
    } catch (e) {
      showError(`Network error: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function callRun() {
    if (!goal.value.trim()) {
      showError("Avval maqsadni yozing.");
      return;
    }
    clearAll();
    setBusy(true);
    try {
      // Use SSE for live progress.
      const resp = await fetch("/api/run/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: goal.value.trim() }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        showError(`Run failed (${resp.status}): ${text}`);
        return;
      }
      await streamSSE(resp);
    } catch (e) {
      showError(`Network error: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function streamSSE(resp) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf("\n\n")) !== -1) {
        const chunk = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        handleSSEChunk(chunk);
      }
    }
  }

  function handleSSEChunk(chunk) {
    const lines = chunk.split("\n");
    let event = "message";
    let dataStr = "";
    for (const line of lines) {
      if (line.startsWith("event: ")) event = line.slice(7).trim();
      else if (line.startsWith("data: ")) dataStr += line.slice(6);
    }
    if (!dataStr) return;
    let data;
    try {
      data = JSON.parse(dataStr);
    } catch {
      return;
    }
    if (event === "plan") renderPlan(data);
    else if (event === "agent") updateAgentStatus(data);
    else if (event === "report") renderReport(data);
    else if (event === "error") showError(data.message || "Unknown error.");
  }

  async function callDemo() {
    clearAll();
    setBusy(true);
    try {
      const r = await fetch("/api/demo");
      const j = await r.json();
      renderPlan(j.plan);
      renderReport(j.report);
    } catch (e) {
      showError(`Network error: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  btnPlan.addEventListener("click", callPlan);
  btnRun.addEventListener("click", callRun);
  btnDemo.addEventListener("click", callDemo);

  loadHealth();
})();
