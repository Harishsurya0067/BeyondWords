# Happy New Year — Interactive 3D Apology Website

A full-screen cinematic New Year apology experience built with **Next.js (App Router)**, **React**, **TypeScript**, **Three.js / React Three Fiber**, **GSAP**, **Framer Motion**, **Tailwind CSS**, **PostgreSQL**, and **Prisma**.

## Key Features

- **Theme & Atmosphere**: Exact full-screen `#90D5FF` light-blue sky backdrop, ink-black animated typography, zero clutter, desktop/laptop experience with a clean unsupported-device screen on narrow mobile viewports.
- **Opening Typography Sequence**: 2,600 GPU-instanced `"HAPPY NEW YEAR"` words drift across the screen and assemble into giant readable `"HAPPY NEW YEAR"` typography (formed purely by the words themselves).
- **SORRY Swarm & 3D Red Panda Morph**: 3,400 GPU-instanced `"SORRY"` words swirl across the screen, construct the 3D silhouette of a red panda, shift smoothly into auburn/cream/espresso fur tones, and physically knit into a sculpted procedural 3D red panda with layered fur shells, procedural PBR directional fur textures, glossy blinking eyes, subtle teardrop glint, breathing, cursor gaze tracking, swaying ringed bushy tail, and a tactile `"SORRY"` placard.
- **Interactive Question Flow**:
  - One question at a time in the center below the red panda.
  - Question #1 uses the exact required sentence verbatim:
    `"Kadaisiya soldrenga last sorry, last year enna theivasenji mothal yepidi irunthingalo apdiyae irunga"`
  - Small pink **YES** capsule (white text + happy face SVG, smooth hover, clickable).
  - Small light-pink **NO** capsule (dark-pink text + sad face SVG, smoothly flees the real mouse cursor continuously, clamped inside the viewport, avoids overlapping protected elements, and refuses mouse clicks).
  - Full **open-ended paragraph** support preserving exact line breaks and punctuation (`Ctrl/Cmd+Enter` or submit button; never converted to YES/NO).
- **Real PostgreSQL + Prisma Backend**:
  - Every visit creates/restores a unique session via HttpOnly cookie (`apology_session_id`).
  - Answers are saved only when explicitly submitted.
  - Refreshing or reopening restores completed or partial session progress seamlessly.
  - Zero fake/mock backend data.
- **Private Admin Dashboard (`/admin`)**:
  - Authenticated with `scrypt` password hashing and PostgreSQL-backed HttpOnly sessions.
  - View total, completed, and incomplete sessions, every submitted answer, exact YES/NO selections, full multiline written responses, timestamps, search & filters, individual expandable session history, RFC-4180 Excel-safe CSV export, and live editing of the closing surprise message and questions.
- **Emotional Final Surprise**: Saves completion status, brings back the red panda in a warm joyful mood holding `"THANK YOU"`, surrounds it with rising sparkles and drifting distant word halo, and reveals the configurable personal closing message.

## Setup Instructions

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and set your PostgreSQL connection string and admin credentials:
   ```bash
   cp .env.example .env
   ```
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/apology_db?schema=public"
   ADMIN_EMAIL="you@example.com"
   ADMIN_PASSWORD="your-strong-password-min-8-chars"
   ADMIN_NAME="Admin"
   ```

3. **Generate Prisma client, push schema, and seed**
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```
   This creates the PostgreSQL tables, seeds the 5 initial questions (with Question #1 exact verbatim wording), default closing message, and your admin account.

4. **Run the app**
   ```bash
   npm run dev
   ```
   - Experience: `http://localhost:3000`
   - Private Admin Dashboard: `http://localhost:3000/admin`

5. **Production build**
   ```bash
   npm run build
   npm start
   ```
