import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI } from "@google/genai";
import { 
  Bell, 
  Clock, 
  BarChart2, 
  TrendingUp, 
  Award, 
  Settings, 
  Play, 
  RotateCcw,
  CheckCircle,
  AlertCircle,
  Sparkles,
  Zap,
  BrainCircuit,
  MessageSquareMore,
  X,
  ArrowUp,
  ArrowDown,
  AlertTriangle
} from 'lucide-react';

// --- Types & Constants ---

type Proficiency = 'GREEN' | 'ORANGE' | 'RED';
type Level = 'PEMULA' | 'MENENGAH' | 'MAHIR';

interface LetterStat {
  attempts: number;
  errors: number;
}

interface SessionResult {
  id: number;
  wpm: number;
  accuracy: number;
  date: string;
}

interface UserState {
  level: Level;
  history: SessionResult[];
  timeRemaining: number; // in seconds
  targetDuration: number; // in seconds
  letterStats: Record<string, LetterStat>;
  totalSessions: number;
}

const INITIAL_STATE: UserState = {
  level: 'PEMULA',
  history: [],
  timeRemaining: 30 * 60,
  targetDuration: 30 * 60,
  letterStats: {},
  totalSessions: 0,
};

// Updated Curriculum per user request (Drills for Pemula)
const LEVELS: Record<Level, string[]> = {
  PEMULA: [
    "ffff jjjj dddd kkkk ssss llll aaaa ;;;;",
    "asdf jkl; asdf jkl; fdsa ;lkj",
    "fjfj dkdk slsl a;a; fjdk sla;",
    "jafaj kadak ladal safas",
    "ada apa saja lada kaca jala fasa",
    "aaaa ssss dddd ffff jjjj kkkk llll ;;;;"
  ],
  MENENGAH: [
    "Gajah itu duduk di atas batu besar.",
    "Jalan kaki ke pasar membeli buah naga.",
    "Hujan turun rintik membasahi tanah kering.",
    "Si kancil anak nakal suka mencuri timun.",
    "Lampu merah berhenti, lampu hijau jalan."
  ],
  MAHIR: [
    "Fungsi f(x) = 2x + 5 adalah persamaan linear sederhana.",
    "Jangan lupa: 'Password' Anda harus > 8 karakter & unik!",
    "PT. Kereta Api Indonesia (Persero) melayani rute Jawa & Sumatera.",
    "HTML5, CSS3, dan ES6+ adalah standar web development 2024.",
    "Harga saham BBCA naik 2.5% menjadi Rp9.850 per lembar."
  ]
};

const KEYBOARD_LAYOUT = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/']
];

// --- Helper Functions ---

const getProficiencyColor = (char: string, stats: Record<string, LetterStat>): string => {
  const stat = stats[char.toLowerCase()];
  if (!stat || stat.attempts < 5) return 'bg-orange-500/20 text-orange-400 border-orange-500/50'; 
  const errorRate = stat.errors / stat.attempts;
  if (errorRate > 0.1) return 'bg-red-500/20 text-red-400 border-red-500/50'; 
  if (errorRate > 0.05) return 'bg-orange-500/20 text-orange-400 border-orange-500/50'; 
  return 'bg-green-500/20 text-green-400 border-green-500/50'; 
};

// --- Components ---

