import React, { useState, useEffect, useRef } from 'react';
import {
  X, Play, Pause, SkipBack, SkipForward, Volume2, VolumeX,
  Mic, MicOff, Send, Sparkles, CheckCircle, ArrowRight, RotateCcw, Video
} from 'lucide-react';
import {
  getVisibleRoleWalkthroughs,
  getRoleWalkthrough,
  answerRoleAssistantQuery
} from '../data/roleWalkthroughs';

export default function RolePresentationVoiceAssistant({
  isOpen,
  onClose,
  currentRole = 'DOCTOR',
  isDeveloperAuthenticated = false,
  onNavigateModule,
  facilityBranding,
  isDemoSession = false
}) {
  const visibleWalkthroughs = getVisibleRoleWalkthroughs(isDeveloperAuthenticated);
  const [selectedRoleId, setSelectedRoleId] = useState(
    () => getRoleWalkthrough(currentRole, isDeveloperAuthenticated).roleId
  );
  const [activeTab, setActiveTab] = useState('PRESENTATION'); // PRESENTATION | ASSISTANT
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [voiceSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
  const [micSupported] = useState(
    () => typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
  const [isListening, setIsListening] = useState(false);
  const [questionInput, setQuestionInput] = useState('');
  const [conversation, setConversation] = useState([]);

  const recognitionRef = useRef(null);
  const slideTimerRef = useRef(null);

  const walkthrough = getRoleWalkthrough(selectedRoleId, isDeveloperAuthenticated);
  const steps = walkthrough.steps || [];
  const currentStep = steps[stepIdx] || steps[0];

  const stopSpeech = () => {
    if (slideTimerRef.current) {
      clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_e) {}
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (_e) {}
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  useEffect(() => {
    if (isOpen) {
      const target = getRoleWalkthrough(currentRole, isDeveloperAuthenticated);
      setSelectedRoleId(target.roleId);
      setStepIdx(0);
      setIsPlaying(false);
      setConversation([
        {
          sender: 'assistant',
          text: target.overviewSpeech,
          targetModule: target.targetModule,
          suggestedSteps: target.steps.map((s) => s.stepTitle)
        }
      ]);
    } else {
      stopSpeech();
      stopListening();
      setIsPlaying(false);
    }
    return () => {
      stopSpeech();
      stopListening();
    };
  }, [isOpen, currentRole, isDeveloperAuthenticated]);

  const speakText = (text, onComplete) => {
    stopSpeech();
    if (!voiceEnabled || !voiceSupported || !text) {
      if (typeof onComplete === 'function') {
        slideTimerRef.current = setTimeout(onComplete, 5500);
      }
      return;
    }

    try {
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.rate = speechRate;
      utterance.pitch = 1.0;
      utterance.lang = 'en-US';
      if (typeof onComplete === 'function') {
        utterance.onend = () => {
          slideTimerRef.current = setTimeout(onComplete, 900);
        };
        utterance.onerror = () => {
          slideTimerRef.current = setTimeout(onComplete, 4500);
        };
      }
      window.speechSynthesis.speak(utterance);
    } catch (_err) {
      if (typeof onComplete === 'function') {
        slideTimerRef.current = setTimeout(onComplete, 5500);
      }
    }
  };

  // Auto-narrate and advance presentation slides while playing
  useEffect(() => {
    if (!isOpen || activeTab !== 'PRESENTATION' || !isPlaying || !currentStep) {
      return undefined;
    }

    const introPrefix = stepIdx === 0 ? `${walkthrough.title} Walkthrough. ` : '';
    const spokenScript = `${introPrefix}${currentStep.stepTitle}. ${currentStep.narration}`;

    speakText(spokenScript, () => {
      setStepIdx((prev) => {
        if (prev + 1 < steps.length) {
          return prev + 1;
        }
        setIsPlaying(false);
        return prev;
      });
    });

    return () => {
      stopSpeech();
    };
  }, [isPlaying, stepIdx, selectedRoleId, activeTab, isOpen, voiceEnabled, speechRate]);

  if (!isOpen) return null;

  const handleSelectWalkthroughRole = (roleId) => {
    stopSpeech();
    setIsPlaying(false);
    setSelectedRoleId(roleId);
    setStepIdx(0);
    const nextW = getRoleWalkthrough(roleId, isDeveloperAuthenticated);
    setConversation([
      {
        sender: 'assistant',
        text: nextW.overviewSpeech,
        targetModule: nextW.targetModule,
        suggestedSteps: nextW.steps.map((s) => s.stepTitle)
      }
    ]);
  };

  const handleAskAssistant = (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    stopSpeech();
    setIsPlaying(false);
    const reply = answerRoleAssistantQuery(clean, selectedRoleId, isDeveloperAuthenticated);
    setConversation((prev) => [
      ...prev,
      { sender: 'user', text: clean },
      {
        sender: 'assistant',
        text: reply.answer,
        targetModule: reply.targetModule,
        suggestedSteps: reply.suggestedSteps
      }
    ]);
    setQuestionInput('');
    if (voiceEnabled && voiceSupported) {
      speakText(reply.answer);
    }
  };

  const handleToggleVoiceRecognition = () => {
    if (isListening) {
      stopListening();
      return;
    }
    if (!micSupported) return;
    stopSpeech();
    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => setIsListening(true);
      rec.onend = () => setIsListening(false);
      rec.onerror = () => setIsListening(false);
      rec.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          handleAskAssistant(transcript.trim());
        }
      };
      recognitionRef.current = rec;
      rec.start();
    } catch (_err) {
      setIsListening(false);
    }
  };

  const progressPct = steps.length > 0 ? Math.round(((stepIdx + 1) / steps.length) * 100) : 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GBS Interactive Role Walkthrough and AI Voice Assistant"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 3500,
        background: 'rgba(4, 10, 22, 0.88)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '1080px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '16px',
          overflow: 'hidden',
          border: '1.5px solid #C29B4F',
          background: '#091830',
          color: '#F7F5EF',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.92)'
        }}
      >
        {/* Top Modal Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            padding: '14px 20px',
            background: 'rgba(6, 15, 31, 0.96)',
            borderBottom: '1px solid rgba(194, 155, 79, 0.35)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '8px',
                border: '1.5px solid #C29B4F',
                background: '#091830',
                padding: '2px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <img
                src="/gbs-official-logo.png"
                alt="GBS Official Logo"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#E7CF88', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {facilityBranding?.hospitalName || 'GBS Hospital System'} • {isDemoSession ? 'Supervised Demo Guide' : 'Live Production Guide'}
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#FFFFFF' }}>
                Role Presentational Walkthrough &amp; AI Voice Assistant
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setActiveTab('PRESENTATION');
              }}
              className={activeTab === 'PRESENTATION' ? 'btn-gold' : 'btn-outline-gold'}
              style={{ padding: '6px 12px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Video size={14} /> Guided Role Presentation
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setIsPlaying(false);
                setActiveTab('ASSISTANT');
              }}
              className={activeTab === 'ASSISTANT' ? 'btn-gold' : 'btn-outline-gold'}
              style={{ padding: '6px 12px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Sparkles size={14} /> AI Voice Assistant
            </button>
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              aria-label={voiceEnabled ? 'Mute voice narration' : 'Enable voice narration'}
              className="btn-outline-gold"
              style={{ padding: '6px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              {voiceEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {voiceEnabled ? 'Voice On' : 'Muted'}
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                stopListening();
                onClose();
              }}
              aria-label="Close Role Walkthrough and AI Voice Assistant"
              className="btn-outline-gold"
              style={{ padding: '6px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <X size={15} /> Close
            </button>
          </div>
        </div>

        {/* Role Selector Strip */}
        <div
          style={{
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            padding: '10px 18px',
            background: 'rgba(9, 24, 48, 0.92)',
            borderBottom: '1px solid rgba(194, 155, 79, 0.22)'
          }}
        >
          {visibleWalkthroughs.map((rw) => {
            const active = rw.roleId === selectedRoleId;
            return (
              <button
                key={rw.roleId}
                type="button"
                onClick={() => handleSelectWalkthroughRole(rw.roleId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '5px 10px',
                  borderRadius: '999px',
                  flexShrink: 0,
                  cursor: 'pointer',
                  fontSize: '0.74rem',
                  fontWeight: active ? 700 : 500,
                  border: active ? '1.5px solid #E7CF88' : '1px solid rgba(194, 155, 79, 0.25)',
                  background: active ? '#C29B4F' : 'rgba(15, 27, 49, 0.85)',
                  color: active ? '#091830' : '#E7CF88'
                }}
              >
                <img
                  src={rw.portraitImage}
                  alt={rw.title}
                  style={{ width: '20px', height: '20px', borderRadius: '50%', objectFit: 'cover' }}
                />
                <span>{rw.title}</span>
              </button>
            );
          })}
        </div>

        {/* Main Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px' }}>
          {activeTab === 'PRESENTATION' && currentStep ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Visual Presentation Cinema Stage */}
              <div
                style={{
                  position: 'relative',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  border: '1px solid rgba(194, 155, 79, 0.45)',
                  minHeight: '280px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '22px'
                }}
              >
                <img
                  src={walkthrough.heroImage}
                  alt={walkthrough.department}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.48 }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'linear-gradient(135deg, rgba(9, 24, 48, 0.94) 10%, rgba(9, 24, 48, 0.68) 55%, rgba(9, 24, 48, 0.95) 100%)'
                  }}
                />

                <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <img
                      src={walkthrough.portraitImage}
                      alt={walkthrough.title}
                      style={{
                        width: '62px',
                        height: '62px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: '2px solid #C29B4F'
                      }}
                    />
                    <div>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '3px 9px',
                          borderRadius: '999px',
                          background: 'rgba(194, 155, 79, 0.22)',
                          border: '1px solid #C29B4F',
                          color: '#E7CF88',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          textTransform: 'uppercase'
                        }}
                      >
                        Chapter {stepIdx + 1} of {steps.length} • {walkthrough.department}
                      </span>
                      <h2 style={{ margin: '6px 0 0', fontSize: '1.35rem', fontWeight: 800, color: '#FFFFFF' }}>
                        {currentStep.stepTitle}
                      </h2>
                    </div>
                  </div>

                  {typeof onNavigateModule === 'function' && currentStep.moduleKey && (
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeech();
                        setIsPlaying(false);
                        onNavigateModule(currentStep.moduleKey);
                        onClose();
                      }}
                      className="btn-gold"
                      style={{ padding: '7px 14px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      Open This Workspace <ArrowRight size={14} />
                    </button>
                  )}
                </div>

                {/* Live Spoken Caption & Checklist Box */}
                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    marginTop: '16px',
                    padding: '16px',
                    borderRadius: '10px',
                    background: 'rgba(6, 15, 31, 0.88)',
                    border: '1px solid rgba(194, 155, 79, 0.35)'
                  }}
                >
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#E7CF88', marginBottom: '6px' }}>
                    Navigation Path: {currentStep.actionPath}
                  </div>
                  <p style={{ margin: '0 0 12px', fontSize: '0.92rem', lineHeight: 1.55, color: '#F7F5EF' }}>
                    {currentStep.narration}
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                    {(currentStep.checklist || []).map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '7px',
                          padding: '8px 10px',
                          borderRadius: '7px',
                          background: 'rgba(15, 27, 49, 0.8)',
                          border: '1px solid rgba(194, 155, 79, 0.2)',
                          fontSize: '0.78rem',
                          color: '#E7CF88'
                        }}
                      >
                        <CheckCircle size={14} style={{ color: '#34d399', flexShrink: 0, marginTop: '2px' }} />
                        <span style={{ color: '#F7F5EF' }}>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Video-Style Playback Control Bar */}
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: '12px',
                  background: 'rgba(6, 15, 31, 0.9)',
                  border: '1px solid rgba(194, 155, 79, 0.3)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ width: '100%', height: '6px', borderRadius: '999px', background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                  <div style={{ width: `${progressPct}%`, height: '100%', background: 'linear-gradient(90deg, #C29B4F, #E7CF88)', transition: 'width 0.3s ease' }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeech();
                        setStepIdx((prev) => Math.max(0, prev - 1));
                      }}
                      disabled={stepIdx === 0}
                      className="btn-outline-gold"
                      style={{ padding: '6px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <SkipBack size={14} /> Prev
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (isPlaying) {
                          stopSpeech();
                          setIsPlaying(false);
                        } else {
                          setIsPlaying(true);
                        }
                      }}
                      className="btn-gold"
                      style={{ padding: '7px 16px', fontSize: '0.82rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                      {isPlaying ? 'Pause Walkthrough' : 'Play Narrated Walkthrough'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        stopSpeech();
                        setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
                      }}
                      disabled={stepIdx >= steps.length - 1}
                      className="btn-outline-gold"
                      style={{ padding: '6px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      Next <SkipForward size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        stopSpeech();
                        setStepIdx(0);
                        setIsPlaying(true);
                      }}
                      className="btn-outline-gold"
                      style={{ padding: '6px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <RotateCcw size={13} /> Replay
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.74rem', color: '#E7CF88' }}>
                    <span>Voice Speed:</span>
                    {[0.85, 1.0, 1.15].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setSpeechRate(rate)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          border: speechRate === rate ? '1px solid #E7CF88' : '1px solid rgba(194,155,79,0.25)',
                          background: speechRate === rate ? '#C29B4F' : 'transparent',
                          color: speechRate === rate ? '#091830' : '#E7CF88',
                          fontWeight: 700,
                          cursor: 'pointer',
                          fontSize: '0.72rem'
                        }}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Chapter Quick-Select Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                {steps.map((st, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      stopSpeech();
                      setStepIdx(idx);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      cursor: 'pointer',
                      border: idx === stepIdx ? '1.5px solid #E7CF88' : '1px solid rgba(194, 155, 79, 0.22)',
                      background: idx === stepIdx ? 'rgba(194, 155, 79, 0.2)' : 'rgba(6, 15, 31, 0.72)',
                      color: '#F7F5EF'
                    }}
                  >
                    <div style={{ fontSize: '0.7rem', color: '#E7CF88', fontWeight: 700 }}>Chapter {idx + 1}</div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, marginTop: '2px' }}>{st.stepTitle}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* TAB 2: INTERACTIVE AI VOICE ASSISTANT */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '12px',
                  background: 'rgba(6, 15, 31, 0.85)',
                  border: '1px solid rgba(194, 155, 79, 0.35)'
                }}
              >
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#E7CF88', marginBottom: '8px' }}>
                  Suggested Questions for {walkthrough.title}:
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {(walkthrough.quickQuestions || []).map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleAskAssistant(q)}
                      className="btn-outline-gold"
                      style={{ padding: '5px 10px', fontSize: '0.74rem' }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Conversation History */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  maxHeight: '300px',
                  overflowY: 'auto',
                  padding: '12px',
                  borderRadius: '12px',
                  background: 'rgba(6, 15, 31, 0.7)',
                  border: '1px solid rgba(194, 155, 79, 0.22)'
                }}
              >
                {conversation.map((msg, idx) => (
                  <div
                    key={idx}
                    style={{
                      alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '88%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background:
                        msg.sender === 'user'
                          ? 'rgba(194, 155, 79, 0.24)'
                          : 'rgba(15, 27, 49, 0.92)',
                      border:
                        msg.sender === 'user'
                          ? '1px solid #C29B4F'
                          : '1px solid rgba(231, 207, 136, 0.3)',
                      fontSize: '0.84rem',
                      lineHeight: 1.5
                    }}
                  >
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#E7CF88', marginBottom: '4px', textTransform: 'uppercase' }}>
                      {msg.sender === 'user' ? 'You' : 'GBS AI Voice Guide'}
                    </div>
                    <div style={{ color: '#F7F5EF' }}>{msg.text}</div>
                    {msg.sender === 'assistant' && Array.isArray(msg.suggestedSteps) && msg.suggestedSteps.length > 0 && (
                      <ul style={{ margin: '8px 0 6px 18px', padding: 0, fontSize: '0.78rem', color: '#E7CF88' }}>
                        {msg.suggestedSteps.map((s, si) => (
                          <li key={si}>{s}</li>
                        ))}
                      </ul>
                    )}
                    {msg.sender === 'assistant' && (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => speakText(msg.text)}
                          className="btn-outline-gold"
                          style={{ padding: '3px 9px', fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Volume2 size={12} /> Read Aloud
                        </button>
                        {typeof onNavigateModule === 'function' && msg.targetModule && (
                          <button
                            type="button"
                            onClick={() => {
                              stopSpeech();
                              onNavigateModule(msg.targetModule);
                              onClose();
                            }}
                            className="btn-gold"
                            style={{ padding: '3px 9px', fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          >
                            Open Module <ArrowRight size={12} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Voice + Text Ask Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskAssistant(questionInput);
                }}
                style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
              >
                {micSupported && (
                  <button
                    type="button"
                    onClick={handleToggleVoiceRecognition}
                    aria-label={isListening ? 'Stop voice listening' : 'Ask by voice using microphone'}
                    className={isListening ? 'btn-gold' : 'btn-outline-gold'}
                    style={{ padding: '10px 14px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
                  >
                    {isListening ? <MicOff size={15} /> : <Mic size={15} />}
                    {isListening ? 'Listening...' : 'Speak'}
                  </button>
                )}
                <input
                  type="text"
                  placeholder="Ask how to perform any hospital task (e.g. register patient, dispense medicine, collect MoMo)..."
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: 'rgba(6, 15, 31, 0.92)',
                    border: '1px solid rgba(194, 155, 79, 0.4)',
                    color: '#FFFFFF',
                    fontSize: '0.86rem'
                  }}
                />
                <button
                  type="submit"
                  className="btn-gold"
                  style={{ padding: '10px 16px', fontSize: '0.82rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
                >
                  <Send size={14} /> Ask Guide
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
