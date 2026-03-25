# BigBrain

A full-featured, interactive quiz platform built with **React.js**. Admins can create and manage multi-question quiz games, host live sessions, and view detailed results. Players can join sessions via a link or session code and compete in real time.

---

## Overview

BigBrain is a single-page application (SPA) where an admin creates games made up of questions (single choice, multiple choice, or true/false), launches live sessions for players to join, advances through questions in real time, and views post-game analytics. Players join without needing an account and see questions, timers, and results as the admin progresses the game.

---

## Features

### Admin — Authentication
- Register with email, name, and password (confirm-password validation included)
- Login / logout with JWT persisted in `localStorage`
- Protected routes redirect unauthenticated users to `/login`
- Toast notifications confirm successful actions; error messages appear inline

### Admin — Game Dashboard (`/dashboard`)
- View all games in a card grid: title, question count, thumbnail, and total duration
- Create a new game (name only) — card appears instantly, no refresh needed
- Upload a game from a `.json` file to populate all questions at once
- Delete a game with a confirmation dialog
- Start or stop a game session directly from the dashboard card
- On session start, a modal displays the session ID with a **Copy Link** button that puts the player join URL on the clipboard

### Admin — Game Editor (`/game/:gameId`)
- Edit game metadata: title and thumbnail
- Add or delete questions — changes reflected immediately
- Navigate to any question to edit it

### Admin — Question Editor (`/game/:gameId/question/:questionId`)
- Question types: **Single Choice**, **Multiple Choice**, **Judgement** (true/false)
- Edit the question text, time limit (seconds), and point value
- Attach a **YouTube URL** or **upload an image** to accompany the question
- Add between 2 and 6 answer options; mark correct answers

### Admin — Session Control (`/session/:sessionId`)
- Advance to the next question or stop the session at any time
- When the session ends, a prompt asks whether to view results

### Admin — Session Results (`/results/:sessionId`)
- Top-5 leaderboard table
- Bar chart: percentage of players who answered each question correctly
- Line chart: average response time per question

### Player — Join (`/play` or `/play/:sessionId`)
- Enter a session ID manually, or follow a pre-filled URL from the admin
- Enter a display name to join; blocked from joining once the session has started

### Player — Lobby
- A waiting screen is shown while the admin hasn't started the first question yet

### Player — Play Game (`/play/game/:playerId`)
- Displays current question text, optional image or video, and a live countdown timer
- Single, multiple, or judgement answer selection — answers are sent immediately on each interaction
- Correct answer revealed when the timer expires; screen holds until admin advances

### Player — Results (`/play/results/:playerId`)
- Per-question breakdown: points scored and time taken to answer each question

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, React Router v7, Tailwind CSS |
| Charts | Chart.js + react-chartjs-2 |
| Notifications | react-hot-toast |
| Build Tool | Vite |
| Component Tests | Vitest + React Testing Library |
| E2E Tests | Cypress |
| Linting | ESLint |
| Backend | Node.js + Express (pre-built, not authored by me) |

---

## Project Structure

```
bigbrain/
├── backend/                   # Pre-built Express API server
│   └── src/
│       ├── server.js
│       └── service.js
├── frontend/
│   ├── index.html
│   ├── src/
│   │   ├── App.jsx            # Route definitions (admin + player)
│   │   ├── main.jsx           # React entry point
│   │   ├── context/
│   │   │   └── AuthContext.jsx  # Auth state + JWT helpers
│   │   ├── components/
│   │   │   └── PrivateRoute.jsx
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── EditGame.jsx
│   │   │   ├── EditQuestion.jsx
│   │   │   ├── SessionControl.jsx
│   │   │   ├── SessionResults.jsx
│   │   │   ├── PlayJoin.jsx
│   │   │   ├── PlayGame.jsx
│   │   │   └── PlayerResults.jsx
│   │   ├── services/
│   │   │   ├── authService.js   # Login / register / logout API calls
│   │   │   ├── gameService.js   # Game & question CRUD, session control
│   │   │   └── playerService.js # Player join, answer submission, polling
│   │   └── __test__/
│   │       ├── Dashboard.test.jsx
│   │       ├── Login.test.jsx
│   │       └── Register.test.jsx
│   ├── package.json
│   └── vite.config.js
```

---

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) v18 or higher

### 1. Start the backend

```bash
cd backend
npm install
npm start
```

The API will be available at `http://localhost:5005`.

### 2. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### 3. Configuration

The backend port is set in `frontend/backend.config.json`. Change it there if your backend runs on a different port.

---

## Running Tests

All test commands are run from inside the `frontend` folder.

```bash
# Component tests (Vitest)
npm run test

# End-to-end tests (Cypress — interactive)
npm run cypress:open

# End-to-end tests (Cypress — headless CI)
npm run cypress:run

# Linting
npm run lint
```

### Test coverage

| Area | What's tested |
|------|--------------|
| Login | Form rendering, validation, API error handling, successful auth + redirect |
| Register | Password matching, API errors, auto-login after registration |
| Dashboard | Loading/error/empty/populated states, create game, delete game, modal interactions |
| E2E (Cypress) | Full login and registration user journeys with mocked API intercepts |

---

## API

The frontend communicates with a REST API. Key endpoints used:

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/admin/auth/login` | Admin login |
| `POST` | `/admin/auth/register` | Admin register |
| `POST` | `/admin/auth/logout` | Admin logout |
| `GET` | `/admin/games` | List all games |
| `POST` | `/admin/game` | Create a game |
| `PUT` | `/admin/game/:gameId` | Update game metadata |
| `DELETE` | `/admin/game/:gameId` | Delete a game |
| `POST` | `/admin/game/:gameId/mutate` | Start / stop a session |
| `GET` | `/admin/session/:sessionId/status` | Get session state |
| `POST` | `/admin/session/:sessionId/advance` | Advance to next question |
| `GET` | `/admin/session/:sessionId/results` | Get session results |
| `POST` | `/play/join` | Player joins a session |
| `GET` | `/play/:playerId/question` | Get current question for player |
| `PUT` | `/play/:playerId/answer` | Submit player's answer |
| `GET` | `/play/:playerId/results` | Get player's end-of-game results |

---

## Deployment

The frontend was deployed to Vercel: [z5312899-bigbrain-deploy-4lus.vercel.app](https://z5312899-bigbrain-deploy-4lus.vercel.app)
