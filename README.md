# Digital Venture BEP, Unit Economics & 12-Month P&L Planner

![venture-bep-pl-planner preview](assets/preview.png)


**Live Demo:** [https://e6nola.github.io/venture-bep-pl-planner/](https://e6nola.github.io/venture-bep-pl-planner/)

An interactive financial modeling broadsheet for digital ventures and SaaS startups, featuring live Break-Even Point (BEP) curve plotting, unit economics composition analysis, LTV/CAC sensitivity, cash runway tracking, and a 12-month operating P&L schedule.

## Compare two cost scenarios

1. Choose **Base** and note the unit price, variable cost per unit, fixed monthly expenses and break-even units.
2. Increase **Variable COGS / Unit** while keeping it below the unit price. Hold the other inputs fixed.
3. Check the change in contribution per unit. For example, a price of $30 and variable cost of $10 leave $20 toward fixed expenses. At $12 in variable cost, each unit contributes $18.
4. Compare the new break-even volume with the monthly revenue and cost chart. The unit threshold answers how many customers cover fixed expenses. The chart also reflects when customers arrive and what it costs to acquire them.

## Key Capabilities

- **Executive Break-Even Broadsheet**: Displays the monthly break-even unit threshold, contribution margin ratio, monthly BEP revenue, LTV/CAC ratio with payback period, and Year-1 net P&L on a 61.8 : 38.2 split layout.
- **Unit Economics Composition Tape**: Live proportional breakdown comparing 12-month Variable COGS, Fixed Overhead, and Contribution Margin.
- **Synchronized Unit Economics Cockpit**: Paired range sliders and numeric inputs for Unit Price (ARPU), Variable COGS, Fixed Monthly Opex, CAC, Monthly Churn %, Starting Cash, starting customers, M1 new adds, and monthly acquisition growth rate.
- **Growth Scenario Presets & Local Snapshots**: Switch between `Conservative`, `Base`, and `Aggressive` profiles, or save, reload, and remove custom snapshots in `localStorage`.
- **Daylight 12-Month Revenue vs. Total Cost Chart**: Inline SVG chart comparing solid monthly revenue against dashed total cost (COGS + Opex + CAC) with an explicit break-even crossover marker and interactive month telemetry strip.
- **12-Month Settlement Drawer & Exports**: Summarizes cumulative revenue, total cost, Month 12 ending cash, runway, and net profit, paired with one-click CSV export and a monochrome `@media print` Investor Brief layout.

## Information Systems Domain Context

Connects digital business strategy with financial engineering: quantifying how pricing, variable cloud/support COGS, retention (churn), and customer acquisition efficiency govern working capital requirements and operating profitability.

## Tech Stack

- Vanilla HTML5, CSS3, ES6+ JavaScript (zero runtime dependencies)
- Inline SVG data visualization, tabular numeric typography (`Newsreader` + `Plus Jakarta Sans`), and high-contrast editorial broadsheet styling (`#FFFFFF` / `#0A0A0A` / `#1D1D1F` / `#DFE1DD` / `#ECEEE9`)

## Author

**Muhammad Sultan Hafidz Herawan**  
S1 Sistem Informasi · Fakultas Teknologi Cerdas (FTC) · Universitas Dian Nuswantoro (UDINUS)
