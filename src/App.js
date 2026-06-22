import React, { useState, useEffect, useRef, useCallback } from 'react';
import Webcam from 'react-webcam';
import * as faceapi from 'face-api.js';
import './App.css';

// ============ CAMERA COMPONENT ============
const Camera = ({ onFaceDetected, isVoiceEnabled }) => {
  const webcamRef = useRef(null);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [isFaceDetected, setIsFaceDetected] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadModels = async () => {
      const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';
      try {
        await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
        await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
        setModelsLoaded(true);
        console.log('✅ Face models loaded successfully');
      } catch (error) {
        console.error('❌ Error loading face models:', error);
        setError('Failed to load face recognition models.');
      }
    };
    loadModels();
  }, []);

  useEffect(() => {
    if (modelsLoaded && webcamRef.current) {
      const interval = setInterval(async () => {
        try {
          const video = webcamRef.current.video;
          if (video && video.readyState === 4) {
            const detections = await faceapi.detectSingleFace(
              video,
              new faceapi.TinyFaceDetectorOptions({
                inputSize: 224,
                scoreThreshold: 0.5
              })
            );
            
            if (detections) {
              setIsFaceDetected(true);
              onFaceDetected(true);
            } else {
              setIsFaceDetected(false);
              onFaceDetected(false);
            }
          }
        } catch (error) {
          console.error('❌ Face detection error:', error);
        }
      }, 500);

      return () => clearInterval(interval);
    }
  }, [modelsLoaded, onFaceDetected]);

  return (
    <div className="camera-container">
      <h3>📷 Face Recognition</h3>
      <div className="camera-wrapper">
        {modelsLoaded ? (
          <>
            <Webcam
              ref={webcamRef}
              audio={false}
              screenshotFormat="image/jpeg"
              width={480}
              height={360}
              videoConstraints={{
                width: 480,
                height: 360,
                facingMode: 'user'
              }}
              className="webcam-feed"
            />
            <div className="face-overlay">
              {isFaceDetected ? (
                <div className="face-status success">
                  <span className="icon">✅</span>
                  <span>Face Detected! Voice Active</span>
                </div>
              ) : (
                <div className="face-status warning">
                  <span className="icon">👤</span>
                  <span>Show your face to start</span>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="loading-models">
            <div className="spinner"></div>
            <p>Loading face recognition models...</p>
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </div>
      <div className="camera-status">
        <div className="status-indicator">
          <span className={`dot ${isVoiceEnabled ? 'active' : 'inactive'}`}></span>
          <span className="status-text">
            {isVoiceEnabled ? '🎤 Voice Active - Start Speaking!' : '🔇 Waiting for face...'}
          </span>
        </div>
      </div>
    </div>
  );
};

// ============ VOICE RECOGNITION COMPONENT ============
const VoiceRecognition = ({ isEnabled, onVoiceInput, isProcessing }) => {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState('');
  const recognitionRef = useRef(null);
  const restartTimeoutRef = useRef(null);

  // Define startListening as useCallback to use in useEffect
  const startListening = useCallback(() => {
    if (!isEnabled) {
      console.log('⚠️ Voice recognition is disabled');
      return;
    }

    if (isProcessing) {
      console.log('⏳ Processing, waiting...');
      return;
    }

    if (isListening) {
      console.log('Already listening');
      return;
    }

    if (!recognitionRef.current) {
      setError('❌ Speech recognition not initialized.');
      return;
    }

    setError('');

    try {
      recognitionRef.current.start();
      console.log('✅ Recognition started successfully');
    } catch (error) {
      console.error('❌ Start error:', error);
      setIsListening(false);
    }
  }, [isEnabled, isProcessing, isListening]);

  // Initialize speech recognition
  useEffect(() => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      setError('Speech recognition is not supported. Please use Chrome.');
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      console.log('🎤 Recognition started');
      setIsListening(true);
      setError('');
    };

    recognition.onresult = (event) => {
      console.log('📝 Result received');
      if (event.results && event.results.length > 0) {
        const lastResult = event.results[event.results.length - 1];
        const transcript = lastResult[0].transcript;
        const isFinal = lastResult.isFinal;
        
        console.log('🗣️ Transcript:', transcript, 'Final:', isFinal);
        
        if (isFinal && transcript.trim()) {
          // Send to parent
          onVoiceInput(transcript.trim());
        }
      }
    };

    recognition.onerror = (event) => {
      console.error('❌ Recognition error:', event.error);
      
      if (event.error === 'aborted' || event.error === 'no-speech') {
        return;
      }

      if (event.error === 'not-allowed') {
        setError('❌ Microphone access denied.');
        return;
      }

      if (event.error === 'audio-capture') {
        setError('🎤 No microphone found.');
        return;
      }

      setError(`Error: ${event.error}`);
      setIsListening(false);
    };

    recognition.onend = () => {
      console.log('⏹️ Recognition ended');
      setIsListening(false);
      
      // Auto-restart if enabled and not processing
      if (isEnabled && !isProcessing) {
        console.log('🔄 Auto-restarting recognition...');
        if (restartTimeoutRef.current) {
          clearTimeout(restartTimeoutRef.current);
        }
        restartTimeoutRef.current = setTimeout(() => {
          startListening();
        }, 300);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      if (restartTimeoutRef.current) {
        clearTimeout(restartTimeoutRef.current);
      }
      try {
        if (recognition) {
          recognition.stop();
        }
      } catch (e) {
        console.log('Cleanup error:', e);
      }
    };
  }, [isEnabled, isProcessing, onVoiceInput, startListening]);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
        console.log('⏹️ Stopped listening');
      } catch (error) {
        console.error('Error stopping:', error);
      }
    }
    setIsListening(false);
  };

  // Auto-start when enabled
  useEffect(() => {
    if (isEnabled && !isListening && !isProcessing) {
      console.log('🎯 Auto-starting voice recognition...');
      if (restartTimeoutRef.current) {
        clearTimeout(restartTimeoutRef.current);
      }
      restartTimeoutRef.current = setTimeout(() => {
        startListening();
      }, 200);
    }
  }, [isEnabled, isProcessing, isListening, startListening]);

  return (
    <div className="voice-recognition">
      <h3>🎤 Voice Recognition</h3>
      <div className="voice-controls">
        <button
          onClick={isListening ? stopListening : startListening}
          disabled={!isEnabled || isProcessing}
          className={`voice-button ${isListening ? 'listening' : ''}`}
        >
          {isListening ? '🔴 Stop Listening' : '🎤 Start Speaking'}
        </button>
        
        {!isEnabled && (
          <p className="warning">⚠️ Please show your face to enable voice.</p>
        )}
        
        {isProcessing && (
          <p className="processing">⏳ Processing...</p>
        )}
        
        {error && (
          <p className="error">{error}</p>
        )}
        
        <p className="status">
          {isListening ? '🟢 Listening... Speak now!' : '⚪ Click to start speaking'}
        </p>

        {isListening && (
          <div className="listening-indicator">
            <span className="pulse-dot"></span>
            <span>🎤 Microphone active</span>
          </div>
        )}
      </div>
    </div>
  );
};

