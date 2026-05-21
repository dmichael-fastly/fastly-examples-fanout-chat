# Esports Real-Time Chat Simulator

## Problem Statement
Real-time chat applications handling rapid message and emoji distribution for 1-to-many events (like esports broadcasts) face massive scaling challenges. Delivering thousands of messages per second to millions of connected clients requires maintaining stateful, **persistent connections** (WebSockets or Server-Sent Events) and handling significant **fanout loads** without overloading the origin server.

## The Fastly Solution
This example demonstrates a modern **edge-native architecture** using:
1. **Fastly Fanout:** A specialized publish/subscribe message broker at the edge that handles the massive scale of persistent SSE connections.
2. **Fastly Compute:** Serverless **edge functions** (WebAssembly) that handle the initial handshake, authentication, and message publishing.
3. **Edge Data Stores:** **Secret Store** for secure API key management and **Config Store** for service-level configuration.

By using Fanout, the origin (or Compute service) only needs to publish a single message to the Fastly API. The edge network then handles the massive "fanout" to all subscribed clients, drastically reducing infrastructure costs and latency.

## Architecture / Request Flow

```text
  [ Client UI ] <---- (4) SSE Stream (Fans out to millions) ---- [ Fastly Fanout ]
        |                                                       ^
        | (1) Establish SSE (/stream)                           |
        |                                                       |
        v                                                       |
  [ Fastly Compute ] -- (2) Handshake & GRIP Handoff ----------/
        |
        | (3) POST Message (/publish)
        |
        +-----> [ Secret Store ] (Get API Key)
        |
        +-----> [ Fastly API ] (Publish Message)
```

1. **Client Subscription:** A user establishes an **SSE (Server-Sent Events)** connection to `/stream`.
2. **Handshake:** **Fastly Compute** receives the request and performs a **GRIP (Generic Real-time Intermediary Protocol)** handoff to the Fanout infrastructure.
3. **Message Publishing:** When a user sends a message, a POST request is sent to `/publish`. Compute retrieves the **edge secret** (API Key) and the automatically injected **Service ID**, and sends a single publish request to the **Fastly API**.
4. **Distribution:** Fanout instantly broadcasts that message to every client connected to the specific channel.

## Prerequisites
- [Fastly CLI](https://developer.fastly.com/learning/compute/javascript/) installed and configured.
- A Fastly Account with a **Personal API Token** with "Global API" scope.
- Node.js (v18+) for local simulation.

## Local Development & Simulation
The project includes a **Simulator UI** with a 2x2 grid representing four different users.

1. **Install Dependencies:**
   ```bash
   npm install
   ```

2. **Configure Local Environment:**
   Create a `fanout_secrets.json` file (this is mapped to the Secret Store in `fastly.toml`):
   ```json
   {
     "fastly_api_key": "YOUR_FASTLY_API_KEY"
   }
   ```

3. **Run the Local Server:**
   ```bash
   npm run dev
   ```
   *Note: Viceroy (the local server) mocks the Fanout backend using Pushpin if available, or the `self` loopback defined in `fastly.toml`.*

4. **Open the Simulator:**
   Navigate to `http://127.0.0.1:7676` in your browser.

## Deployment Instructions

To deploy this to a live Fastly service:

1. **Initialize & Build:**
   ```bash
   fastly compute init
   fastly compute build
   ```

2. **Provision Resources:**
   - **Secret Store:** Create a store named `fanout_secrets` and add an entry `fastly_api_key` with your API token.
   - **Backends:** 
     - Create a backend named `fastly_api` pointing to `api.fastly.com` (port 443).
     - Ensure Fanout is enabled on your service and the "self" backend is correctly mapped to your service domain.

3. **Publish:**
   ```bash
   fastly compute publish
   ```

## Validation & Smoke Test
1. **Simulator UI:** Open the UI. You will see four "Terminals" (User A, B, C, and D).
2. **Handshake Verification:** Check the **Engine Room / System Logs** panel on the right. You should see "Handshake verified" for all four users.
3. **Real-time Flow:** Type a message in User A's terminal and hit SEND.
4. **Verification:** Observe that the message immediately appears in the chat windows of Users B, C, and D, and a "Message received" log appears in the System Logs.

## Production Considerations
- **Authentication:** In a real production app, the `/publish` endpoint should be protected by session-based authentication or signed tokens.
- **Rate Limiting:** Implement **Edge Rate Limiting** on the `/publish` endpoint to prevent spam.
- **CORS:** Ensure your CORS headers are strictly configured for your domain.

## Cleanup
To remove the service and associated stores:
```bash
fastly service delete --service-id YOUR_SERVICE_ID
fastly secret-store delete --name fanout_secrets
```

---

## External Resources & Reading
* [Fastly Fanout Chat Demo (Official Example)](https://www.fastly.com/documentation/solutions/demos/fanout-chat-demo/)
* [Fastly Real-time Messaging / Fanout Concepts](https://www.fastly.com/documentation/guides/concepts/real-time-messaging/fanout/)
