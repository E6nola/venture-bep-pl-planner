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
  let selectedScenarioIdx = "";
  let inspectedMonth = null;
  let lastModel = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.inputs) {
          return {
            activePreset: parsed.activePreset || "base",
            inputs: { ...PRESETS.base, ...parsed.inputs },
            savedScenarios: Array.isArray(parsed.savedScenarios) ? parsed.savedScenarios : []
          };
        }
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

  function fmtSignedCurrency(n) {
    const rounded = Math.round(n);
    const abs = Math.abs(rounded).toLocaleString("en-US");
    if (rounded > 0) return "+$" + abs;
    if (rounded < 0) return "\u2212$" + abs;
    return "$0";
  }

  function setDisplaySignedCurrency(el, n) {
    const rounded = Math.round(n);
    const abs = Math.abs(rounded).toLocaleString("en-US");
    el.textContent = "";
    if (rounded !== 0) {
      const signSpan = document.createElement("span");
      signSpan.className = "num-sign";
      signSpan.textContent = rounded > 0 ? "+" : "\u2212";
      el.appendChild(signSpan);
    }
    el.appendChild(document.createTextNode("$" + abs));
  }

  function fmtCompactCurrency(n) {
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 10000) return `${sign}$${Math.round(abs / 1000)}K`;
    if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}K`;
    return `${sign}$${Math.round(abs)}`;
  }

  function updateRangeFill(rangeEl) {
    if (!rangeEl) return;
    const min = Number(rangeEl.min) || 0;
    const max = Number(rangeEl.max) || 100;
    const val = Math.min(max, Math.max(min, Number(rangeEl.value) || 0));
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    rangeEl.style.setProperty("--fill-pct", `${pct.toFixed(1)}%`);
  }

  function syncInputsToDom() {
    const d = state.inputs;
    const pairs = [
      ["inp-price", "num-price", d.price],
      ["inp-cogs", "num-cogs", d.cogs],
      ["inp-opex", "num-opex", d.opex],
      ["inp-cac", "num-cac", d.cac],
      ["inp-churn", "num-churn", d.churn],
      ["inp-cash", "num-cash", d.cash]
    ];

    pairs.forEach(([rangeId, numId, value]) => {
      const rangeEl = document.getElementById(rangeId);
      const numEl = document.getElementById(numId);
      rangeEl.value = value;
      numEl.value = value;
      updateRangeFill(rangeEl);
    });

    document.getElementById("num-start-cust").value = d.startCustomers;
    document.getElementById("num-new-cust").value = d.newCustM1;
    document.getElementById("num-growth").value = d.addsGrowthPct;

    document.querySelectorAll(".preset-btn").forEach(btn => {
      const isActive = btn.dataset.preset === state.activePreset;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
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

    let totalRevenue = 0;
    let totalVarCogs = 0;
    let totalGrossProfit = 0;
    let totalOpexPlusCac = 0;
    let totalCost = 0;
    let totalNetPl = 0;
    let totalNewCust = 0;
    let totalChurned = 0;
    const totalFixedOpex = d.opex * 12;

    for (let m = 1; m <= 12; m++) {
      const newCust = Math.round(d.newCustM1 * Math.pow(1 + d.addsGrowthPct / 100, m - 1));
      const churned = Math.round(activeCust * (d.churn / 100));
      const endCust = Math.max(0, activeCust + newCust - churned);
      const avgCust = (activeCust + endCust) / 2;

      const revenue = avgCust * d.price;
      const varCogs = avgCust * d.cogs;
      const grossProfit = revenue - varCogs;
      const cacSpend = newCust * d.cac;
      const monthTotalCost = varCogs + d.opex + cacSpend;
      const netPl = revenue - monthTotalCost;
      cash += netPl;

      if (bepMonthIdx === -1 && netPl >= 0) {
        bepMonthIdx = m;
      }
      if (runwayZeroMonth === -1 && cash <= 0) {
        runwayZeroMonth = m;
      }

      totalRevenue += revenue;
      totalVarCogs += varCogs;
      totalGrossProfit += grossProfit;
      totalOpexPlusCac += d.opex + cacSpend;
      totalCost += monthTotalCost;
      totalNetPl += netPl;
      totalNewCust += newCust;
      totalChurned += churned;

      months.push({
        month: m,
        label: `M${m}`,
        indexStr: String(m).padStart(2, "0"),
        endCust,
        newCust,
        churned,
        revenue,
        varCogs,
        grossProfit,
        opexPlusCac: d.opex + cacSpend,
        totalCost: monthTotalCost,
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
        const avgBurn = Math.abs(totalNetPl / 12);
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
      runwayZeroMonth,
      runwayLabel,
      runwaySub,
      totals: {
        revenue: totalRevenue,
        varCogs: totalVarCogs,
        fixedOpex: totalFixedOpex,
        grossProfit: totalGrossProfit,
        opexPlusCac: totalOpexPlusCac,
        totalCost,
        netPl: totalNetPl,
        newCust: totalNewCust,
        churned: totalChurned,
        endingCash: months[11].endingCash,
        endCust: months[11].endCust
      }
    };
  }

  function renderValidationAlert(model) {
    const alertBox = document.getElementById("model-alert");
    const alertCopy = document.getElementById("model-alert-copy");
    const d = state.inputs;

    if (model.unitCM <= 0) {
      alertBox.hidden = false;
      alertCopy.innerHTML = `<strong>Negative or Zero Unit Contribution:</strong> Unit Price (${fmtCurrency(d.price)}) must exceed Variable COGS (${fmtCurrency(d.cogs)}) to compute a finite break-even volume. Raise Unit Price or reduce Variable COGS.`;
      return;
    }

    if (model.runwayZeroMonth !== -1) {
      alertBox.hidden = false;
      alertCopy.innerHTML = `<strong>Cash Runway Deficit in Month ${model.runwayZeroMonth}:</strong> Ending cash falls to ${fmtCurrency(model.months[model.runwayZeroMonth - 1].endingCash)}. Increase Starting Cash, trim Fixed Opex, or improve unit margin.`;
      return;
    }

    alertBox.hidden = true;
    alertCopy.textContent = "";
  }

  function renderBroadsheetKPIs(model) {
    const bepUnitsEl = document.getElementById("kpi-bep-units");
    bepUnitsEl.textContent = Number.isFinite(model.bepUnits)
      ? model.bepUnits.toLocaleString("en-US")
      : "N/A";

    document.getElementById("kpi-bep-units-sub").textContent = Number.isFinite(model.bepUnits)
      ? `At ${fmtCurrency(model.unitCM)} unit contribution margin`
      : "Price must exceed Variable COGS";

    document.getElementById("kpi-cm-pct").textContent = `${model.cmPct.toFixed(1)}%`;

    document.getElementById("kpi-bep-rev").textContent = Number.isFinite(model.bepRevenue)
      ? fmtCurrency(model.bepRevenue)
      : "N/A";

    document.getElementById("kpi-cm-sub").textContent = `${fmtCurrency(model.unitCM)} / unit margin`;

    document.getElementById("kpi-ltv-cac").textContent = `${model.ltvCac.toFixed(1)}x`;
    document.getElementById("kpi-ltv-sub").textContent = Number.isFinite(model.paybackMonths)
      ? `Payback: ${model.paybackMonths.toFixed(1)} mo`
      : "Payback: N/A";

    const y1NetEl = document.getElementById("kpi-y1-net");
    setDisplaySignedCurrency(y1NetEl, model.totals.netPl);
    y1NetEl.classList.toggle("is-negative", model.totals.netPl < 0);

    document.getElementById("kpi-y1-sub").textContent = model.bepMonthIdx !== -1
      ? `Operating BEP in M${model.bepMonthIdx}`
      : "Pre-BEP over 12 months";
  }

  function renderProportionalTape(model) {
    const cogsVal = Math.max(0, model.totals.varCogs);
    const fixedVal = Math.max(0, model.totals.fixedOpex);
    const marginVal = Math.max(0, model.totals.grossProfit);
    const pool = Math.max(1, cogsVal + fixedVal + marginVal);

    const cogsPct = (cogsVal / pool) * 100;
    const fixedPct = (fixedVal / pool) * 100;
    const marginPct = Math.max(0, 100 - cogsPct - fixedPct);

    const segments = [
      { id: "tape-cogs", pctId: "tape-cogs-pct", readoutId: "readout-cogs", val: cogsVal, pct: cogsPct },
      { id: "tape-fixed", pctId: "tape-fixed-pct", readoutId: "readout-fixed", val: fixedVal, pct: fixedPct },
      { id: "tape-margin", pctId: "tape-margin-pct", readoutId: "readout-margin", val: marginVal, pct: marginPct }
    ];

    segments.forEach(seg => {
      const el = document.getElementById(seg.id);
      el.style.flexBasis = `${seg.pct.toFixed(2)}%`;
      el.classList.toggle("is-narrow", seg.pct < 19);
      el.classList.toggle("is-tiny", seg.pct < 8);
      document.getElementById(seg.pctId).textContent = `${Math.round(seg.pct)}%`;
      document.getElementById(seg.readoutId).textContent = `${fmtCompactCurrency(seg.val)} (${seg.pct.toFixed(1)}%)`;
    });

    const tapeEl = document.getElementById("unit-econ-tape");
    tapeEl.setAttribute(
      "aria-label",
      `12-month composition: Variable COGS ${cogsPct.toFixed(1)} percent, Fixed Overhead ${fixedPct.toFixed(1)} percent, Contribution Margin ${marginPct.toFixed(1)} percent`
    );
  }

  function renderSettlementDrawer(model) {
    const t = model.totals;
    document.getElementById("sum-y1-rev").textContent = fmtCurrency(t.revenue);
    document.getElementById("sum-y1-cost").textContent = fmtCurrency(t.totalCost);

    const cashEl = document.getElementById("sum-m12-cash");
    cashEl.textContent = fmtCurrency(t.endingCash);
    cashEl.classList.toggle("is-risk", t.endingCash < 0);

    const runwayEl = document.getElementById("kpi-runway");
    runwayEl.textContent = model.runwayLabel;
    runwayEl.classList.toggle("is-risk", model.runwayZeroMonth !== -1);
    document.getElementById("kpi-runway-sub").textContent = model.runwaySub;

    setDisplaySignedCurrency(document.getElementById("sum-y1-net"), t.netPl);

    const noteEl = document.getElementById("sum-y1-note");
    if (t.netPl >= 0) {
      noteEl.textContent = "Cumulative 12-month operating surplus";
      noteEl.classList.remove("is-risk");
    } else {
      noteEl.textContent = "Cumulative 12-month investment burn";
      noteEl.classList.add("is-risk");
    }

    const badgeEl = document.getElementById("settlement-bep-status");
    if (model.bepMonthIdx !== -1) {
      badgeEl.innerHTML = `<span class="status-dot-solar" aria-hidden="true"></span><span>BEP M${model.bepMonthIdx}</span>`;
    } else {
      badgeEl.innerHTML = `<span class="status-dot-risk" aria-hidden="true"></span><span>PRE-BEP</span>`;
    }
  }

  function updateChartTelemetry(model, monthIndex) {
    const bar = document.getElementById("chart-telemetry");
    const m = model.months[monthIndex];
    if (!m) return;

    const netCls = m.netPl < 0 ? "telemetry-neg" : "";
    const cashCls = m.endingCash < 0 ? "telemetry-neg" : "";
    const bepTag = m.month === model.bepMonthIdx ? " [BEP]" : "";

    bar.innerHTML = `
      <span><strong>${m.label}${bepTag}</strong> · ${m.endCust.toLocaleString("en-US")} active customers (+${m.newCust} / -${m.churned})</span>
      <span>Rev <strong>${fmtCurrency(m.revenue)}</strong> · Cost <strong>${fmtCurrency(m.totalCost)}</strong> · Net <span class="${netCls}">${fmtSignedCurrency(m.netPl)}</span> · Cash <span class="${cashCls}">${fmtCurrency(m.endingCash)}</span></span>
    `;
  }

  function renderBepChart(model) {
    const container = document.getElementById("bep-svg-chart");
    const callout = document.getElementById("bep-callout-text");
    const months = model.months;

    const defaultInspect = model.bepMonthIdx !== -1 ? model.bepMonthIdx - 1 : 11;
    if (inspectedMonth === null || inspectedMonth < 0 || inspectedMonth > 11) {
      inspectedMonth = defaultInspect;
    }

    const width = 820;
    const height = 228;
    const pad = { top: 24, right: 24, bottom: 30, left: 68 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxVal = Math.max(
      1000,
      ...months.map(m => Math.max(m.revenue, m.totalCost))
    ) * 1.14;

    const xFor = i => pad.left + (i / 11) * plotW;
    const yFor = v => pad.top + plotH - (Math.max(0, v) / maxVal) * plotH;

    let gridSvg = "";
    for (let step = 0; step <= 4; step++) {
      const val = (maxVal / 4) * step;
      const y = yFor(val);
      const stroke = step === 0 ? "#1D1D1F" : "#E8E8EC";
      const dash = step === 0 ? "" : 'stroke-dasharray="2 3"';
      gridSvg += `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}" stroke="${stroke}" stroke-width="${step === 0 ? 1.25 : 1}" ${dash}/>
        <text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" font-family="Plus Jakarta Sans, system-ui, sans-serif" fill="#6E6E73">${fmtCompactCurrency(val)}</text>
      `;
    }

    const revPts = months.map((m, i) => `${xFor(i).toFixed(1)},${yFor(m.revenue).toFixed(1)}`).join(" ");
    const costPts = months.map((m, i) => `${xFor(i).toFixed(1)},${yFor(m.totalCost).toFixed(1)}`).join(" ");

    let xLabels = "";
    months.forEach((m, i) => {
      const isInspected = i === inspectedMonth;
      const isBep = m.month === model.bepMonthIdx;
      const labelColor = isInspected || isBep ? "#1D1D1F" : "#6E6E73";
      const labelWeight = isInspected || isBep ? "600" : "400";
      xLabels += `<text x="${xFor(i).toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="11" font-weight="${labelWeight}" font-family="Plus Jakarta Sans, system-ui, sans-serif" fill="${labelColor}">${m.label}</text>`;
    });

    let inspectGuide = "";
    const ix = xFor(inspectedMonth);
    inspectGuide = `<line x1="${ix.toFixed(1)}" y1="${pad.top}" x2="${ix.toFixed(1)}" y2="${pad.top + plotH}" stroke="#1D1D1F" stroke-opacity="0.24" stroke-width="1"/>`;

    let bepMarker = "";
    if (model.bepMonthIdx !== -1) {
      const idx = model.bepMonthIdx - 1;
      const m = months[idx];
      const cx = xFor(idx);
      const cy = yFor(m.revenue);
      const tagW = 104;
      const tagH = 22;
      const placeLeft = cx + tagW + 14 > width - pad.right;
      const tagX = placeLeft ? cx - tagW - 10 : cx + 10;
      const tagY = Math.max(pad.top + 2, Math.min(pad.top + plotH - tagH - 4, cy - 28));

      bepMarker = `
        <line x1="${cx.toFixed(1)}" y1="${pad.top}" x2="${cx.toFixed(1)}" y2="${pad.top + plotH}" stroke="#1D1D1F" stroke-width="1.25" stroke-dasharray="4 3"/>
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="#1D1D1F" stroke="#1D1D1F" stroke-width="2"/>
        <rect x="${tagX.toFixed(1)}" y="${tagY.toFixed(1)}" width="${tagW}" height="${tagH}" rx="6" fill="#1D1D1F" stroke="#1D1D1F" stroke-width="1"/>
        <text x="${(tagX + tagW / 2).toFixed(1)}" y="${(tagY + 14.5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="600" letter-spacing="0.08em" font-family="Plus Jakarta Sans, system-ui, sans-serif" fill="#FFFFFF">BEP: MONTH ${model.bepMonthIdx}</text>
      `;
      callout.textContent = `Operating Break-Even crossed in Month ${model.bepMonthIdx} at ${fmtCurrency(m.revenue)}/mo revenue (${m.endCust.toLocaleString("en-US")} active customers).`;
    } else {
      callout.textContent = "Break-even not crossed within the 12-month horizon under current assumptions.";
    }

    const colStep = plotW / 11;
    const hitCols = months.map((m, i) => {
      const hx = Math.max(pad.left, xFor(i) - colStep / 2);
      const hw = i === 0 || i === 11 ? colStep / 2 : colStep;
      return `<rect class="chart-hit-col" data-month-idx="${i}" x="${hx.toFixed(1)}" y="${pad.top}" width="${hw.toFixed(1)}" height="${plotH}" fill="transparent"/>`;
    }).join("");

    const ariaSummary = model.bepMonthIdx !== -1
      ? `12-Month Revenue versus Total Cost chart. Operating break-even reached in Month ${model.bepMonthIdx}. Month 12 revenue is ${fmtCurrency(months[11].revenue)} against ${fmtCurrency(months[11].totalCost)} total cost.`
      : `12-Month Revenue versus Total Cost chart. Break-even not reached within 12 months. Month 12 revenue is ${fmtCurrency(months[11].revenue)} against ${fmtCurrency(months[11].totalCost)} total cost.`;

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${ariaSummary}">
        ${gridSvg}
        ${inspectGuide}
        <polyline fill="none" stroke="#6E6E73" stroke-width="2" stroke-dasharray="6 4" points="${costPts}"/>
        <polyline fill="none" stroke="#1D1D1F" stroke-width="2.5" points="${revPts}"/>
        ${months.map((m, i) => `
          <circle cx="${xFor(i).toFixed(1)}" cy="${yFor(m.totalCost).toFixed(1)}" r="3.5" fill="#F5F5F7" stroke="#6E6E73" stroke-width="1.5"/>
          <rect x="${(xFor(i) - 3).toFixed(1)}" y="${(yFor(m.revenue) - 3).toFixed(1)}" width="6" height="6" fill="#1D1D1F"/>
        `).join("")}
        ${bepMarker}
        ${xLabels}
        ${hitCols}
      </svg>
    `;

    container.querySelectorAll(".chart-hit-col").forEach(rect => {
      const idx = Number(rect.dataset.monthIdx);
      const activate = () => {
        if (inspectedMonth !== idx) {
          inspectedMonth = idx;
          renderBepChart(lastModel);
        }
      };
      rect.addEventListener("mouseenter", activate);
      rect.addEventListener("click", activate);
    });

    updateChartTelemetry(model, inspectedMonth);
  }

  function renderTableAndBrief(model) {
    const tbody = document.getElementById("pl-tbody");
    tbody.innerHTML = model.months.map(m => {
      const isBep = m.month === model.bepMonthIdx;
      const plCls = m.netPl >= 0 ? "val-pos" : "val-neg";
      const cashCls = m.endingCash >= 0 ? "" : "val-neg";
      const bepBadge = isBep
        ? '<span class="bep-dot" aria-hidden="true"></span><span class="bep-tag">BEP</span>'
        : "";
      return `
        <tr class="${isBep ? "bep-row" : ""}">
          <td>
            <span class="row-month-cell">
              <span class="row-index">${m.indexStr}</span>
              <span class="row-label">${m.label}</span>
              ${bepBadge}
            </span>
          </td>
          <td>${m.endCust.toLocaleString("en-US")}</td>
          <td>+${m.newCust} / -${m.churned}</td>
          <td>${fmtCurrency(m.revenue)}</td>
          <td>${fmtCurrency(m.varCogs)}</td>
          <td>${fmtCurrency(m.grossProfit)}</td>
          <td>${fmtCurrency(m.opexPlusCac)}</td>
          <td class="${plCls}">${fmtSignedCurrency(m.netPl)}</td>
          <td class="${cashCls}">${fmtCurrency(m.endingCash)}</td>
        </tr>
      `;
    }).join("");

    const t = model.totals;
    const tfoot = document.getElementById("pl-tfoot");
    const totalPlCls = t.netPl >= 0 ? "val-pos" : "val-neg";
    const totalCashCls = t.endingCash >= 0 ? "" : "val-neg";
    tfoot.innerHTML = `
      <tr>
        <td>12-Month Total</td>
        <td>${t.endCust.toLocaleString("en-US")}</td>
        <td>+${t.newCust} / -${t.churned}</td>
        <td>${fmtCurrency(t.revenue)}</td>
        <td>${fmtCurrency(t.varCogs)}</td>
        <td>${fmtCurrency(t.grossProfit)}</td>
        <td>${fmtCurrency(t.opexPlusCac)}</td>
        <td class="${totalPlCls}">${fmtSignedCurrency(t.netPl)}</td>
        <td class="${totalCashCls}">${fmtCurrency(t.endingCash)}</td>
      </tr>
    `;

    const d = state.inputs;
    const m12 = model.months[11];
    const presetLabel = PRESETS[state.activePreset]?.label || "Custom";
    document.getElementById("brief-scenario-tag").textContent = `${presetLabel} Scenario`;
    document.getElementById("brief-narrative").textContent =
      `Under the ${presetLabel} plan at ${fmtCurrency(d.price)} ARPU and ${model.cmPct.toFixed(1)}% contribution margin, the venture requires ${Number.isFinite(model.bepUnits) ? model.bepUnits.toLocaleString("en-US") : "N/A"} active customers (${Number.isFinite(model.bepRevenue) ? fmtCurrency(model.bepRevenue) : "N/A"}/mo) to cover ${fmtCurrency(d.opex)} fixed Opex. ` +
      `LTV/CAC stands at ${model.ltvCac.toFixed(1)}x with ${Number.isFinite(model.paybackMonths) ? model.paybackMonths.toFixed(1) : "N/A"}-month CAC payback. By Month 12, active customers reach ${m12.endCust.toLocaleString("en-US")}, generating ${fmtCurrency(m12.revenue)}/mo revenue and ${fmtCurrency(m12.endingCash)} ending cash.`;

    document.getElementById("snap-price").textContent = `${fmtCurrency(d.price)} / mo`;
    document.getElementById("snap-cogs").textContent = `${fmtCurrency(d.cogs)} / mo`;
    document.getElementById("snap-opex").textContent = fmtCurrency(d.opex);
    document.getElementById("snap-cac").textContent = fmtCurrency(d.cac);
    document.getElementById("snap-churn").textContent = `${Number(d.churn).toFixed(1)}%`;
    document.getElementById("snap-m12-cust").textContent = m12.endCust.toLocaleString("en-US");
  }

  function renderSavedScenarios(statusMsg) {
    const sel = document.getElementById("saved-scenarios-select");
    const delBtn = document.getElementById("btn-delete-scenario");
    const statusEl = document.getElementById("scenario-status");
    const list = state.savedScenarios || [];

    sel.textContent = "";
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = `Saved Scenarios (${list.length})`;
    sel.appendChild(defaultOpt);

    list.forEach((s, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = s.name;
      sel.appendChild(opt);
    });

    if (selectedScenarioIdx !== "" && list[Number(selectedScenarioIdx)]) {
      sel.value = String(selectedScenarioIdx);
      delBtn.disabled = false;
    } else {
      selectedScenarioIdx = "";
      sel.value = "";
      delBtn.disabled = true;
    }

    if (statusMsg) {
      statusEl.textContent = statusMsg;
    } else if (list.length === 0) {
      statusEl.textContent = "No custom snapshots yet";
    } else if (selectedScenarioIdx === "") {
      statusEl.textContent = `${list.length} saved in browser`;
    }
  }

  function renderAll(statusMsg) {
    syncInputsToDom();
    const model = calculateModel();
    lastModel = model;
    renderValidationAlert(model);
    renderBroadsheetKPIs(model);
    renderProportionalTape(model);
    renderSettlementDrawer(model);
    renderBepChart(model);
    renderTableAndBrief(model);
    renderSavedScenarios(statusMsg);
  }

  function bindPairedInput(rangeId, numId, field) {
    const rangeEl = document.getElementById(rangeId);
    const numEl = document.getElementById(numId);
    const update = val => {
      const parsed = Number(val);
      if (Number.isNaN(parsed)) return;
      state.inputs[field] = parsed;
      state.activePreset = "custom";
      selectedScenarioIdx = "";
      inspectedMonth = null;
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
      selectedScenarioIdx = "";
      inspectedMonth = null;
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
      selectedScenarioIdx = "";
      inspectedMonth = null;
      saveState();
      renderAll(`Loaded ${PRESETS[key].label} preset.`);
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
    selectedScenarioIdx = "0";
    nameInput.value = "";
    saveState();
    renderAll(`Saved "${name}" to local storage.`);
  });

  document.getElementById("saved-scenarios-select").addEventListener("change", e => {
    const idx = e.target.value;
    selectedScenarioIdx = idx;
    if (idx === "") {
      renderSavedScenarios();
      return;
    }
    const saved = state.savedScenarios[Number(idx)];
    if (!saved) return;
    state.activePreset = saved.activePreset || "custom";
    state.inputs = { ...PRESETS.base, ...saved.inputs };
    inspectedMonth = null;
    saveState();
    renderAll(`Loaded snapshot "${saved.name}".`);
  });

  document.getElementById("btn-delete-scenario").addEventListener("click", () => {
    if (selectedScenarioIdx === "") return;
    const idx = Number(selectedScenarioIdx);
    const target = state.savedScenarios[idx];
    if (!target) return;
    state.savedScenarios.splice(idx, 1);
    selectedScenarioIdx = "";
    saveState();
    renderAll(`Removed snapshot "${target.name}".`);
  });

  document.getElementById("btn-reset").addEventListener("click", () => {
    state = getDefaultState();
    selectedScenarioIdx = "";
    inspectedMonth = null;
    saveState();
    renderAll("Model reset to Base assumptions.");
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
