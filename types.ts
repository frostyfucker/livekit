
export enum AgentState {
  IDLE = "IDLE",
  LISTENING = "LISTENING",
  THINKING = "THINKING",
  SPEAKING = "SPEAKING",
}

export interface TranscriptEntry {
  speaker: 'user' | 'ai';
  text: string;
}