const ResetConfirmationModal = ({ isOpen, onClose, onConfirm }: { isOpen: boolean, onClose: () => void, onConfirm: () => void }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[110]">
            <div className="bg-gray-800 border border-red-500/30 p-6 rounded-2xl max-w-sm w-full shadow-2xl relative animate-fade-in transform scale-100">
                <div className="flex flex-col items-center text-center gap-4">
                    <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center">
                        <AlertTriangle className="w-6 h-6 text-red-500" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-white mb-2">Reset Progres?</h3>
                        <p className="text-gray-400 text-sm leading-relaxed">
                            Yakin mau kehilangan progres belajarmu yang sudah sampai sejauh ini? Data tidak bisa dikembalikan.
                        </p>
                    </div>
                    <div className="flex gap-3 w-full mt-2">
                        <button 
                            onClick={onClose} 
                            className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm font-medium transition-colors"
                        >
                            Batal
                        </button>
                        <button 
                            onClick={onConfirm} 
                            className="flex-1 bg-red-600 hover:bg-red-500 text-white py-2 rounded-lg text-sm font-medium transition-colors"
                        >
                            Ya, Reset
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const AIAnalysisModal = ({ isOpen, onClose, state }: { isOpen: boolean, onClose: () => void, state: UserState }) => {
    const [feedback, setFeedback] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (isOpen && !feedback) {
            analyze();
        }
    }, [isOpen]);

    const analyze = async () => {
        if (!process.env.API_KEY) {
            setFeedback("API Key tidak ditemukan.");
            return;
        }
        setLoading(true);
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            const worstKeys = Object.entries(state.letterStats)
                .sort((a, b) => (b[1].errors / (b[1].attempts || 1)) - (a[1].errors / (a[1].attempts || 1)))
                .slice(0, 3)
                .filter(k => k[1].errors > 0)
                .map(k => k[0].toUpperCase());

            const prompt = `
                Sebagai instruktur mengetik, berikan analisis singkat (maks 2 kalimat) untuk siswa level ${state.level}.
                WPM Terakhir: ${state.history.length > 0 ? state.history[state.history.length-1].wpm : 0}.
                Huruf Lemah: ${worstKeys.join(', ') || 'Tidak ada'}.
                Gunakan bahasa Indonesia yang santai tapi instruktif.
            `;
            const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
            setFeedback(response.text);
        } catch (e) {
            setFeedback("Gagal menghubungi AI.");
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100]">
            <div className="bg-gray-800 border border-indigo-500/50 p-6 rounded-2xl max-w-md w-full shadow-2xl relative animate-fade-in">
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-white"><X className="w-5 h-5"/></button>
                <div className="flex items-center gap-3 mb-4 text-indigo-400">
                    <Sparkles className="w-6 h-6" />
                    <h3 className="text-lg font-bold">Analisis AI Gemini</h3>
                </div>
                <div className="bg-gray-900/50 p-4 rounded-xl border border-gray-700 min-h-[100px] flex items-center justify-center">
                    {loading ? (
                        <div className="flex gap-2 text-indigo-300 text-sm animate-pulse">
                            <BrainCircuit className="w-5 h-5" /> Menganalisis pola jari...
                        </div>
                    ) : (
                        <p className="text-gray-200 text-sm leading-relaxed text-center">{feedback}</p>
                    )}
                </div>
                <div className="mt-4 text-center">
                    <button onClick={onClose} className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2 rounded-full text-sm font-medium transition-colors">
                        Siap Latihan Lagi
                    </button>
                </div>
            </div>
        </div>
    )
}

