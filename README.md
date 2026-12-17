# RustPulse Chat — Real-Time Chat with Rust (Axum) & React

A full-stack real-time WebSocket chat application powered by a **Rust (`axum` + `tokio`)** backend and a **React + Vite + Tailwind CSS** frontend.

Read the full architecture breakdown and walkthrough on my blog:
[Building a Real-Time Chat App with Rust and React](https://www.korayozdemir.dev/blog/realtime-chat-with-rust-and-react)

## Architecture

- **Backend (`server/`):**
  - `axum` WebSocket server on `/ws` and health check on `/health`
  - `tokio::sync::broadcast` channel for lock-free message fan-out across connected clients
  - `AtomicUsize` online user tracking and typed JSON messages via `serde`
- **Frontend (`client/`):**
  - React 19 + Vite + Tailwind CSS dark-mode chat UI
  - Automatic WebSocket reconnection, live online user counter, and join/leave system events

## Quick Start

### 1. Start the Rust WebSocket Server

```bash
cd server
cargo run
```

Server starts on `ws://localhost:8080/ws`.

Run Rust unit tests:

```bash
cd server
cargo test
```

### 2. Start the React Frontend

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173` in two browser tabs to test real-time messaging.
