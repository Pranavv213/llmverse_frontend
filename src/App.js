import React, { useState, useRef, useEffect } from 'react';
import './App.css';

function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis)

  // API URL - using your specific backend
  const API_URL = 'https://arc-metadata-hero-address.trycloudflare.com';

  // Check if browser supports Speech Recognition
  useEffect(() => {
    // Check for Speech Recognition support
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceSupported(false);
      console.warn('Speech Recognition not supported in this browser');
    } else {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'en-US';
      
      recognitionRef.current.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map(result => result[0].transcript)
          .join('');
        
        if (event.results[0].isFinal) {
          setInput(transcript);
          // Auto-send after voice input
          setTimeout(() => {
            if (transcript.trim()) {
              sendMessageViaVoice(transcript);
            }
          }, 500);
        } else {
          setInput(transcript);
        }
      };
      
      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setError('Microphone access denied. Please allow microphone access.');
        } else if (event.error === 'no-speech') {
          setError('No speech detected. Please try again.');
        } else {
          setError(`Voice error: ${event.error}`);
        }
      };
      
      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }

    // Cleanup
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      if (synthRef.current) {
        synthRef.current.cancel();
      }
    };
  }, []);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input on load
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Speak text using Speech Synthesis
  const speakText = (text) => {
    if (!synthRef.current) return;
    
    // Cancel any ongoing speech
    synthRef.current.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    
    // Select a female voice if available
    const voices = synthRef.current.getVoices();
    const femaleVoice = voices.find(voice => voice.name.includes('Google UK') || voice.name.includes('Samantha'));
    if (femaleVoice) {
      utterance.voice = femaleVoice;
    }
    
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    
    synthRef.current.speak(utterance);
  };

  // Stop speaking
  const stopSpeaking = () => {
    if (synthRef.current) {
      synthRef.current.cancel();
      setIsSpeaking(false);
    }
  };

  // Toggle voice input
  const toggleListening = () => {
    if (!voiceSupported) {
      setError('Voice input is not supported in this browser. Please use Chrome, Edge, or Safari.');
      return;
    }
    
    if (isListening) {
      recognitionRef.current?.abort();
      setIsListening(false);
    } else {
      setError(null);
      try {
        recognitionRef.current?.start();
        setIsListening(true);
      } catch (error) {
        console.error('Error starting recognition:', error);
        setError('Could not start voice recognition. Please try again.');
      }
    }
  };

  // Send message via voice
  const sendMessageViaVoice = async (text) => {
    if (!text.trim()) return;
    
    const userMessage = { role: 'user', content: text.trim() };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: userMessage.content }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      // Add AI response
      const aiMessage = { role: 'assistant', content: data.response };
      setMessages(prev => [...prev, aiMessage]);
      
      // Speak the response
      speakText(data.response);
      
    } catch (err) {
      console.error('Error:', err);
      setError(err.message || 'Failed to get response from AI');
      
      const errorMessage = { 
        role: 'assistant', 
        content: `❌ Error: ${err.message || 'Failed to get response. Please try again.'}` 
      };
      setMessages(prev => [...prev, errorMessage]);
      
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    
    if (!input.trim()) return;
    
    // Add user message
    const userMessage = { role: 'user', content: input.trim() };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: userMessage.content }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      // Add AI response
      const aiMessage = { role: 'assistant', content: data.response };
      setMessages(prev => [...prev, aiMessage]);
      
      // Speak the response
      speakText(data.response);
      
    } catch (err) {
      console.error('Error:', err);
      setError(err.message || 'Failed to get response from AI');
      
      const errorMessage = { 
        role: 'assistant', 
        content: `❌ Error: ${err.message || 'Failed to get response. Please try again.'}` 
      };
      setMessages(prev => [...prev, errorMessage]);
      
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const clearChat = () => {
    setMessages([]);
    setError(null);
    stopSpeaking();
  };

  return (
    <div className="App">
      <div className="chat-container">
        <header className="chat-header">
          <h1>🤖 AI Voice Chat Assistant</h1>
          <p>Powered by Llama 3.2</p>
          <div className="header-buttons">
            <button onClick={clearChat} className="clear-btn">
              Clear Chat
            </button>
            {isSpeaking && (
              <button onClick={stopSpeaking} className="stop-speech-btn">
                🔇 Stop Speaking
              </button>
            )}
          </div>
        </header>
        
        <div className="messages-container">
          {messages.length === 0 ? (
            <div className="welcome-message">
              <h2>👋 Welcome!</h2>
              <p>Ask me anything using text or voice.</p>
              <div className="voice-hint">
                <p>🎤 Click the microphone button to speak</p>
                <p>🔊 I'll read the response aloud</p>
              </div>
              <p className="hint">Type your message or click the mic to get started.</p>
            </div>
          ) : (
            messages.map((msg, index) => (
              <div 
                key={index} 
                className={`message ${msg.role === 'user' ? 'user-message' : 'ai-message'}`}
              >
                <div className="message-content">
                  <span className="message-avatar">
                    {msg.role === 'user' ? '👤' : '🤖'}
                  </span>
                  <div className="message-text">
                    {msg.content}
                  </div>
                  {msg.role === 'assistant' && !msg.content.startsWith('❌') && (
                    <button 
                      onClick={() => speakText(msg.content)}
                      className="speak-message-btn"
                      title="Listen to this response"
                    >
                      🔊
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
          
          {isLoading && (
            <div className="message ai-message">
              <div className="message-content">
                <span className="message-avatar">🤖</span>
                <div className="message-text typing-indicator">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
        
        {error && (
          <div className="error-banner">
            ⚠️ {error}
          </div>
        )}
        
        <form onSubmit={sendMessage} className="input-form">
          <button 
            type="button"
            onClick={toggleListening}
            className={`mic-btn ${isListening ? 'listening' : ''}`}
            disabled={isLoading}
            title={isListening ? 'Stop listening' : 'Start voice input'}
          >
            {isListening ? '🎤' : '🎙️'}
          </button>
          
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isListening ? '🎤 Listening...' : 'Type your message...'}
            disabled={isLoading || isListening}
            className="message-input"
          />
          
          <button 
            type="submit" 
            disabled={isLoading || !input.trim() || isListening}
            className="send-btn"
          >
            {isLoading ? '⏳' : '📤'}
          </button>
        </form>
        
        {!voiceSupported && (
          <div className="warning-banner">
            ⚠️ Voice features not supported in this browser. Please use Chrome, Edge, or Safari.
          </div>
        )}
        
        <div className="status-bar">
          {isListening && <span className="status-dot listening-dot"></span>}
          {isSpeaking && <span className="status-dot speaking-dot"></span>}
          {isListening && <span className="status-text">🎤 Listening...</span>}
          {isSpeaking && !isListening && <span className="status-text">🔊 Speaking...</span>}
        </div>
      </div>
    </div>
  );
}

export default App;
