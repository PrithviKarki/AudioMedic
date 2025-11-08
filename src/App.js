import React, { useState, useRef, useEffect } from 'react';
import { Mic, Upload, StopCircle, Loader2, FileAudio, AlertCircle } from 'lucide-react';
import './App.css';

export default function App() {
  const [isRecording, setIsRecording] = useState(false);
  const [audioFile, setAudioFile] = useState(null);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [medicalAdvice, setMedicalAdvice] = useState('');
  const [loading, setLoading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState('');
  const [recordingTime, setRecordingTime] = useState(0);
  
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const recognitionRef = useRef(null);
  const audioElementRef = useRef(null);
  const audioUrlRef = useRef(null);

  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcriptPart = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += transcriptPart + ' ';
          } else {
            interim += transcriptPart;
          }
        }

        if (final) {
          setTranscript(prev => prev + final);
        }
        setInterimTranscript(interim);
      };

      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        if (event.error === 'not-allowed') {
          setError('Microphone access denied. Please allow microphone access in your browser settings.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setError(`Speech recognition error: ${event.error}. Try refreshing the page.`);
        }
      };

      recognitionRef.current.onend = () => {
        setInterimTranscript('');
        if (transcribing) {
          setTranscribing(false);
        }
      };
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, [transcribing]);

  const startRecording = async () => {
    setError('');
    setTranscript('');
    setInterimTranscript('');
    setMedicalAdvice('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 44100
        } 
      });
      
      mediaRecorderRef.current = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4'
      });
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = () => {
        const mimeType = mediaRecorderRef.current.mimeType;
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        const audioFile = new File([audioBlob], 'recording.webm', { type: mimeType });
        setAudioFile(audioFile);
        
        if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = URL.createObjectURL(audioBlob);
        
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start(100);
      setIsRecording(true);
      setRecordingTime(0);
      
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
        } catch (e) {
          console.error('Recognition start error:', e);
        }
      }

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Microphone error:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setError('Microphone access denied. Please click the camera/microphone icon in your browser address bar and allow access, then try again.');
      } else if (err.name === 'NotFoundError') {
        setError('No microphone found. Please connect a microphone and try again.');
      } else {
        setError('Failed to access microphone: ' + err.message);
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          console.error('Recognition stop error:', e);
        }
      }
      setInterimTranscript('');
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      setAudioFile(file);
      setError('');
      setMedicalAdvice('');
      setTranscript('');
      
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = URL.createObjectURL(file);
    }
  };

  const transcribeAudioFile = async () => {
    if (!audioFile || !recognitionRef.current) {
      setError('Speech recognition not available. Please use Chrome or Edge browser.');
      return;
    }

    setTranscribing(true);
    setError('');
    setTranscript('');
    setInterimTranscript('');

    try {
      const audio = new Audio(audioUrlRef.current);
      audioElementRef.current = audio;
      
      audio.crossOrigin = 'anonymous';
      
      await new Promise((resolve, reject) => {
        audio.onloadedmetadata = resolve;
        audio.onerror = reject;
        audio.load();
      });

      try {
        recognitionRef.current.start();
      } catch (e) {
        if (e.name !== 'InvalidStateError') {
          throw e;
        }
      }

      await new Promise(resolve => setTimeout(resolve, 500));

      await audio.play();

      audio.onended = () => {
        setTimeout(() => {
          try {
            if (recognitionRef.current) {
              recognitionRef.current.stop();
            }
          } catch (e) {
            console.error('Error stopping recognition:', e);
          }
          setTranscribing(false);
        }, 2000);
      };

      audio.onerror = (e) => {
        console.error('Audio playback error:', e);
        setError('Failed to play audio. Make sure the file format is supported (MP3, WAV, M4A, OGG).');
        setTranscribing(false);
      };
      
    } catch (err) {
      console.error('Transcription error:', err);
      setError('Failed to transcribe audio. Make sure your system volume is up and try playing the audio through your speakers while recording with the microphone instead.');
      setTranscribing(false);
    }
  };

  const analyzeMedical = async () => {
    if (!transcript.trim()) {
      setError('Please record audio or enter a transcript first.');
      return;
    }

    setLoading(true);
    setError('');
    setMedicalAdvice('');

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'YOUR_CLAUDE_API_KEY_HERE', // ← ADD YOUR FRIEND'S CLAUDE API KEY HERE
          'anthropic-version': '2023-06-01' // ← ADD THIS LINE TOO
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 1000,
          messages: [
            {
              role: 'user',
              content: `You are a medical advisory assistant. Based on the following transcript of a patient describing their symptoms or medical concerns, provide:

1. **Summary of Key Symptoms/Concerns**: Briefly list what was mentioned
2. **Possible Conditions**: List potential conditions or explanations (clearly labeled as possibilities, not definitive diagnoses)
3. **General Medical Advice**: Practical recommendations for self-care
4. **When to Seek Care**: Clear guidance on when professional medical attention is needed

IMPORTANT: Always include a disclaimer that this is not a substitute for professional medical advice and the person should consult with a healthcare provider for proper diagnosis and treatment.

Transcript:
${transcript}`
            }
          ]
        })
      });

      const data = await response.json();
      const advice = data.content
        .filter(item => item.type === 'text')
        .map(item => item.text)
        .join('\n');

      setMedicalAdvice(advice);
    } catch (err) {
      setError('Failed to analyze transcript. Please check your connection and try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const reset = () => {
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current = null;
    }
    if (recognitionRef.current && transcribing) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error('Error stopping recognition:', e);
      }
    }
    
    setAudioFile(null);
    setTranscript('');
    setInterimTranscript('');
    setMedicalAdvice('');
    setError('');
    setRecordingTime(0);
    setTranscribing(false);
    
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  };

  const isSpeechRecognitionSupported = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;

  return (
    <div className="app-container">
      <div className="content-wrapper">
        <div className="card">
          <div className="header">
            <h1>Medical Audio Advisory Agent</h1>
            <p>Record or upload audio, get automatic transcription, and receive medical insights</p>
          </div>

          {!isSpeechRecognitionSupported && (
            <div className="warning-box">
              <p><strong>Note:</strong> Your browser doesn't support automatic speech recognition. Please use Chrome or Edge for automatic transcription.</p>
            </div>
          )}

          <div className="info-box">
            <p><strong>💡 Tips:</strong> For best results with live recording, speak clearly and ensure you're in a quiet environment. For uploaded files, make sure your system volume is up so the browser can capture the audio playback.</p>
          </div>

          <div className="grid">
            <div className="upload-box">
              <FileAudio className="icon" />
              <h3>Upload Audio File</h3>
              <p>Supports MP3, WAV, M4A, OGG</p>
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="file-input"
                id="audio-upload"
                disabled={isRecording || transcribing}
              />
              <label htmlFor="audio-upload" className="file-label">
                <Upload className="small-icon" />
                Choose File
              </label>
              {audioFile && !isRecording && (
                <div className="file-info">
                  <p>✓ {audioFile.name}</p>
                  <button
                    onClick={transcribeAudioFile}
                    disabled={transcribing || isRecording || !isSpeechRecognitionSupported}
                    className="btn btn-success"
                  >
                    {transcribing ? (
                      <>
                        <Loader2 className="small-icon spinner" />
                        Transcribing...
                      </>
                    ) : (
                      <>
                        <FileAudio className="small-icon" />
                        Transcribe Audio
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="record-box">
              <Mic className="icon" />
              <h3>Record Live Audio</h3>
              <p>{isSpeechRecognitionSupported ? 'Auto-transcription enabled' : 'Manual transcription required'}</p>
              {!isRecording ? (
                <button
                  onClick={startRecording}
                  disabled={transcribing || !isSpeechRecognitionSupported}
                  className="btn btn-danger"
                >
                  <Mic className="small-icon" />
                  Start Recording
                </button>
              ) : (
                <div>
                  <p className="recording-status">
                    Recording: {formatTime(recordingTime)}
                  </p>
                  <button
                    onClick={stopRecording}
                    className="btn btn-secondary"
                  >
                    <StopCircle className="small-icon" />
                    Stop Recording
                  </button>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="error-box">
              <AlertCircle className="small-icon" style={{marginTop: '2px', flexShrink: 0}} />
              <p>{error}</p>
            </div>
          )}

          <div className="transcript-container">
            <label className="transcript-label">
              Transcript {(isRecording || transcribing) && '(Live)'}
            </label>
            <textarea
              value={transcript + (interimTranscript ? ' ' + interimTranscript : '')}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Transcript will appear here as you record or transcribe, or you can type/paste manually..."
              className="transcript-textarea"
              disabled={isRecording || transcribing}
            />
            {(interimTranscript || transcribing) && (
              <p className="transcript-hint">
                {transcribing ? 'Transcribing audio file... (Make sure your volume is up)' : 'Listening...'}
              </p>
            )}
          </div>

          <div className="button-group">
            <button
              onClick={analyzeMedical}
              disabled={!transcript.trim() || loading || isRecording || transcribing}
              className="btn btn-primary btn-full"
            >
              {loading ? (
                <>
                  <Loader2 className="small-icon spinner" />
                  Analyzing...
                </>
              ) : (
                'Analyze Transcript'
              )}
            </button>
            <button
              onClick={reset}
              disabled={isRecording || transcribing}
              className="btn btn-outline"
            >
              Reset
            </button>
          </div>

          {medicalAdvice && (
            <div className="results-section">
              <div className="result-card result-card-success">
                <h2>🩺 Medical Advisory</h2>
                <div className="result-content">
                  {medicalAdvice}
                </div>
              </div>

              <div className="result-card result-card-warning">
                <p style={{fontSize: '14px', color: '#92400e'}}>
                  <strong>⚠️ Important Disclaimer:</strong> This tool provides general information only and is not a substitute for professional medical advice, diagnosis, or treatment. Always seek the advice of qualified healthcare providers with any questions you may have regarding a medical condition. Never disregard professional medical advice or delay seeking it because of information from this tool.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}