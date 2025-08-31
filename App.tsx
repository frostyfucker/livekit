
import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { Room, LocalParticipant, RemoteParticipant, TrackPublication } from 'livekit-client';
import { RoomEvent, createLocalVideoTrack, Track } from 'livekit-client';
import { AgentState, TranscriptEntry } from './types';
import { createAIChatSession } from './services/geminiService';
import type { Chat } from '@google/genai';
import { SignJWT } from 'jose';

// --- Configuration ---
const LIVEKIT_URL = 'wss://roy-1ggqqs6q.livekit.cloud';
// NOTE: For demo purposes, we are using the API Key and Secret to generate a token on the client.
// This is NOT secure for production. In a real application, tokens must be generated on a backend server.
const LIVEKIT_API_KEY = 'API9j9NRdbnvx7n';
const LIVEKIT_API_SECRET = 'ghAVZn0OO6KOr7jqztaxv2fJx4dHrNkMNy4oR5bkf8Q';
const ROOM_NAME = 'ai-avatar-room';


// --- Helper Functions ---
/**
 * Generates a LiveKit access token on the client-side.
 * WARNING: This is for demonstration purposes only and is not secure for production environments.
 * Your API secret should never be exposed on the client.
 */
async function generateLiveKitToken(): Promise<string> {
  const participantIdentity = `user-${Math.random().toString(36).substring(2, 10)}`;
  
  const token = new SignJWT({
      video: {
        room: ROOM_NAME,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      },
    })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(LIVEKIT_API_KEY)
    .setSubject(participantIdentity)
    .setIssuedAt()
    .setExpirationTime('1h'); // Token is valid for 1 hour

  const secret = new TextEncoder().encode(LIVEKIT_API_SECRET);
  return await token.sign(secret);
}

// --- Helper Components (defined outside main component to prevent re-renders) ---

interface ParticipantTileProps {
  participant: LocalParticipant | RemoteParticipant;
}

const ParticipantTile: React.FC<ParticipantTileProps> = React.memo(({ participant }) => {
  const videoEl = useRef<HTMLVideoElement>(null);
  const [videoTrack, setVideoTrack] = useState<TrackPublication | undefined>();

  useEffect(() => {
    const track = participant.getTrackPublication(Track.Source.Camera);
    setVideoTrack(track);

    const handleTrackSubscribed = (track: Track, publication: TrackPublication) => {
      if (publication.source === Track.Source.Camera) {
        setVideoTrack(publication);
      }
    };
    participant.on(RoomEvent.TrackSubscribed, handleTrackSubscribed);
    return () => {
      participant.off(RoomEvent.TrackSubscribed, handleTrackSubscribed);
    };
  }, [participant]);

  useEffect(() => {
    if (videoEl.current && videoTrack?.track) {
      videoTrack.track.attach(videoEl.current);
    }
    return () => {
      if (videoTrack?.track) {
        videoTrack.track.detach();
      }
    };
  }, [videoTrack]);

  return (
    <div className="relative aspect-video bg-brand-surface rounded-lg overflow-hidden shadow-lg">
      <video ref={videoEl} width="100%" height="100%" className="object-cover w-full h-full" />
      <div className="absolute bottom-0 left-0 bg-black bg-opacity-50 text-white text-sm px-2 py-1 rounded-tr-lg">
        {participant.identity}
      </div>
    </div>
  );
});

interface AvatarTileProps {
  agentState: AgentState;
}

const AgentAvatar: React.FC = () => (
  <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <defs>
      <radialGradient id="avatarGradient" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
        <stop offset="0%" style={{ stopColor: '#a855f7', stopOpacity: 1 }} />
        <stop offset="100%" style={{ stopColor: '#4f46e5', stopOpacity: 1 }} />
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="45" fill="url(#avatarGradient)" />
    <path d="M 50,30 A 20,20 0 0,1 50,70 A 20,20 0 0,1 50,30" fill="none" stroke="#e5e7eb" strokeWidth="3" />
    <circle cx="42" cy="45" r="5" fill="#e5e7eb" />
    <circle cx="58" cy="45" r="5" fill="#e5e7eb" />
  </svg>
);