const TopBar = ({ 
    state, 
    sessionStats, 
    onOpenAI 
}: { 
    state: UserState, 
    sessionStats: { wpm: number, accuracy: number },
    onOpenAI: () => void
}) => {
  // Logic for Accuracy Trend
  const lastHistoryItem = state.history.length > 0 ? state.history[state.history.length - 1] : null;
  const isBetter = lastHistoryItem ? sessionStats.accuracy >= lastHistoryItem.accuracy : true;
  const showTrend = state.history.length > 0;

  return (
    <div className="bg-gray-900 border-b border-gray-800 p-4 flex items-center justify-between sticky top-0 z-40 h-16">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
           <div className="bg-blue-600 p-1.5 rounded-lg">
             <Zap className="w-5 h-5 text-white" fill="currentColor" />
           </div>
           <h1 className="text-lg font-bold text-white tracking-tight">Guru Ketik <span className="text-blue-500 text-xs font-mono ml-1">v2.0</span></h1>
        </div>
      </div>

      {/* Center Stats */}
      <div className="absolute left-1/2 -translate-x-1/2 flex gap-8">
           <div className="text-center">
               <div className="text-[10px] text-gray-500 font-bold tracking-widest uppercase">WPM</div>
               <div className="text-2xl font-mono font-bold text-blue-400 leading-none">{sessionStats.wpm}</div>
           </div>
           <div className="text-center">
               <div className="text-[10px] text-gray-500 font-bold tracking-widest uppercase flex items-center justify-center gap-1">
                   AKURASI
                   {/* Trend Indicator */}
                   {showTrend && (
                       <span className={`flex items-center ${isBetter ? 'text-green-500' : 'text-red-500'}`} title={isBetter ? 'Meningkat dari sesi sebelumnya' : 'Menurun dari sesi sebelumnya'}>
                           {isBetter ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                       </span>
                   )}
               </div>
               <div className={`text-2xl font-mono font-bold leading-none ${sessionStats.accuracy > 95 ? 'text-green-400' : 'text-yellow-400'}`}>
                   {sessionStats.accuracy}%
               </div>
           </div>
      </div>

      <div className="flex items-center gap-3">
          {/* Level Badge */}
          <div className="px-3 py-1 rounded-full bg-gray-800 border border-gray-700 text-xs text-gray-300 font-medium">
              {state.level}
          </div>
          
          {/* AI Message Button */}
          <button 
            onClick={onOpenAI}
            className="flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white px-3 py-1.5 rounded-full text-xs font-bold transition-all shadow-lg shadow-indigo-500/20"
          >
              <MessageSquareMore className="w-4 h-4" />
              <span>Analisis</span>
          </button>
      </div>
    </div>
  );
};

const CompactGraph = ({ history }: { history: SessionResult[] }) => {
  const maxWpm = Math.max(...history.map(h => h.wpm), 60); 
  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700 shadow-md flex-1 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
          <TrendingUp className="w-3 h-3" /> Grafik WPM
        </h2>
      </div>
      <div className="flex-1 flex items-end gap-1 justify-between min-h-[100px]">
        {history.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center text-gray-600 text-xs">Belum ada data</div>
        ) : (
            history.slice(-10).map((session) => (
                <div key={session.id} className="flex-1 flex flex-col items-center gap-0.5 group cursor-help">
                    <div className="w-full bg-blue-500/50 hover:bg-blue-400 rounded-t-sm transition-all relative" style={{ height: `${(session.wpm / maxWpm) * 100}%` }}>
                        <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 border border-gray-600 text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 whitespace-nowrap z-50 pointer-events-none">
                            {session.wpm} WPM
                        </div>
                    </div>
                </div>
            ))
        )}
      </div>
    </div>
  );
};

const VisualKeyboard = ({ activeChar, letterStats }: { activeChar: string, letterStats: Record<string, LetterStat> }) => {
  return (
    <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 shadow-lg w-full">
       <div className="flex justify-between items-center mb-3">
         <h3 className="text-gray-500 text-[10px] font-bold tracking-widest uppercase">Visual Map</h3>
         <div className="flex gap-2 text-[10px]">
            <div className="flex items-center gap-1"><div className="w-2 h-2 bg-green-500/20 border border-green-500 rounded-full"></div> Ok</div>
            <div className="flex items-center gap-1"><div className="w-2 h-2 bg-orange-500/20 border border-orange-500 rounded-full"></div> Med</div>
            <div className="flex items-center gap-1"><div className="w-2 h-2 bg-red-500/20 border border-red-500 rounded-full"></div> Bad</div>
         </div>
       </div>
      <div className="flex flex-col gap-1.5 items-center w-full">
        {KEYBOARD_LAYOUT.map((row, rowIdx) => (
          <div key={rowIdx} className="flex gap-1.5 w-full justify-center">
            {row.map((char) => {
              const isActive = activeChar.toLowerCase() === char;
              const colorClass = getProficiencyColor(char, letterStats);
              return (
                <div
                  key={char}
                  className={`
                    flex items-center justify-center rounded font-mono font-bold border-b-2 transition-all duration-75 text-sm
                    ${char === 'space' ? 'flex-1 max-w-xs' : 'w-full max-w-[3rem] h-10 aspect-square'}
                    ${isActive ? 'transform translate-y-0.5 border-b-0 brightness-150 ring-1 ring-white' : ''}
                    ${colorClass}
                  `}
                >
                  {char.toUpperCase()}
                </div>
              );
            })}
          </div>
        ))}
         <div className="flex gap-2 w-full justify-center">
             <div className={`
                w-1/2 h-10 rounded-md border-b-2 flex items-center justify-center text-[10px] text-gray-500 transition-all duration-75
                ${activeChar === ' ' ? 'transform translate-y-0.5 border-b-0 brightness-150 ring-1 ring-white bg-gray-600' : 'bg-gray-800 border-gray-600'}
             `}>
                 SPACE
             </div>
         </div>
      </div>
    </div>
  );
};