// ============ TEXT TO SPEECH COMPONENT ============
const TextToSpeech = ({ text, onSpeakComplete }) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const hasSpokenRef = useRef(false);

  const speak = useCallback(() => {
    if (!('speechSynthesis' in window)) {
      console.warn('Text-to-speech not supported');
      return;
    }

    // Cancel any ongoing speech
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // Get available voices
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(voice => 
      voice.lang === 'en-US' && voice.name.includes('Google')
    );
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => {
      setIsSpeaking(true);
      console.log('🔊 Speaking...');
    };
    
    utterance.onend = () => {
      setIsSpeaking(false);
      console.log('✅ Speaking finished');
      if (onSpeakComplete) {
        onSpeakComplete();
      }
    };
    
    utterance.onerror = (e) => {
      console.error('Speech error:', e);
      setIsSpeaking(false);
      if (onSpeakComplete) {
        onSpeakComplete();
      }
    };

    window.speechSynthesis.speak(utterance);
  }, [text, onSpeakComplete]);

  useEffect(() => {
    // Reset when new text comes
    hasSpokenRef.current = false;
  }, [text]);

  useEffect(() => {
    if (text && !hasSpokenRef.current) {
      hasSpokenRef.current = true;
      // Auto-play when text is received
      speak();
    }
  }, [text, speak]);

  const stopSpeaking = () => {
    if (window.speechSynthesis && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  return (
    <div className="text-to-speech">
      <button 
        onClick={isSpeaking ? stopSpeaking : speak}
        className={`tts-button ${isSpeaking ? 'speaking' : ''}`}
        disabled={!text}
      >
        {isSpeaking ? '⏹️ Speaking...' : '🔊 Replay'}
      </button>
      {isSpeaking && (
        <p className="speaking-indicator">🔊 Speaking...</p>
      )}
    </div>
  );
};

// ============ MAIN APP COMPONENT ============
function App() {
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [response, setResponse] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [logs, setLogs] = useState([]);

  const API_URL = 'http://35.255.235.27:8000/chat';

  const addLog = (message) => {
    setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), message }]);
  };

  const handleFaceDetected = (isMe) => {
    setIsVoiceEnabled(isMe);
    if (isMe) {
      addLog('✅ Face recognized - Voice enabled');
    } else {
      addLog('❌ Face not recognized - Voice disabled');
    }
  };

  const handleVoiceInput = (text) => {
    setTranscript(text);
    if (text.trim()) {
      setIsProcessing(true);
      addLog(`🎤 You said: ${text}`);
      sendToBackend(text);
    }
  };

  const sendToBackend = async (text) => {
    try {
      console.log('📤 Sending to backend:', text);
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: text }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('📥 Received from backend:', data);
      setResponse(data.response);
      addLog(`🤖 AI: ${data.response}`);
      setIsProcessing(false);
    } catch (error) {
      console.error('❌ Error:', error);
      addLog(`❌ Error: ${error.message}`);
      setIsProcessing(false);
      setResponse('Sorry, there was an error.');
    }
  };

  const handleSpeakComplete = () => {
    console.log('🔊 Speech complete');
    // Voice recognition will auto-restart
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>🎙️ AI Voice Assistant</h1>
        <p style={{ fontSize: '14px', opacity: 0.9 }}>
          Face detection enables voice | Llama 3.2
        </p>
      </header>
      <div className="container">
        <div className="main-section">
          <div className="camera-section">
            <Camera 
              onFaceDetected={handleFaceDetected}
              isVoiceEnabled={isVoiceEnabled}
            />
          </div>
          <div className="voice-section">
            <VoiceRecognition 
              isEnabled={isVoiceEnabled} 
              onVoiceInput={handleVoiceInput}
              isProcessing={isProcessing}
            />
          </div>
        </div>
        
        <div className="conversation-section">
          <div className="transcript">
            <h3>📝 Your Speech:</h3>
            <p>{transcript || 'Speak after face is detected...'}</p>
          </div>
          <div className="response">
            <h3>🤖 AI Response:</h3>
            {isProcessing ? (
              <p className="processing">🤔 Thinking...</p>
            ) : (
              <>
                <p>{response || 'Waiting for response...'}</p>
                {response && (
                  <TextToSpeech 
                    text={response} 
                    onSpeakComplete={handleSpeakComplete}
                  />
                )}
              </>
            )}
          </div>
        </div>
        
        <div className="logs">
          <h3>📋 Activity Log:</h3>
          <div className="log-container">
            {logs.length === 0 ? (
              <p className="no-logs">Show your face to start!</p>
            ) : (
              logs.map((log, index) => (
                <div key={index} className="log-entry">
                  <span className="log-time">{log.time}</span>
                  <span className="log-message">{log.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;