const AvatarTile: React.FC<AvatarTileProps> = React.memo(({ agentState }) => {
  const getStatusText = () => {
    switch (agentState) {
      case AgentState.IDLE: return "Press and hold to talk";
      case AgentState.LISTENING: return "Listening...";
      case AgentState.THINKING: return "Thinking...";
      case AgentState.SPEAKING: return "Speaking...";
      default: return "Idle";
    }
  };

  const getPulseClass = () => {
    switch (agentState) {
        case AgentState.LISTENING: return "animate-pulse ring-green-400";
        case AgentState.THINKING: return "animate-pulse ring-yellow-400";
        case AgentState.SPEAKING: return "animate-pulse ring-blue-400";
        default: return "ring-transparent";
    }
  }

  return (
    <div className="relative aspect-video bg-brand-surface rounded-lg overflow-hidden shadow-lg flex flex-col items-center justify-center p-4">
      <div className={`w-3/4 max-w-[200px] h-auto aspect-square rounded-full ring-4 transition-all duration-300 ${getPulseClass()}`}>
        <AgentAvatar />
      </div>
      <div className="absolute bottom-0 w-full text-center bg-black bg-opacity-50 text-white text-sm px-2 py-2">
        <p className="font-bold">AI Avatar</p>
        <p className="text-xs text-brand-text-muted">{getStatusText()}</p>
      </div>
    </div>
  );
});


