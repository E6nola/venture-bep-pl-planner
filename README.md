# Digital Venture BEP, Unit Economics & 12-Month P&L Planner

**Live Demo:** [https://e6nola.github.io/venture-bep-pl-planner/](https://e6nola.github.io/venture-bep-pl-planner/)

An interactive financial modeling and unit-economics cockpit for digital ventures and SaaS startups, featuring real-time Break-Even Point (BEP) intersection charting, LTV/CAC sensitivity, cash runway tracking, and a 12-month P&L operating schedule.

## Compare two cost scenarios

1. Choose **Base** and note the unit price, variable cost per unit, fixed monthly expenses and break-even units.
2. Increase **Variable COGS / Unit** while keeping it below the unit price. Hold the other inputs fixed.
3. Check the change in contribution per unit. For example, a price of $30 and variable cost of $10 leave $20 toward fixed expenses. At $12 in variable cost, each unit contributes $18.
4. Compare the new break-even volume with the monthly revenue and cost chart. The unit threshold answers how many customers cover fixed expenses. The chart also reflects when customers arrive and what it costs to acquire them.

## Key Capabilities

- **Interactive Unit Economics Cockpit**: Synchronized sliders and numeric inputs for Unit Price (ARPU), Variable COGS, Fixed Monthly Opex, CAC, Monthly Churn %, Starting Cash, and acquisition growth rate.
- **Growth Scenario Presets & Saved Scenarios**: Switch instantly between `Conservative`, `Base`, and `Aggressive` profiles, or persist custom scenarios in `localStorage`.
- **Live KPI Scorecard**: Computes `BEP Units`, `BEP Revenue`, `Contribution Margin %`, `LTV / CAC Ratio` with CAC payback months, and `Cash Runway`.
- **12-Month Revenue vs. Total Cost SVG Chart**: Plots monthly revenue against total cost (COGS + Opex + CAC) and highlights the exact operating break-even crossover month.
- **Investor Brief & Exports**: Print-ready `@media print` Investor Brief layout and one-click CSV export of the 12-month P&L schedule.

## Information Systems Domain Context

Connects digital business strategy with financial engineering: quantifying how pricing, variable cloud/support COGS, retention (churn), and customer acquisition efficiency govern working capital requirements and operating profitability.

## Tech Stack

- Vanilla HTML5, CSS3, ES6+ JavaScript (zero external dependencies)
- Inline SVG charts & responsive editorial light theme (`#FAF8F5` / `#12263A` / `#16587B`)

## Author

**Muhammad Sultan Hafidz Herawan (E6nola)**