const App = () => {
  const [userState, setUserState] = useState<UserState>(INITIAL_STATE);
  const [currentText, setCurrentText] = useState("");
  const [userInput, setUserInput] = useState("");
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  const [lastWpm, setLastWpm] = useState<number | null>(null);
  const [sessionStats, setSessionStats] = useState({ wpm: 0, accuracy: 100 });
  const [showSettings, setShowSettings] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);

  // Load
  useEffect(() => {
    const saved = localStorage.getItem('geminiTypingTutor_v2');
    if (saved) setUserState(JSON.parse(saved));
  }, []);

  // Save
  useEffect(() => {
    localStorage.setItem('geminiTypingTutor_v2', JSON.stringify(userState));
  }, [userState]);

  // Logic
  const generateText = () => {
    const texts = LEVELS[userState.level];
    const randomIndex = Math.floor(Math.random() * texts.length);
    setCurrentText(texts[randomIndex]);
    setUserInput("");
    setIsSessionActive(false);
    setSessionStats({ wpm: 0, accuracy: 100 });
  };

  useEffect(() => { if (!currentText) generateText(); }, [userState.level]);

  useEffect(() => {
      let interval: any;
      if (isSessionActive && sessionStartTime) {
          interval = setInterval(() => {
            const timeElapsed = (Date.now() - sessionStartTime) / 1000 / 60;
            if (timeElapsed > 0) {
               const words = userInput.length / 5;
               setSessionStats(prev => ({ ...prev, wpm: Math.round(words / timeElapsed) }));
            }
          }, 1000);
      }
      return () => clearInterval(interval);
  }, [isSessionActive, sessionStartTime, userInput]);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!isSessionActive) { setIsSessionActive(true); setSessionStartTime(Date.now()); }
    
    // Letter stats logic
    if (val.length > userInput.length) {
        const charTyped = val.slice(-1);
        const targetChar = currentText[val.length - 1];
        const isError = charTyped !== targetChar;
        setUserState(prev => {
            const key = targetChar.toLowerCase();
            const currentStat = prev.letterStats[key] || { attempts: 0, errors: 0 };
            return { ...prev, letterStats: { ...prev.letterStats, [key]: { attempts: currentStat.attempts + 1, errors: currentStat.errors + (isError ? 1 : 0) } } };
        });
    }
    setUserInput(val);
    
    // Accuracy
    let errors = 0;
    for (let i = 0; i < val.length; i++) { if (val[i] !== currentText[i]) errors++; }
    const accuracy = Math.max(0, Math.round(((val.length - errors) / val.length) * 100));
    setSessionStats(prev => ({ ...prev, accuracy: isNaN(accuracy) ? 100 : accuracy }));

    if (val.length === currentText.length) finishSession(val, errors);
  };

  const finishSession = (finalInput: string, errors: number) => {
    setIsSessionActive(false);
    const endTime = Date.now();
    const durationSeconds = (endTime - (sessionStartTime || endTime)) / 1000;
    const words = finalInput.length / 5;
    const minutes = durationSeconds / 60;
    const finalWpm = Math.round(words / minutes) || 0;
    const finalAccuracy = Math.max(0, Math.round(((finalInput.length - errors) / finalInput.length) * 100));

    setLastWpm(finalWpm);
    setUserState(prev => ({
        ...prev,
        history: [...prev.history, { id: prev.totalSessions + 1, wpm: finalWpm, accuracy: finalAccuracy, date: new Date().toISOString() }],
        totalSessions: prev.totalSessions + 1,
        timeRemaining: Math.max(0, prev.timeRemaining - Math.round(durationSeconds))
    }));
    setTimeout(() => { generateText(); }, 1500);
  };

  const changeLevel = (lvl: Level) => {
      setUserState(prev => ({ ...prev, level: lvl }));
      generateText(); // Reset text immediately
  }

  const changeDuration = (minutes: number) => {
      setUserState(prev => ({ ...prev, targetDuration: minutes * 60, timeRemaining: minutes * 60 }));
      setShowSettings(false);
  };

  const performReset = () => {
      setUserState(INITIAL_STATE);
      setShowResetModal(false);
      window.location.reload();
  }

  const targetChar = currentText[userInput.length] || '';

  return (
    <div className="min-h-screen bg-gray-950 text-gray-200 font-sans selection:bg-blue-500/30">
      <TopBar state={userState} sessionStats={sessionStats} onOpenAI={() => setShowAI(true)} />
      <AIAnalysisModal isOpen={showAI} onClose={() => setShowAI(false)} state={userState} />
      <ResetConfirmationModal isOpen={showResetModal} onClose={() => setShowResetModal(false)} onConfirm={performReset} />

      <div className="max-w-6xl mx-auto p-4 md:p-6 flex flex-col md:flex-row gap-6">
        
        {/* LEFT COLUMN: Learning Area (Text + Keyboard) */}
        <div className="flex-1 flex flex-col gap-4 max-w-3xl mx-auto w-full">
            {/* Typing Display - Width Synced with Keyboard Container */}
            <div className="bg-gray-800 rounded-xl p-8 border border-gray-700 shadow-inner relative overflow-hidden min-h-[160px] flex items-center w-full">
                {/* Completion Overlay */}
                {lastWpm !== null && !isSessionActive && userInput.length === 0 && (
                    <div className="absolute inset-0 bg-gray-900/90 backdrop-blur-sm flex flex-col items-center justify-center z-20 animate-fade-in">
                        <div className="text-3xl font-bold text-white mb-1">{lastWpm} <span className="text-sm text-gray-400">WPM</span></div>
                        <div className="text-green-400 text-sm font-bold mb-4">Sesi Selesai!</div>
                        <button onClick={() => setLastWpm(null)} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 rounded-full text-white text-sm font-medium transition-transform active:scale-95">Lanjut</button>
                    </div>
                )}
                
                {/* Text */}
                <div className="w-full text-center">
                     <div className="font-mono text-2xl md:text-3xl leading-relaxed text-gray-600 relative break-words tracking-widest">
                        {currentText.split('').map((char, idx) => {
                            let color = "text-gray-600";
                            let decoration = "";
                            if (idx < userInput.length) {
                                color = userInput[idx] === char ? "text-gray-100" : "text-red-500";
                                if (userInput[idx] !== char) decoration = "underline decoration-red-500";
                            }
                            if (idx === userInput.length) {
                                return <span key={idx} className="bg-blue-500 text-white px-1 rounded mx-0.5 animate-pulse">{char === ' ' ? '␣' : char}</span>
                            }
                            return <span key={idx} className={`${color} ${decoration} transition-colors duration-75`}>{char}</span>
                        })}
                    </div>
                </div>
                <input type="text" className="opacity-0 absolute inset-0 cursor-default" value={userInput} onChange={handleInput} autoFocus onBlur={(e) => e.target.focus()} />
            </div>

            {/* Visual Keyboard */}
            <VisualKeyboard activeChar={targetChar} letterStats={userState.letterStats} />
        </div>

        {/* RIGHT COLUMN: Control Panel (Sidebar) */}
        <div className="md:w-72 flex flex-col gap-4 shrink-0">
            
            {/* Widget 1: Progress & Settings */}
            <div className="bg-gray-800 p-5 rounded-xl border border-gray-700 relative">
                 <div className="flex justify-between items-center mb-2">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest flex items-center gap-2">
                        <Clock className="w-3 h-3" /> Progres
                    </span>
                    <button onClick={() => setShowSettings(!showSettings)} className="text-gray-500 hover:text-white transition-colors">
                        <Settings className="w-4 h-4" />
                    </button>
                    
                    {/* Settings Popover */}
                    {showSettings && (
                        <div className="absolute top-8 right-0 bg-gray-700 border border-gray-600 rounded-lg p-2 shadow-xl z-30 flex flex-col gap-1 w-32 animate-fade-in">
                            <span className="text-[10px] text-gray-400 px-2 pb-1 border-b border-gray-600 mb-1">Set Durasi (Menit)</span>
                            {[10, 20, 30, 45, 60].map(m => (
                                <button key={m} onClick={() => changeDuration(m)} className="text-left px-2 py-1 text-xs hover:bg-gray-600 rounded text-gray-200">
                                    {m} Menit
                                </button>
                            ))}
                        </div>
                    )}
                 </div>
                 
                 <div className="flex items-baseline gap-1 mt-1">
                     <div className="text-3xl font-mono font-bold text-white">
                        {Math.floor(userState.timeRemaining / 60)}
                     </div>
                     <div className="text-sm text-gray-500 font-mono">menit</div>
                     <div className="text-3xl font-mono font-bold text-white ml-2">
                        {(userState.timeRemaining % 60).toString().padStart(2, '0')}
                     </div>
                     <div className="text-sm text-gray-500 font-mono">detik</div>
                 </div>
                 <div className="mt-3 w-full bg-gray-700 h-1.5 rounded-full overflow-hidden">
                     <div className="bg-blue-500 h-full transition-all duration-1000" style={{ width: `${(userState.timeRemaining / userState.targetDuration) * 100}%` }}></div>
                 </div>
            </div>

            {/* Widget 2: Level Control & Reset */}
            <div className="bg-gray-800 p-5 rounded-xl border border-gray-700">
                 <div className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-3 flex items-center gap-2">
                    <Award className="w-3 h-3" /> Tingkatan
                 </div>
                 <div className="flex flex-col gap-3">
                     <select 
                        value={userState.level} 
                        onChange={(e) => changeLevel(e.target.value as Level)}
                        className="w-full bg-gray-900 border border-gray-600 text-sm text-white rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                     >
                         <option value="PEMULA">PEMULA (Dasar)</option>
                         <option value="MENENGAH">MENENGAH (Kalimat)</option>
                         <option value="MAHIR">MAHIR (Kompleks)</option>
                     </select>

                     <button 
                        onClick={() => setShowResetModal(true)} 
                        className="w-full border border-red-500/30 hover:bg-red-500/10 text-red-400 text-xs py-2 rounded-lg flex items-center justify-center gap-2 transition-all"
                     >
                        <RotateCcw className="w-3 h-3" /> Reset Progres
                     </button>
                 </div>
            </div>

            {/* Widget 3: Graph */}
            <CompactGraph history={userState.history} />
            
        </div>
      </div>
    </div>
  );
};

const style = document.createElement('style');
style.innerHTML = `
  .animate-fade-in { animation: fadeIn 0.3s ease-out; }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }
`;
document.head.appendChild(style);

const container = document.getElementById('root');
const root = createRoot(container!);
root.render(<App />);