// --- Main Application Component ---
export default function App() {
  const [room, setRoom] = useState<Room | undefined>();
  const [localParticipant, setLocalParticipant] = useState<LocalParticipant | undefined>();
  const [agentState, setAgentState] = useState<AgentState>(AgentState.IDLE);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [isLocalVideoVisible, setIsLocalVideoVisible] = useState<boolean>(true);
  
  const speechRecognitionRef = useRef<any | null>(null);
  const geminiChatRef = useRef<Chat | null>(null);

  // Use refs for state and handlers to be used inside recognition events, avoiding stale closures
  const agentStateRef = useRef(agentState);
  agentStateRef.current = agentState;
  
  const handleUserSpeechRef = useRef<(text: string) => Promise<void>>(async () => {});


  useEffect(() => {
    // This effect warms up the speech synthesis engine.
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      synth.getVoices();
    };
    loadVoices();
    synth.onvoiceschanged = loadVoices;
    return () => {
      synth.onvoiceschanged = null;
    }
  }, []);

  const speak = useCallback((text: string) => {
    if (!text.trim()) {
      setAgentState(AgentState.IDLE);
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();

    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onstart = () => {
        setAgentState(AgentState.SPEAKING);
      };
      utterance.onend = () => {
        setAgentState(AgentState.IDLE);
      };
      utterance.onerror = (e: SpeechSynthesisErrorEvent) => {
        console.error("Speech synthesis error:", e.error);
        setAgentState(AgentState.IDLE);
      }
      synth.speak(utterance);
    }, 50);
  }, []);

  const captureCurrentFrame = useCallback(async (): Promise<string | null> => {
    if (!localParticipant) return null;

    const track = localParticipant.getTrackPublication(Track.Source.Camera)?.track;
    if (!track || !track.mediaStreamTrack || !localParticipant.isCameraEnabled) {
      return null;
    }

    const video = document.createElement('video');
    
    try {
      video.srcObject = new MediaStream([track.mediaStreamTrack]);
      video.muted = true;
      
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => {
          video.play().then(resolve).catch(reject);
        };
        video.onerror = reject;
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg');
        return dataUrl.split(',')[1];
      } else {
        throw new Error("Could not get canvas context");
      }
    } catch (error) {
      console.error("Failed to capture frame:", error);
      return null;
    } finally {
       if (video.srcObject) {
        // Do NOT stop the tracks here, as it will turn off the user's camera.
        // The temporary video element and its stream will be garbage collected.
        video.srcObject = null;
      }
    }
  }, [localParticipant]);

  const handleUserSpeech = useCallback(async (text: string) => {
    if (!text.trim() || !geminiChatRef.current) {
        setAgentState(AgentState.IDLE);
        return;
    }
    
    setAgentState(AgentState.THINKING);
    setTranscript(prev => [...prev, { speaker: 'user', text }]);
    
    const frame = await captureCurrentFrame();

    try {
      let result;
      if (frame) {
        const imagePart = {
          inlineData: {
            mimeType: 'image/jpeg',
            data: frame,
          },
        };
        const textPart = { text };
        result = await geminiChatRef.current.sendMessage({
          message: [imagePart, textPart],
        });
      } else {
         result = await geminiChatRef.current.sendMessage({ message: text });
      }

      const responseText = result.text;
      setTranscript(prev => [...prev, { speaker: 'ai', text: responseText }]);
      speak(responseText);
    } catch (error) {
      console.error("Error with Gemini API:", error);
      const errorMessage = "Sorry, I encountered an error. Please try again.";
      setTranscript(prev => [...prev, { speaker: 'ai', text: errorMessage }]);
      speak(errorMessage);
    }
  }, [captureCurrentFrame, speak]);

  handleUserSpeechRef.current = handleUserSpeech;

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Your browser does not support Speech Recognition. Please use Chrome.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    let finalTranscript = '';
    
    recognition.onresult = (event: any) => {
        let interimTranscript = '';
        finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error:", event.error);
       if (agentStateRef.current === AgentState.LISTENING) {
        setAgentState(AgentState.IDLE);
      }
    };
    
    recognition.onend = () => {
      if (agentStateRef.current === AgentState.LISTENING) {
        handleUserSpeechRef.current(finalTranscript);
      }
      finalTranscript = '';
    };

    speechRecognitionRef.current = recognition;

    return () => {
        if (recognition) {
            recognition.stop();
        }
    };
  }, []);

  const startListening = () => {
    if (agentState === AgentState.IDLE && speechRecognitionRef.current) {
      window.speechSynthesis.cancel();
      setAgentState(AgentState.LISTENING);
      try {
        speechRecognitionRef.current.start();
      } catch(e) {
        console.error("Error starting speech recognition:", e);
        setAgentState(AgentState.IDLE);
      }
    }
  };

  const stopListening = () => {
    if (agentState === AgentState.LISTENING && speechRecognitionRef.current) {
      speechRecognitionRef.current.stop();
    }
  };


  const handleJoin = async () => {
    if (room) return;
    
    const newRoom = new (window as any).LivekitClient.Room({
        adaptiveStream: true,
        dynacast: true,
    });
    
    setRoom(newRoom);
    
    try {
        const token = await generateLiveKitToken();
        await newRoom.connect(LIVEKIT_URL, token, {
            autoSubscribe: true,
        });

        const videoTrack = await createLocalVideoTrack();
        await newRoom.localParticipant.publishTrack(videoTrack);
        await newRoom.localParticipant.setMicrophoneEnabled(true);
        
        setLocalParticipant(newRoom.localParticipant);
        geminiChatRef.current = createAIChatSession();
        setAgentState(AgentState.IDLE);

    } catch (error) {
        console.error("Failed to connect to LiveKit:", error);
        alert("Failed to connect to the room. Check your credentials and server URL.");
        setRoom(undefined);
    }
  };

  const handleLeave = async () => {
    if (room) {
      await room.disconnect();
      setRoom(undefined);
      setLocalParticipant(undefined);
      setAgentState(AgentState.IDLE);
      setTranscript([]);
      if (speechRecognitionRef.current) {
        speechRecognitionRef.current.stop();
      }
      window.speechSynthesis.cancel();
      geminiChatRef.current = null;
    }
  };
  
  const toggleLocalVideo = () => {
    if (localParticipant) {
      const isEnabled = localParticipant.isCameraEnabled;
      localParticipant.setCameraEnabled(!isEnabled);
      setIsLocalVideoVisible(!isEnabled);
    }
  };

  const handleClearTranscript = () => {
    setTranscript([]);
  };

  if (!room) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-brand-bg">
        <div className="text-center p-8 bg-brand-surface rounded-lg shadow-2xl">
          <h1 className="text-3xl font-bold mb-2">Live AI Avatar Session</h1>
          <p className="text-brand-text-muted mb-6">Join a video call with a Gemini-powered AI.</p>
          <button
            onClick={handleJoin}
            className="px-6 py-3 bg-brand-primary hover:bg-brand-secondary text-white font-bold rounded-lg transition-colors duration-300 shadow-lg"
          >
            Join Session
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-brand-bg p-4 flex flex-col gap-4">
      {/* Main Content: Video + Avatar + Controls */}
      <div className="flex-grow flex flex-col gap-4 overflow-hidden">
        <div className={`grid grid-cols-1 ${localParticipant && isLocalVideoVisible ? 'md:grid-cols-2' : ''} gap-4 flex-grow`}>
          {localParticipant && isLocalVideoVisible && <ParticipantTile participant={localParticipant} />}
          <AvatarTile agentState={agentState} />
        </div>
         <div className="flex-shrink-0 bg-brand-surface p-4 rounded-lg shadow-lg flex items-center justify-center gap-4">
            <button onClick={toggleLocalVideo} className="px-6 py-2 bg-gray-600 hover:bg-gray-700 text-white font-bold rounded-lg transition-colors">
                {isLocalVideoVisible ? 'Hide Video' : 'Show Video'}
            </button>
            <button
              onMouseDown={startListening}
              onMouseUp={stopListening}
              onTouchStart={startListening}
              onTouchEnd={stopListening}
              disabled={agentState === AgentState.THINKING || agentState === AgentState.SPEAKING}
              className={`px-6 py-2 text-white font-bold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${agentState === AgentState.LISTENING ? 'bg-red-600 animate-pulse' : 'bg-green-600 hover:bg-green-700'}`}
              aria-label="Hold to talk to the AI"
            >
              {agentState === AgentState.LISTENING ? 'Listening...' : 'Hold to Talk'}
            </button>
            <button onClick={handleLeave} className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg transition-colors">
                End Call
            </button>
        </div>
      </div>

      {/* Bottom: Transcript */}
      <div className="h-1/3 max-h-80 flex-shrink-0 bg-brand-surface rounded-lg shadow-lg p-4 flex flex-col">
        <div className="flex justify-between items-center mb-2 border-b border-gray-600 pb-2">
            <h2 className="text-xl font-bold">Transcript</h2>
            <button onClick={handleClearTranscript} className="px-4 py-1 bg-gray-600 hover:bg-gray-700 text-white font-semibold rounded-lg text-sm transition-colors">
                Clear Log
            </button>
        </div>
        <div className="flex-grow overflow-y-auto space-y-4 pr-2">
          {transcript.map((entry, index) => (
            <div key={index} className={`flex flex-col ${entry.speaker === 'user' ? 'items-end' : 'items-start'}`}>
              <div className={`p-3 rounded-lg max-w-xs md:max-w-sm ${entry.speaker === 'user' ? 'bg-brand-primary text-white' : 'bg-gray-600 text-white'}`}>
                <p className="text-sm">{entry.text}</p>
              </div>
               <p className="text-xs mt-1 text-brand-text-muted capitalize">{entry.speaker}</p>
            </div>
          ))}
           {transcript.length === 0 && (
                <div className="flex items-center justify-center h-full text-brand-text-muted">
                    <p>Conversation will appear here...</p>
                </div>
            )}
        </div>
      </div>
    </div>
  );
}
