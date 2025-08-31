# LiveKit AI Avatar Session

Engage in a real-time video conversation with an AI-powered avatar. This application leverages the power of LiveKit for real-time video, Google Gemini for intelligent responses, and browser-native Speech Recognition and Synthesis APIs for a seamless voice-first experience.

## Features

- **Real-time Video:** High-quality, low-latency video communication powered by LiveKit.
- **Push-to-Talk:** A reliable "Hold to Talk" button gives you full control over when the AI is listening.
- **AI-Powered Conversation:** Uses the Google Gemini (`gemini-2.5-flash`) model to generate intelligent, context-aware responses.
- **Continuous Visual Context:** The AI automatically receives a frame from your video feed with every message you send, allowing it to see what you see in real-time.
- **Text-to-Speech:** The AI's responses are spoken aloud using the browser's `SpeechSynthesis` API.
- **Live Transcript:** Displays the full conversation between you and the AI avatar.
- **Visual AI State:** The avatar's UI provides visual feedback, indicating whether it's `LISTENING`, `THINKING`, or `SPEAKING`.

---

## Prerequisites

Before you begin, ensure you have the following:

1.  **Google Gemini API Key**: You'll need an API key from Google AI Studio to use the Gemini model.
    -   You can get one here: [Google AI Studio](https://aistudio.google.com/app/apikey).
2.  **LiveKit Account**: A LiveKit Cloud account or a self-hosted LiveKit instance.
    -   Sign up for a free trial at [LiveKit Cloud](https://cloud.livekit.io/).
3.  **A Modern Web Browser**: This application relies on browser-specific APIs that are best supported in **Google Chrome**.

---

## Setup and Configuration

Follow these steps to get the application running locally.

### Step 1: Get Project Files

Clone or download the project files to your local machine. The core files are:
- `index.html`
- `index.tsx`
- `App.tsx`
- `services/geminiService.ts`
- `types.ts`
- `metadata.json`

### Step 2: Configure LiveKit

You need to get your LiveKit **Server URL**, **API Key**, and **API Secret**.

1.  **Find your Credentials**:
    -   Log in to your [LiveKit Cloud](https://cloud.livekit.io/) dashboard.
    -   In your project settings, you can find the **WebSocket (WSS) URL**.
    -   Under the **Keys** section, you can find your **API Key** and **API Secret**. You may need to generate a new key if you don't have one.

2.  **Update the Application Code**:
    -   Open the `App.tsx` file.
    -   Locate the configuration constants at the top of the file.
    -   Replace the placeholder values with your LiveKit credentials:

    ```javascript
    // BEFORE
    const LIVEKIT_URL = 'wss://your-livekit-url.livekit.cloud';
    // NOTE: For demo purposes, we are using the API Key and Secret to generate a token on the client.
    // This is NOT secure for production. In a real application, tokens must be generated on a backend server.
    const LIVEKIT_API_KEY = 'YOUR_API_KEY';
    const LIVEKIT_API_SECRET = 'YOUR_API_SECRET';

    // AFTER (Example with your credentials)
    const LIVEKIT_URL = 'wss://my-project-ab123c.livekit.cloud'; // Your URL here
    const LIVEKIT_API_KEY = 'APIxxxxxxxxxxxx'; // Your API Key here
    const LIVEKIT_API_SECRET = 'xxxxxxxxxxxxxxxxxxxx'; // Your API Secret here
    ```

    **Important Security Note:** For this demo, the access token is generated on the client-side for simplicity. In a production application, you **must** generate tokens on a backend server to keep your API Secret secure. Exposing your secret on the client-side is a major security risk.

### Step 3: Set the Gemini API Key

The application is designed to securely access the Gemini API key from an environment variable named `API_KEY`. **Do not hardcode your key in the client-side code.**

The execution environment where you deploy this application must have this variable set. For local development, you can use a tool that injects environment variables into your static file server or build process.

For example, if you were using a Node.js-based server like `serve` with a custom script, you might load it using a library like `dotenv`. The key principle is that `process.env.API_KEY` must be available to the application when it runs.

### Step 4: Run the Application Locally

Since this is a client-side application, you need to serve the files using a local web server.

1.  **Open your terminal** in the project's root directory.

2.  **Choose a local server method**:
    -   **Using Python (if installed)**:
        ```bash
        python3 -m http.server
        ```
    -   **Using Node.js and `serve`**:
        ```bash
        # If you don't have 'serve' installed: npm install -g serve
        npx serve .
        ```

3.  **Access the App**:
    -   Open your web browser (preferably Chrome) and navigate to the local address provided by the server (usually `http://localhost:8000` or `http://localhost:3000`).

---

## How to Use

1.  **Join Session**: Once the app loads, click the "Join Session" button.
2.  **Grant Permissions**: Your browser will prompt you for permission to access your camera and microphone. You must click "Allow".
3.  **Start Talking**: Once you're in the room, press and hold the **"Hold to Talk"** button. The AI avatar will switch to the "Listening" state. Speak your message clearly.
4.  **Release to Send**: When you've finished speaking, release the "Hold to Talk" button. The AI will process your words, see a snapshot from your camera, think of a response, and speak it back to you. The transcript will update with the conversation. You can now have contextual conversations about what's on your screen (e.g., "What color is the shirt I'm wearing?").
5.  **End Call**: Click the "End Call" button to disconnect from the session.

## Important Notes

-   **Security**: The method used for LiveKit token generation in this demo is for development purposes only. In a production environment, you must have a backend service that authenticates users and generates short-lived tokens for them. Hardcoding your API secret on the client is insecure.
-   **API Key Protection**: Similarly, your Google Gemini `API_KEY` must be protected. The `process.env.API_KEY` pattern assumes a secure build/deployment environment. Never expose your API key directly in client-side code that is publicly accessible.
