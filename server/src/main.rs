use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::{
    net::SocketAddr,
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc,
    },
    time::{SystemTime, UNIX_EPOCH},
};
use tokio::sync::broadcast;
use tower_http::cors::{Any, CorsLayer};

#[derive(Clone)]
struct AppState {
    tx: broadcast::Sender<String>,
    online_count: Arc<AtomicUsize>,
}

#[derive(Debug, Deserialize)]
struct ClientMessage {
    kind: String,
    username: String,
    text: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
struct ServerMessage {
    kind: String,
    username: String,
    text: String,
    online_count: usize,
    timestamp: u64,
}

fn current_timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[tokio::main]
async fn main() {
    let (tx, _rx) = broadcast::channel::<String>(100);
    let state = AppState {
        tx,
        online_count: Arc::new(AtomicUsize::new(0)),
    };

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/health", get(health_check))
        .route("/ws", get(ws_handler))
        .layer(cors)
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], 8080));
    println!("Rust WebSocket server listening on ws://{addr}/ws");

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("failed to bind address");
    axum::serve(listener, app).await.expect("server error");
}

async fn health_check(State(state): State<AppState>) -> impl IntoResponse {
    Json(serde_json::json!({
        "status": "ok",
        "online_count": state.online_count.load(Ordering::Relaxed)
    }))
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(mut socket: WebSocket, state: AppState) {
    let mut rx = state.tx.subscribe();
    let online = state.online_count.fetch_add(1, Ordering::SeqCst) + 1;
    let mut joined_user: Option<String> = None;

    // Broadcast updated online count when a client connects
    let welcome = ServerMessage {
        kind: "system".to_string(),
        username: "system".to_string(),
        text: "A developer connected to the room.".to_string(),
        online_count: online,
        timestamp: current_timestamp(),
    };
    if let Ok(payload) = serde_json::to_string(&welcome) {
        let _ = state.tx.send(payload);
    }

    loop {
        tokio::select! {
            // Forward broadcast messages to this client
            Ok(msg) = rx.recv() => {
                if socket.send(Message::Text(msg.into())).await.is_err() {
                    break;
                }
            }
            // Receive incoming messages from this client
            Some(Ok(msg)) = socket.recv() => {
                match msg {
                    Message::Text(raw) => {
                        if let Ok(client_msg) = serde_json::from_str::<ClientMessage>(&raw) {
                            let username = client_msg.username.trim();
                            if username.is_empty() {
                                continue;
                            }

                            if client_msg.kind == "join" {
                                joined_user = Some(username.to_string());
                            }

                            let text = client_msg.text.unwrap_or_default().trim().to_string();
                            if client_msg.kind == "chat" && text.is_empty() {
                                continue;
                            }

                            let outbound = ServerMessage {
                                kind: client_msg.kind.clone(),
                                username: username.to_string(),
                                text: if client_msg.kind == "join" {
                                    format!("{username} joined the chat")
                                } else {
                                    text
                                },
                                online_count: state.online_count.load(Ordering::Relaxed),
                                timestamp: current_timestamp(),
                            };

                            if let Ok(payload) = serde_json::to_string(&outbound) {
                                let _ = state.tx.send(payload);
                            }
                        }
                    }
                    Message::Close(_) => break,
                    _ => {}
                }
            }
            else => break,
        }
    }

    let remaining = state.online_count.fetch_sub(1, Ordering::SeqCst).saturating_sub(1);
    if let Some(username) = joined_user {
        let leave_msg = ServerMessage {
            kind: "leave".to_string(),
            username: username.clone(),
            text: format!("{username} left the chat"),
            online_count: remaining,
            timestamp: current_timestamp(),
        };
        if let Ok(payload) = serde_json::to_string(&leave_msg) {
            let _ = state.tx.send(payload);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_server_message() {
        let msg = ServerMessage {
            kind: "chat".to_string(),
            username: "koray".to_string(),
            text: "Hello from Rust!".to_string(),
            online_count: 3,
            timestamp: 1_700_000_000,
        };

        let json = serde_json::to_string(&msg).expect("should serialize");
        let parsed: ServerMessage = serde_json::from_str(&json).expect("should deserialize");
        assert_eq!(msg, parsed);
    }
}
