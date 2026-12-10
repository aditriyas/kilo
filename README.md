# Kilo — Workout Tracker & Progressive Overload Web App

**Kilo** is a fast, dark-mode, PWA-ready workout tracker web application built for lifters who want full progressive overload tracking, live rest timers, routine management, and lifetime analytics — **with zero paywalls**.

Designed to feel native on mobile (**iOS / Android — Add to Home Screen**) while staying spacious and keyboard-friendly on desktop.

For agent access to synced routines, workouts, and exercises, see [Kilo MCP](docs/kilo-mcp.md).

---

## Features

- **Live Active Workout Mode**
  - Start any saved routine or an empty workout with a live elapsed timer, real-time volume (`kg`/`lbs`), and completed set counter.
  - Set types: **Normal**, **Warm-up (`W`)**, **Failure (`F`)**, and **Drop Set (`D`)**.
  - Automatic **`PREVIOUS`** column pulling your exact weight & reps from your last session.
  - **Auto Rest Timer** triggered on set completion with `-15s / +15s / Skip` controls and Web Audio beep alert.
  - **PR Detection** (Best Weight, Estimated 1RM via Epley formula, and Best Volume) + option to auto-update your routine template on finish.
- **Built-in Lifter Tools**
  - **Barbell Plate Calculator** with color-coded Olympic plate visualization per side (`kg` & `lbs`).
  - **Auto Warm-up Set Generator** (`50% × 8`, `70% × 5`, `85% × 2`) based on your working weight.
- **870+ Exercise Library with Movement Demos**
  - Seeded with 870+ exercises featuring animated **Start ↔ End** movement demonstrations and step-by-step form guides.
  - Filter by muscle group or equipment, create **unlimited custom exercises**, and track **Estimated 1RM** progression charts per movement.
- **Analytics & Body Measurements**
  - Lifetime workout history, session volume charts, **Weekly Streak**, and **Muscle Distribution** (working sets per muscle group across `7D / 30D / All Time`).
  - Body weight & body fat logging with trend charts.
- **1-Click Hevy Migration & Data Portability**
  - Import your existing **`workouts.csv`** directly from Hevy (transfers all history, sets, weights, reps, RPE, custom exercises, and optionally auto-generates routines).
  - Export to Hevy-compatible CSV or full JSON backup anytime.
- **Multi-User Cloud Sync + Offline-First**
  - Works immediately in Local Mode (`localStorage`).
  - Optional **Supabase + Google OAuth** integration with PostgreSQL Row-Level Security (`auth.uid() = user_id`) so every user's data is private and synced across devices.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8
- **Styling & UI:** Tailwind CSS v4, Lucide Icons, Recharts
- **Database & Auth:** Supabase (PostgreSQL + RLS + Google OAuth)
- **Exercise Data:** [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Public Domain)
- **Hosting:** Vercel (PWA-ready)
