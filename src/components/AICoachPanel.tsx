import React, { useState } from 'react';
import { Send, Loader2, AlertCircle, MessageSquare } from 'lucide-react';
import type { EngineLine, MoveRecord, SacrificeAnalysis } from '../types/chess';
import { formatEvalScore } from '../utils/chessHelpers';

interface AICoachPanelProps {
  fen: string;
  moveHistory: MoveRecord[];
  engineLines: EngineLine[];
  openingLabel: string;
  tactics: string[];
  positional: string[];
  sacrifice?: SacrificeAnalysis | null;
  lastMoveSummary?: string;
  pendingQuestion?: string | null;
  onClearPendingQuestion?: () => void;
}

interface CoachMessage {
  role: 'user' | 'coach' | 'error';
  text: string;
}

const QUICK_PROMPTS = [
  'What is the best plan here?',
  'What is the opponent threatening?',
  'Why does Stockfish prefer the top move?',
  'How can I improve my worst piece?',
  'Explain king safety & pawn structure.',
];

export const AICoachPanel: React.FC<AICoachPanelProps> = ({
  fen,
  moveHistory,
  engineLines,
  openingLabel,
  tactics,
  positional,
  sacrifice,
  lastMoveSummary,
  pendingQuestion,
  onClearPendingQuestion,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<CoachMessage[]>([]);

  const askCoach = async (rawQ: string) => {
    const trimmed = rawQ.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    setLoading(true);

    try {
      const resp = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fen,
          question: trimmed,
          moveHistory: moveHistory.map((m) => m.san),
          opening: openingLabel,
          tactics,
          positional,
          sacrifice: sacrifice?.isSacrifice ? sacrifice : null,
          lastMoveSummary: lastMoveSummary ?? '',
          engineLines: engineLines.slice(0, 3).map((l) => ({
            multipv: l.multipv,
            depth: l.depth,
            evalLabel: formatEvalScore(l.scoreType, l.scoreWhite),
            bestMoveSan: l.bestMoveSan,
            pv: l.pvMoves.slice(0, 8).map((p) => p.san).join(' '),
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMessages((prev) => [...prev, { role: 'error', text: data?.error || 'Could not reach AI Coach.' }]);
      } else {
        setMessages((prev) => [...prev, { role: 'coach', text: data.answer }]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'error', text: err instanceof Error ? err.message : 'Network error calling AI Coach.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    if (pendingQuestion) {
      void askCoach(pendingQuestion);
      onClearPendingQuestion?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-[#A89F91]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#E8C574]">
          <MessageSquare size={13} />
          Grandmaster Coach
        </span>
        <span className="text-[10px] font-mono-tabular">
          {engineLines.length > 0 ? `Grounded · d${engineLines[0].depth}` : 'Waiting for Stockfish'}
        </span>
      </div>

      {/* Quick prompts */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void askCoach(q)}
            className="text-[11px] px-2.5 py-1 rounded-md border border-white/10 bg-[#221F1B] hover:border-[#D4A84F]/50 hover:text-[#F2EDE4] text-[#C2B9AA] transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Messages */}
      {messages.length > 0 && (
        <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#D4A84F]/12 border border-[#D4A84F]/25 text-[#F2EDE4]'
                  : m.role === 'error'
                    ? 'bg-red-500/10 border border-red-500/30 text-red-200 flex items-start gap-2'
                    : 'bg-[#1F1C18] border border-white/10 text-[#DFD7C8]'
              }`}
            >
              {m.role === 'error' && <AlertCircle size={14} className="shrink-0 mt-0.5 text-red-400" />}
              <span>{m.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askCoach(question);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about sacrifices, threats, plans…"
          className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#181613] px-3 py-2 text-xs text-[#F2EDE4] placeholder:text-[#7E7669] focus:outline-none focus:border-[#D4A84F]/60"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="h-9 px-3 rounded-lg bg-[#D4A84F] hover:bg-[#E2BA64] disabled:opacity-40 text-[#15120D] font-medium text-xs inline-flex items-center gap-1 cursor-pointer shrink-0"
          aria-label="Send coaching question"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={13} />}
        </button>
      </form>
    </div>
  );
};
