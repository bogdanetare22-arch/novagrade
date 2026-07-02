import React, { useState, useEffect, useRef } from 'react';
import { Clock, Play, Pause, RotateCcw, AlertTriangle, ShieldCheck, Bell } from 'lucide-react';

interface TimerProps {
  onLogAudit: (action: 'SISTEM', actor: string, details: string) => void;
}

export default function Timer({ onLogAudit }: TimerProps) {
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [examLabel, setExamLabel] = useState('Examen Național 2026');
  
  const [isRunning, setIsRunning] = useState(false);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Milestone triggers
  const [milestone30Hit, setMilestone30Hit] = useState(false);
  const [milestone5Hit, setMilestone5Hit] = useState(false);
  const [milestone0Hit, setMilestone0Hit] = useState(false);

  // Active overlay state (can be 30, 5, 0 or null)
  const [activeOverlay, setActiveOverlay] = useState<30 | 5 | 0 | null>(null);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Play a customizable beep using browser AudioContext synthesized sine waves
  const playBeep = (freq = 880, duration = 0.4, count = 3) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      let time = ctx.currentTime;

      for (let i = 0; i < count; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.type = 'sine';
        osc.frequency.value = freq;
        
        gain.gain.setValueAtTime(0.4, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
        
        osc.start(time);
        osc.stop(time + duration);
        time += duration + 0.15;
      }
    } catch (e) {
      console.warn('Web Audio beep failed:', e);
    }
  };

  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          const remaining = totalSeconds - next;

          // Check Milestones
          if (remaining === 1800 && !milestone30Hit) { // 30 minutes left
            setMilestone30Hit(true);
            playBeep(660, 0.4, 2);
            setActiveOverlay(30);
            onLogAudit('SISTEM', 'Timer', 'Alertă: 30 de minute rămase de lucru!');
          } else if (remaining === 300 && !milestone5Hit) { // 5 minutes left
            setMilestone5Hit(true);
            playBeep(440, 0.3, 4);
            setActiveOverlay(5);
            onLogAudit('SISTEM', 'Timer', 'Alertă critică: 5 minute rămase!');
          } else if (remaining <= 0) { // Time expired
            setIsRunning(false);
            if (timerRef.current) clearInterval(timerRef.current);
            if (!milestone0Hit) {
              setMilestone0Hit(true);
              playBeep(220, 1.0, 5);
              setActiveOverlay(0);
              onLogAudit('SISTEM', 'Timer', 'Examen încheiat — timpul de lucru a expirat');
            }
            return totalSeconds;
          }
          return next;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, totalSeconds, milestone30Hit, milestone5Hit, milestone0Hit]);

  const handleStart = () => {
    if (isRunning) return;
    if (elapsedSeconds === 0) {
      setTotalSeconds(durationMinutes * 60);
      setMilestone30Hit(false);
      setMilestone5Hit(false);
      setMilestone0Hit(false);
    }
    setIsRunning(true);
    onLogAudit('SISTEM', 'Admin', `Timer examen pornit: "${examLabel}" (${durationMinutes} min)`);
  };

  const handlePause = () => {
    setIsRunning(false);
    onLogAudit('SISTEM', 'Admin', `Timer examen pus în pauză`);
  };

  const handleReset = () => {
    setIsRunning(false);
    setElapsedSeconds(0);
    setTotalSeconds(0);
    setMilestone30Hit(false);
    setMilestone5Hit(false);
    setMilestone0Hit(false);
    setActiveOverlay(null);
    onLogAudit('SISTEM', 'Admin', `Timer resetat`);
  };

  const formatTime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0
      ? `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
      : `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const progressPercent = totalSeconds > 0 ? (elapsedSeconds / totalSeconds) * 100 : 0;
  const remainingPercent = Math.max(0, 100 - progressPercent);

  return (
    <div className="space-y-6">
      <div className="bg-cyan-950/30 border border-cyan-800/40 p-6 rounded-2xl">
        <h3 className="text-sm font-extrabold text-cyan-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Clock className="w-5 h-5 text-cyan-400" /> Timer Examen — Vizibil Supraveghetori
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Durata Examen (minute)</label>
            <input
              type="number"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Math.max(1, parseInt(e.target.value) || 0))}
              disabled={elapsedSeconds > 0}
              className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Denumire Examen</label>
            <input
              type="text"
              value={examLabel}
              onChange={(e) => setExamLabel(e.target.value)}
              disabled={elapsedSeconds > 0}
              className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
          <div className="flex items-end gap-2">
            {!isRunning ? (
              <button
                onClick={handleStart}
                className="flex-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2.5 rounded-lg text-sm transition flex items-center justify-center gap-2 h-[42px]"
              >
                <Play className="w-4 h-4" /> Start
              </button>
            ) : (
              <button
                onClick={handlePause}
                className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 rounded-lg text-sm transition flex items-center justify-center gap-2 h-[42px]"
              >
                <Pause className="w-4 h-4" /> Pauză
              </button>
            )}
            <button
              onClick={handleReset}
              className="bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold py-2.5 px-4 rounded-lg text-sm transition flex items-center justify-center h-[42px]"
              title="Resetează timer"
            >
              <RotateCcw className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Big Display */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-8 flex flex-col items-center justify-center gap-4">
        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
          {elapsedSeconds > 0 ? examLabel : 'Timer Configurat'}
        </p>
        <div className={`text-8xl font-black font-mono tracking-tight transition-colors duration-300 ${
          remainingSeconds === 0 && elapsedSeconds > 0
            ? 'text-rose-500 animate-pulse'
            : remainingSeconds < 600 && elapsedSeconds > 0
              ? 'text-amber-500'
              : 'text-white'
        }`}>
          {elapsedSeconds > 0 ? formatTime(remainingSeconds) : formatTime(durationMinutes * 60)}
        </div>
        <div className="w-full max-w-lg bg-slate-900 rounded-full h-3 overflow-hidden border border-slate-800">
          <div
            className={`h-3 rounded-full transition-all duration-1000 ${
              remainingSeconds === 0 ? 'bg-rose-500' : remainingSeconds < 600 ? 'bg-amber-500' : 'bg-cyan-500'
            }`}
            style={{ width: `${elapsedSeconds > 0 ? remainingPercent : 100}%` }}
          />
        </div>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
          {remainingSeconds === 0 && elapsedSeconds > 0
            ? '⏰ TIMP EXPIRAT'
            : remainingSeconds < 600 && elapsedSeconds > 0
              ? '⚠️ SUB 10 MINUTE RĂMASE'
              : isRunning
                ? 'Examen în desfășurare…'
                : elapsedSeconds > 0
                  ? 'Examen în pauză'
                  : 'Așteptare start'}
        </p>
      </div>

      {/* Statistics Milestones */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-emerald-950/30 border border-emerald-900/40 p-4 rounded-xl text-center">
          <p className="text-[10px] font-bold text-emerald-400 uppercase">Timp scurs</p>
          <p className="text-xl font-black text-white font-mono mt-1">{formatTime(elapsedSeconds)}</p>
        </div>
        <div className="bg-cyan-950/30 border border-cyan-900/40 p-4 rounded-xl text-center">
          <p className="text-[10px] font-bold text-cyan-400 uppercase">Timp rămas</p>
          <p className="text-xl font-black text-white font-mono mt-1">
            {elapsedSeconds > 0 ? formatTime(remainingSeconds) : formatTime(durationMinutes * 60)}
          </p>
        </div>
        <div className="bg-amber-950/30 border border-amber-900/40 p-4 rounded-xl text-center">
          <p className="text-[10px] font-bold text-amber-400 uppercase">Progres</p>
          <p className="text-xl font-black text-white font-mono mt-1">{Math.round(progressPercent)}%</p>
        </div>
        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Stare comisie</p>
          <p className="text-sm font-black text-white mt-1">
            {isRunning ? 'Activ' : elapsedSeconds > 0 ? 'Pauză' : 'Oprit'}
          </p>
        </div>
      </div>

      {/* Big Milestone Overlay Modals */}
      {activeOverlay !== null && (
        <div className="fixed inset-0 z-[500] bg-slate-950/96 flex items-center justify-center p-4">
          <div className={`max-w-2xl w-full border-2 rounded-3xl shadow-2xl p-8 text-center space-y-6 animate-scaleIn ${
            activeOverlay === 30
              ? 'bg-amber-950 border-amber-500'
              : activeOverlay === 5
                ? 'bg-rose-950 border-rose-500'
                : 'bg-slate-900 border-slate-600'
          }`}>
            <div className={`w-20 h-20 rounded-full flex items-center justify-center text-4xl mx-auto border-2 ${
              activeOverlay === 30
                ? 'bg-amber-500/20 text-amber-400 border-amber-500 animate-bounce'
                : activeOverlay === 5
                  ? 'bg-rose-500/20 text-rose-400 border-rose-500 animate-pulse'
                  : 'bg-slate-700/50 text-slate-300 border-slate-600'
            }`}>
              <Bell className="w-10 h-10" />
            </div>

            <h2 className={`text-3xl font-black tracking-tight ${
              activeOverlay === 30
                ? 'text-amber-300'
                : activeOverlay === 5
                  ? 'text-rose-300'
                  : 'text-white'
            }`}>
              {activeOverlay === 30
                ? 'AU MAI RĂMAS 30 MINUTE'
                : activeOverlay === 5
                  ? '⚠️ ATENȚIE — 5 MINUTE FINALE'
                  : 'EXAMENUL S-A ÎNCHEIAT'}
            </h2>

            <p className="text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
              {activeOverlay === 30
                ? 'Candidații mai au 30 de minute de lucru. Informați verbal clasa și pregătiți colile de predare.'
                : activeOverlay === 5
                  ? 'Au mai rămas 5 MINUTE. Candidații trebuie să oprească orice modificări ale textelor.'
                  : 'Timpul oficial de lucru a expirat. Toți candidații trebuie să lase pixurile jos imediat.'}
            </p>

            <div className={`border rounded-2xl p-5 text-left space-y-2 text-xs ${
              activeOverlay === 30
                ? 'bg-slate-950/80 border-amber-800 text-slate-300'
                : activeOverlay === 5
                  ? 'bg-slate-950/80 border-rose-800 text-slate-300'
                  : 'bg-slate-950/80 border-slate-700 text-slate-300'
            }`}>
              <p className={`font-bold mb-2 uppercase tracking-wide flex items-center gap-1 ${
                activeOverlay === 30 ? 'text-amber-400' : activeOverlay === 5 ? 'text-rose-400' : 'text-slate-300'
              }`}>
                <AlertTriangle className="w-4 h-4 shrink-0" /> Instrucțiuni pentru Supraveghetori:
              </p>
              {activeOverlay === 30 && (
                <ul className="list-disc pl-4 space-y-1 text-slate-300">
                  <li>Informați verbal elevii: <em>"Au rămas 30 de minute!"</em></li>
                  <li>Nu se mai permite intrarea sau părăsirea sălii decât cu predarea tezei.</li>
                  <li>Verificați că etichetele cu coduri de bare sunt atașate corect pe colțurile paginilor.</li>
                </ul>
              )}
              {activeOverlay === 5 && (
                <ul className="list-disc pl-4 space-y-1 text-slate-300">
                  <li>Anunțați verbal: <em>"Mai aveți 5 minute! Opriți orice adăugare de text!"</em></li>
                  <li>Pregătiți catalogul de predare pentru semnături.</li>
                  <li>Rugați candidații să împăturească teza și să se asigure de anonimizarea numelui.</li>
                </ul>
              )}
              {activeOverlay === 0 && (
                <ul className="list-disc pl-4 space-y-1 text-slate-400">
                  <li>Ordonați verbal: <em>"Examenul s-a încheiat! Puneți pixurile jos!"</em></li>
                  <li>Colectați tezele de la bănci. Verificați corespondența cu numărul de pagini înscrise.</li>
                  <li>Fiecare candidat semnează catalogul de prezență pentru predare.</li>
                  <li>Sigilați plicul cu teze și predați-l comisiei centrale de scanare.</li>
                </ul>
              )}
            </div>

            <button
              onClick={() => setActiveOverlay(null)}
              className="bg-white hover:bg-slate-100 text-slate-900 font-black px-10 py-3 rounded-xl text-sm transition shadow-lg w-full sm:w-auto"
            >
              Confirmat — Continuăm
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
