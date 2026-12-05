# Albion Companion Suite

A modular single-page web application for **Albion Online** built with React, TypeScript, and Tailwind CSS. It pairs shared live market pricing from the [Albion Online Data Project (AODP)](https://www.albion-online-data.com/) across Americas (West), Europe, and Asia (East) with calculators and planning tools for daily gameplay, economy management, and PvP/group sessions.

## Included Modules

1. **Island, Farming & Laborer Planner:** Plan multiple personal or guild islands across crops, herbs, pastures, kennels, and `T4`–`T8` laborers with Focus toggles, Premium yield bonuses, journal costs, and trophy happiness settings.
2. **Roads of Avalon Route Mapper:** Map zone connections with portal sizes (`2-man`, `7-man`, `20-man`), chest tiers, and live expiration countdowns, find the shortest safe route back to a Royal City, and share maps via compressed URL hashes.
3. **PvP Loot Split & Kit Regear Calculator:** Split total or itemized loot bags after guild tax, repairs, and extra cuts with one-click Discord summaries, or price full 10-slot loadouts and bulk regear sets.
4. **Build & Item Power (IP) Simulator:** Test gear setups across mastery, specialization, cross-spec bonuses, quality tiers, and overcharge to calculate exact IP and silver-per-IP efficiency.
5. **Focus Efficiency & Spec Payback:** Calculate exact Focus cost reductions and compare silver per 10,000 Focus across refining, crafting, cooking, and potion brewing alongside spec-up payback timelines.
6. **Gathering Yield & ZvZ Looting Trainer:** Estimate raw resources, silver, and fame per hour from gathering setups, or practice fast high-value looting in a timed loot-bag mini-game.

## Shared Data & Controls

- Switch between **Americas (West)**, **Europe**, and **Asia (East)** servers and choose a **Home City** (`Caerleon`, `Bridgewatch`, `Fort Sterling`, `Lymhurst`, `Martlock`, `Thetford`, `Brecilien`).
- Toggle **Premium** or **Non-Premium** tax rates, switch between live AODP data and offline demo data, and trigger manual refreshes with local caching.

## Prerequisites

- [Node.js](https://nodejs.org/) (v18 or higher recommended)
- `npm` (included with Node.js)

## Installation & Local Setup

1. Clone the repository:

    git clone https://github.com/your-username/albion-companion-suite.git
    cd albion-companion-suite

2. Install dependencies:

    npm install --legacy-peer-deps

3. Start the development server:

    npm run dev

4. Open the local URL shown in your terminal (typically `http://localhost:5173` or `http://localhost:3000`).

## Building for Production

To compile an optimized production bundle into the `dist/` directory:

    npm run build

## Data Source & Disclaimer

Market prices are fetched from the community-maintained **Albion Online Data Project** API with automatic fallback to sample data when offline or rate-limited. Always verify live in-game prices and order depth before making large silver commitments.
