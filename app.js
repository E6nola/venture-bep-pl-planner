(() => {
  const STORAGE_KEY = "venture_bep_state_v1";

  const PRESETS = {
    conservative: {
      label: "Conservative",
      price: 59,
      cogs: 16,
      opex: 19500,
      cac: 145,
      churn: 4.5,
      cash: 140000,
      startCustomers: 95,
      newCustM1: 22,
      addsGrowthPct: 6
    },
    base: {
      label: "Base",
      price: 65,
      cogs: 15,
      opex: 18000,
      cac: 120,
      churn: 3.5,
      cash: 160000,
      startCustomers: 120,
      newCustM1: 32,
      addsGrowthPct: 12
    },
    aggressive: {
      label: "Aggressive",
      price: 75,
      cogs: 14,
      opex: 22000,
      cac: 110,
      churn: 2.5,
      cash: 220000,
      startCustomers: 150,
      newCustM1: 48,
      addsGrowthPct: 18
    }
  };

  function getDefaultState() {
    return {
      activePreset: "base",
      inputs: { ...PRESETS.base },
      savedScenarios: []
    };
  }

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.inputs) return parsed;
      }
    } catch (_) {}
    return getDefaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function fmtCurrency(n) {
    const abs = Math.abs(Math.round(n));
    const s = "$" + abs.toLocaleString("en-US");
    return n < 0 ? "-" + s : s;
  }

  function syncInputsToDom() {
    const d = state.inputs;
    document.getElementById("inp-price").value = d.price;
    document.getElementById("num-price").value = d.price;
    document.getElementById("inp-cogs").value = d.cogs;
    document.getElementById("num-cogs").value = d.cogs;
    document.getElementById("inp-opex").value = d.opex;
    document.getElementById("num-opex").value = d.opex;
    document.getElementById("inp-cac").value = d.cac;
    document.getElementById("num-cac").value = d.cac;
    document.getElementById("inp-churn").value = d.churn;
    document.getElementById("num-churn").value = d.churn;
    document.getElementById("inp-cash").value = d.cash;
    document.getElementById("num-cash").value = d.cash;
    document.getElementById("num-start-cust").value = d.startCustomers;
    document.getElementById("num-new-cust").value = d.newCustM1;
    document.getElementById("num-growth").value = d.addsGrowthPct;

    document.querySelectorAll(".preset-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.preset === state.activePreset);
    });
  }

  function calculateModel() {
    const d = state.inputs;
    const unitCM = d.price - d.cogs;
    const cmPct = d.price > 0 ? (unitCM / d.price) * 100 : 0;
    const bepUnits = unitCM > 0 ? Math.ceil(d.opex / unitCM) : Infinity;
    const bepRevenue = Number.isFinite(bepUnits) ? bepUnits * d.price : Infinity;

    const churnRate = Math.max(0.001, d.churn / 100);
    const ltv = unitCM > 0 ? unitCM / churnRate : 0;
    const ltvCac = d.cac > 0 ? ltv / d.cac : 0;
    const paybackMonths = unitCM > 0 ? d.cac / unitCM : Infinity;

    const months = [];
    let activeCust = d.startCustomers;
    let cash = d.cash;
    let bepMonthIdx = -1;
    let runwayZeroMonth = -1;

    for (let m = 1; m <= 12; m++) {
      const newCust = Math.round(d.newCustM1 * Math.pow(1 + d.addsGrowthPct / 100, m - 1));
      const churned = Math.round(activeCust * (d.churn / 100));
      const endCust = Math.max(0, activeCust + newCust - churned);
      const avgCust = (activeCust + endCust) / 2;

      const revenue = avgCust * d.price;
      const varCogs = avgCust * d.cogs;
      const grossProfit = revenue - varCogs;
      const cacSpend = newCust * d.cac;
      const totalCost = varCogs + d.opex + cacSpend;
      const netPl = revenue - totalCost;
      cash += netPl;

      if (bepMonthIdx === -1 && netPl >= 0) {
        bepMonthIdx = m;
      }
      if (runwayZeroMonth === -1 && cash <= 0) {
        runwayZeroMonth = m;
      }

      months.push({
        month: m,
        label: `M${m}`,
        endCust,
        newCust,
        churned,
        revenue,
        varCogs,
        grossProfit,
        opexPlusCac: d.opex + cacSpend,
        totalCost,
        netPl,
        endingCash: cash
      });

      activeCust = endCust;
    }

    let runwayLabel = "Cash Positive";
    let runwaySub = bepMonthIdx !== -1 ? `Operating BEP reached in M${bepMonthIdx}` : "Cash stays positive over 12m";
    if (runwayZeroMonth !== -1) {
      runwayLabel = `${runwayZeroMonth} mo`;
      runwaySub = `Cash depletes in M${runwayZeroMonth}`;
    } else {
      const minNet = Math.min(...months.map(x => x.netPl));
      if (minNet < 0 && bepMonthIdx === -1) {
        const avgBurn = Math.abs(months.reduce((a, b) => a + b.netPl, 0) / 12);
        const estRunway = avgBurn > 0 ? Math.round(d.cash / avgBurn) : 99;
        runwayLabel = `${estRunway} mo`;
        runwaySub = "Based on 12m avg net burn";
      }
    }

    return {
      unitCM,
      cmPct,
      bepUnits,
      bepRevenue,
      ltv,
      ltvCac,
      paybackMonths,
      months,
      bepMonthIdx,
      runwayLabel,
      runwaySub
    };
  }

  function renderKPIs(model) {
    document.getElementById("kpi-bep-units").textContent = Number.isFinite(model.bepUnits)
      ? model.bepUnits.toLocaleString("en-US")
      : "N/A";
    document.getElementById("kpi-bep-units-sub").textContent = Number.isFinite(model.bepUnits)
      ? `At ${fmtCurrency(model.unitCM)} unit contribution`
      : "Price must exceed COGS";

    document.getElementById("kpi-bep-rev").textContent = Number.isFinite(model.bepRevenue)
      ? fmtCurrency(model.bepRevenue)
      : "N/A";

    document.getElementById("kpi-cm-pct").textContent = `${model.cmPct.toFixed(1)}%`;
    document.getElementById("kpi-cm-sub").textContent = `${fmtCurrency(model.unitCM)} / unit margin`;

    document.getElementById("kpi-ltv-cac").textContent = `${model.ltvCac.toFixed(1)}x`;
    document.getElementById("kpi-ltv-sub").textContent = Number.isFinite(model.paybackMonths)
      ? `Payback: ${model.paybackMonths.toFixed(1)} mo`
      : "Payback: N/A";

    document.getElementById("kpi-runway").textContent = model.runwayLabel;
    document.getElementById("kpi-runway-sub").textContent = model.runwaySub;
  }

  function renderBepChart(model) {
    const container = document.getElementById("bep-svg-chart");
    const callout = document.getElementById("bep-callout-text");
    const months = model.months;

    const width = 820;
    const height = 280;
    const pad = { top: 24, right: 28, bottom: 34, left: 66 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxVal = Math.max(
      1000,
      ...months.map(m => Math.max(m.revenue, m.totalCost))
    ) * 1.12;

    const xFor = i => pad.left + (i / 11) * plotW;
    const yFor = v => pad.top + plotH - (Math.max(0, v) / maxVal) * plotH;

    let gridSvg = "";
    for (let step = 0; step <= 4; step++) {
      const val = (maxVal / 4) * step;
      const y = yFor(val);
      gridSvg += `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}" stroke="#E2DDD5" stroke-dasharray="3 3"/>
        <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" font-family="ui-monospace, monospace" fill="#526375">${fmtCurrency(val)}</text>
      `;
    }

    const revPts = months.map((m, i) => `${xFor(i).toFixed(1)},${yFor(m.revenue).toFixed(1)}`).join(" ");
    const costPts = months.map((m, i) => `${xFor(i).toFixed(1)},${yFor(m.totalCost).toFixed(1)}`).join(" ");

    let xLabels = "";
    months.forEach((m, i) => {
      xLabels += `<text x="${xFor(i).toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="11" font-family="ui-monospace, monospace" fill="#526375">${m.label}</text>`;
    });

    let bepMarker = "";
    if (model.bepMonthIdx !== -1) {
      const idx = model.bepMonthIdx - 1;
      const m = months[idx];
      const cx = xFor(idx);
      const cy = yFor(m.revenue);
      bepMarker = `
        <line x1="${cx.toFixed(1)}" y1="${pad.top}" x2="${cx.toFixed(1)}" y2="${pad.top + plotH}" stroke="#0F766E" stroke-width="1.2" stroke-dasharray="4 3"/>
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5.5" fill="#0F766E" stroke="#FFFFFF" stroke-width="2"/>
        <rect x="${Math.min(width - 135, cx + 8).toFixed(1)}" y="${Math.max(pad.top, cy - 26).toFixed(1)}" width="118" height="22" rx="4" fill="#0F766E"/>
        <text x="${Math.min(width - 76, cx + 67).toFixed(1)}" y="${Math.max(pad.top + 15, cy - 11).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">BEP Reached: M${model.bepMonthIdx}</text>
      `;
      callout.textContent = `Operating Break-Even achieved in Month ${model.bepMonthIdx} at ${fmtCurrency(m.revenue)}/mo revenue (${m.endCust} active customers).`;
    } else {
      callout.textContent = "Break-even not yet crossed within the 12-month horizon under current assumptions.";
    }

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="12-Month Revenue versus Total Cost Break-Even Chart">
        ${gridSvg}
        <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" stroke="#CBD5E1" stroke-width="1.2"/>
        <polyline fill="none" stroke="#B45309" stroke-width="2.5" points="${costPts}"/>
        <polyline fill="none" stroke="#16587B" stroke-width="3" points="${revPts}"/>
        ${months.map((m, i) => `
          <circle cx="${xFor(i).toFixed(1)}" cy="${yFor(m.revenue).toFixed(1)}" r="3.2" fill="#16587B"/>
          <circle cx="${xFor(i).toFixed(1)}" cy="${yFor(m.totalCost).toFixed(1)}" r="2.8" fill="#B45309"/>
        `).join("")}
        ${bepMarker}
        ${xLabels}
      </svg>
    `;
  }

  function renderTableAndBrief(model) {
    const tbody = document.getElementById("pl-tbody");
    tbody.innerHTML = model.months.map(m => {
      const isBep = m.month === model.bepMonthIdx;
      const plCls = m.netPl >= 0 ? "val-pos" : "val-neg";
      const cashCls = m.endingCash >= 0 ? "" : "val-neg";
      return `
        <tr class="${isBep ? "bep-row" : ""}">
          <td><strong>${m.label}</strong>${isBep ? " (BEP)" : ""}</td>
          <td>${m.endCust.toLocaleString("en-US")}</td>
          <td>+${m.newCust} / -${m.churned}</td>
          <td>${fmtCurrency(m.revenue)}</td>
          <td>${fmtCurrency(m.varCogs)}</td>
          <td>${fmtCurrency(m.grossProfit)}</td>
          <td>${fmtCurrency(m.opexPlusCac)}</td>
          <td class="${plCls}">${fmtCurrency(m.netPl)}</td>
          <td class="${cashCls}">${fmtCurrency(m.endingCash)}</td>
        </tr>
      `;
    }).join("");

    const m12 = model.months[11];
    const presetLabel = PRESETS[state.activePreset]?.label || "Custom";
    document.getElementById("brief-scenario-tag").textContent = `${presetLabel} Scenario`;
    document.getElementById("brief-narrative").textContent =
      `Under the ${presetLabel} plan at ${fmtCurrency(state.inputs.price)} ARPU and ${model.cmPct.toFixed(1)}% contribution margin, the venture requires ${Number.isFinite(model.bepUnits) ? model.bepUnits : "N/A"} active customers (${Number.isFinite(model.bepRevenue) ? fmtCurrency(model.bepRevenue) : "N/A"}/mo) to cover ${fmtCurrency(state.inputs.opex)} fixed Opex. ` +
      `LTV/CAC stands at ${model.ltvCac.toFixed(1)}x with ${Number.isFinite(model.paybackMonths) ? model.paybackMonths.toFixed(1) : "N/A"}-month CAC payback. By Month 12, active customers reach ${m12.endCust.toLocaleString("en-US")} generating ${fmtCurrency(m12.revenue)}/mo revenue and ${fmtCurrency(m12.endingCash)} ending cash.`;
  }

  function renderSavedScenarios() {
    const sel = document.getElementById("saved-scenarios-select");
    const list = state.savedScenarios || [];
    sel.innerHTML = `<option value="">Saved Scenarios (${list.length})</option>` +
      list.map((s, idx) => `<option value="${idx}">${s.name}</option>`).join("");
  }

  function renderAll() {
    syncInputsToDom();
    const model = calculateModel();
    renderKPIs(model);
    renderBepChart(model);
    renderTableAndBrief(model);
    renderSavedScenarios();
  }

  function bindPairedInput(rangeId, numId, field) {
    const rangeEl = document.getElementById(rangeId);
    const numEl = document.getElementById(numId);
    const update = val => {
      const parsed = Number(val);
      if (Number.isNaN(parsed)) return;
      state.inputs[field] = parsed;
      state.activePreset = "custom";
      saveState();
      renderAll();
    };
    rangeEl.addEventListener("input", e => update(e.target.value));
    numEl.addEventListener("input", e => update(e.target.value));
  }

  bindPairedInput("inp-price", "num-price", "price");
  bindPairedInput("inp-cogs", "num-cogs", "cogs");
  bindPairedInput("inp-opex", "num-opex", "opex");
  bindPairedInput("inp-cac", "num-cac", "cac");
  bindPairedInput("inp-churn", "num-churn", "churn");
  bindPairedInput("inp-cash", "num-cash", "cash");

  ["num-start-cust", "num-new-cust", "num-growth"].forEach(id => {
    const map = {
      "num-start-cust": "startCustomers",
      "num-new-cust": "newCustM1",
      "num-growth": "addsGrowthPct"
    };
    document.getElementById(id).addEventListener("input", e => {
      const val = Number(e.target.value);
      if (Number.isNaN(val)) return;
      state.inputs[map[id]] = val;
      state.activePreset = "custom";
      saveState();
      renderAll();
    });
  });

  document.querySelectorAll(".preset-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.preset;
      if (!PRESETS[key]) return;
      state.activePreset = key;
      state.inputs = { ...PRESETS[key] };
      saveState();
      renderAll();
    });
  });

  document.getElementById("btn-save-scenario").addEventListener("click", () => {
    const nameInput = document.getElementById("scenario-name");
    const name = nameInput.value.trim() || `Scenario ${(state.savedScenarios?.length || 0) + 1}`;
    state.savedScenarios = state.savedScenarios || [];
    state.savedScenarios.unshift({
      name,
      activePreset: state.activePreset,
      inputs: { ...state.inputs }
    });
    nameInput.value = "";
    saveState();
    renderAll();
  });

  document.getElementById("saved-scenarios-select").addEventListener("change", e => {
    const idx = e.target.value;
    if (idx === "") return;
    const saved = state.savedScenarios[Number(idx)];
    if (!saved) return;
    state.activePreset = saved.activePreset || "custom";
    state.inputs = { ...saved.inputs };
    saveState();
    renderAll();
  });

  document.getElementById("btn-reset").addEventListener("click", () => {
    state = getDefaultState();
    saveState();
    renderAll();
  });

  document.getElementById("btn-print-brief").addEventListener("click", () => {
    window.print();
  });

  document.getElementById("btn-export-csv").addEventListener("click", () => {
    const model = calculateModel();
    const headers = ["Month", "ActiveCustomers", "NewAdds", "Churned", "Revenue", "VariableCOGS", "GrossProfit", "OpexPlusCAC", "NetPL", "EndingCash"];
    const rows = model.months.map(m => [
      m.label, m.endCust, m.newCust, m.churned,
      Math.round(m.revenue), Math.round(m.varCogs), Math.round(m.grossProfit),
      Math.round(m.opexPlusCac), Math.round(m.netPl), Math.round(m.endingCash)
    ].join(","));
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "venture-12month-pl.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  renderAll();
})();
