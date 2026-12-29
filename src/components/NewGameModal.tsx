import React, { useEffect, useState } from 'react';
import { Bot, Clock, Play, Shuffle, User, X } from 'lucide-react';
import type { AppSettings, BotPlayingStyle, GameVariant, TimeControlId } from '../types/chess';
import { BOT_STYLES, getBotStyleMeta } from '../utils/botSelector';
import { BotStyleIcon } from './BotStyleIcon';

interface NewGameModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onClose: () => void;
  onStartMatch: (config: {
    botStyle: BotPlayingStyle;
    botElo: number;
    playerColor: 'white' | 'black';
    timeControl: TimeControlId;
    gameVariant: GameVariant;
    humanBotEnabled: boolean;
    mode: 'play_bot' | 'analysis';
  }) => void;
  onApplyStyleOnly: (botStyle: BotPlayingStyle, botElo: number) => void;
}

const ELO_PRESETS = [800, 1200, 1600, 2000, 2400, 2800, 3200];

const TIME_CONTROLS: Array<{ id: TimeControlId; label: string }> = [
  { id: 'untimed', label: 'Untimed' },
  { id: 'bullet_1_0', label: '1+0' },
  { id: 'blitz_3_2', label: '3+2' },
  { id: 'blitz_5_0', label: '5+0' },
  { id: 'rapid_10_0', label: '10+0' },
  { id: 'classical_30_0', label: '30+0' },
];

export const NewGameModal: React.FC<NewGameModalProps> = ({
  isOpen,
  settings,
  onClose,
  onStartMatch,
  onApplyStyleOnly,
}) => {
  const [draftStyle, setDraftStyle] = useState<BotPlayingStyle>(settings.botStyle);
  const [draftElo, setDraftElo] = useState<number>(settings.botElo);
  const [draftColor, setDraftColor] = useState<'white' | 'black' | 'random'>(settings.playerColor);
  const [draftTime, setDraftTime] = useState<TimeControlId>(settings.timeControl);
  const [draftVariant, setDraftVariant] = useState<GameVariant>(settings.gameVariant);
  const [draftHumanBot, setDraftHumanBot] = useState<boolean>(Boolean(settings.humanBotEnabled));

  useEffect(() => {
    if (!isOpen) return;
    setDraftStyle(settings.botStyle);
    setDraftElo(settings.botElo);
    setDraftColor(settings.playerColor);
    setDraftTime(settings.timeControl);
    setDraftVariant(settings.gameVariant);
    setDraftHumanBot(Boolean(settings.humanBotEnabled));
  }, [
    isOpen,
    settings.botStyle,
    settings.botElo,
    settings.playerColor,
    settings.timeControl,
    settings.gameVariant,
    settings.humanBotEnabled,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedMeta = getBotStyleMeta(draftStyle);
  const eloTierLabel =
    draftElo >= 3000
      ? 'Super-GM Engine'
      : draftElo >= 2500
        ? 'Grandmaster'
        : draftElo >= 2200
          ? 'Master'
          : draftElo >= 1800
            ? 'Expert'
            : draftElo >= 1400
              ? 'Club Player'
              : 'Casual';

  const resolveColor = (): 'white' | 'black' => {
    if (draftColor === 'random') return Math.random() < 0.5 ? 'white' : 'black';
    return draftColor;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-game-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#181612] border border-[#D4A84F]/35 text-[#F2EDE4] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-[#181612] border-b border-white/10">
          <div className="min-w-0">
            <h2 id="new-game-title" className="font-display text-lg sm:text-xl font-bold text-[#F5F0E6]">
              New Match &amp; AI Personality
            </h2>
            <p className="text-xs text-[#9E9689] mt-0.5">
              Choose an AI playing style, Elo strength, color, and clock before starting.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg bg-[#24211C] hover:bg-[#312D26] border border-white/10 flex items-center justify-center text-[#C8BFAF] cursor-pointer shrink-0"
            aria-label="Close new game dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {/* Selected Personality Summary Banner */}
          <div className="rounded-xl bg-[#12110E] border border-[#D4A84F]/40 p-3.5 sm:p-4 flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#342B1B] to-[#1A1610] border border-[#D4A84F]/50 flex items-center justify-center text-[#E6BC64] shrink-0">
              <BotStyleIcon iconKey={selectedMeta.iconKey} className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold text-[#F7F2E9]">{selectedMeta.label}</h3>
                <span className="font-mono-tabular text-xs font-semibold text-[#E6BC64]">
                  {draftElo} Elo · {eloTierLabel}
                </span>
              </div>
              <div className="text-[11px] font-medium text-[#D4A84F] mt-0.5">
                Playing style: {selectedMeta.styleTag}
              </div>
              <p className="text-xs text-[#C6BEB0] leading-relaxed mt-1">{selectedMeta.description}</p>
            </div>
          </div>

          {/* 10 AI Personalities Selector Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#EAE3D5]">AI Playing Personality</span>
              <span className="text-[11px] text-[#8E8577]">Stockfish MultiPV · 10 Styles</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BOT_STYLES.map((st) => {
                const active = !draftHumanBot && draftStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setDraftHumanBot(false);
                      setDraftStyle(st.id);
                    }}
                    className={`min-h-[56px] flex items-start gap-3 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#252016] border-[#D4A84F] text-[#F7F2E9]'
                        : 'bg-[#14120F] border-white/8 text-[#C8BFAF] hover:border-white/20 hover:bg-[#1C1915]'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                        active
                          ? 'bg-[#D4A84F] text-[#15130E] border-[#E6BC64]'
                          : 'bg-[#1E1B16] text-[#D4A84F] border-white/10'
                      }`}
                    >
                      <BotStyleIcon iconKey={st.iconKey} className="w-4 h-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold leading-tight truncate">{st.label}</span>
                      <span
                        className={`block text-[11px] leading-snug mt-0.5 truncate ${
                          active ? 'text-[#E6BC64]' : 'text-[#8E8577]'
                        }`}
                      >
                        {st.styleTag}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#14120F] border border-white/8 text-xs text-[#D6CEC0] cursor-pointer">
              <span className="inline-flex items-center gap-2 min-w-0">
                <User className="w-4 h-4 text-[#D4A84F] shrink-0" />
                <span className="truncate">Use Human-Calibrated Engine instead of Stockfish Personality</span>
              </span>
              <input
                type="checkbox"
                checked={draftHumanBot}
                onChange={(e) => setDraftHumanBot(e.target.checked)}
                className="accent-[#D4A84F] shrink-0 cursor-pointer"
              />
            </label>
          </div>

          {/* Difficulty / Elo Control (800 - 3200) */}
          <div className="space-y-2 pt-1 border-t border-white/8">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#EAE3D5]">Difficulty / Elo</span>
              <span className="font-mono-tabular text-xs font-bold text-[#E6BC64]">
                {draftElo} Elo · {eloTierLabel}
              </span>
            </div>
            <input
              type="range"
              min={800}
              max={3200}
              step={100}
              value={draftElo}
              onChange={(e) => setDraftElo(Number(e.target.value))}
              aria-label="Bot Elo difficulty"
              className="w-full accent-[#D4A84F] cursor-pointer"
            />
            <div className="grid grid-cols-7 gap-1">
              {ELO_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDraftElo(preset)}
                  className={`py-1.5 rounded-md font-mono-tabular text-[11px] font-semibold transition-colors cursor-pointer ${
                    draftElo === preset
                      ? 'bg-[#D4A84F] text-[#15130E]'
                      : 'bg-[#14120F] text-[#9E9689] hover:text-[#F2EDE4] border border-white/6'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Match Options: Your Color, Time Control, Variant */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/8">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#EAE3D5] block">Play As</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#14120F] border border-white/8">
                {(
                  [
                    ['white', 'White'],
                    ['random', 'Random'],
                    ['black', 'Black'],
                  ] as const
                ).map(([col, label]) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setDraftColor(col)}
                    className={`min-h-[38px] px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      draftColor === col
                        ? col === 'white'
                          ? 'bg-[#EFE7D6] text-[#15130E]'
                          : col === 'black'
                            ? 'bg-[#3A352C] text-[#F2EDE4]'
                            : 'bg-[#D4A84F] text-[#15130E]'
                        : 'text-[#9E9689] hover:text-[#F2EDE4]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#EAE3D5] inline-flex items-center gap-1.5">
                <Shuffle className="w-3.5 h-3.5 text-[#D4A84F]" />
                <span>Chess Variant</span>
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#14120F] border border-white/8">
                {(
                  [
                    ['standard', 'Standard'],
                    ['chess960', 'Chess960'],
                  ] as const
                ).map(([vId, label]) => (
                  <button
                    key={vId}
                    type="button"
                    onClick={() => setDraftVariant(vId)}
                    className={`min-h-[38px] px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      draftVariant === vId
                        ? 'bg-[#2D2922] text-[#E6BC64] border border-[#D4A84F]/40'
                        : 'text-[#9E9689] hover:text-[#F2EDE4]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[#EAE3D5] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#D4A84F]" />
              <span>Time Control</span>
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 rounded-lg bg-[#14120F] border border-white/8">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => setDraftTime(tc.id)}
                  className={`min-h-[38px] px-2 rounded-md font-mono-tabular text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    draftTime === tc.id
                      ? 'bg-[#D4A84F] text-[#15130E]'
                      : 'text-[#9E9689] hover:text-[#F2EDE4]'
                  }`}
                >
                  {tc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                onApplyStyleOnly(draftStyle, draftElo);
                onClose();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#24211C] hover:bg-[#312D26] border border-white/10 text-xs font-semibold text-[#E6DFD3] cursor-pointer whitespace-nowrap"
            >
              Keep Current Game
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onStartMatch({
                    botStyle: draftStyle,
                    botElo: draftElo,
                    playerColor: resolveColor(),
                    timeControl: draftTime,
                    gameVariant: draftVariant,
                    humanBotEnabled: draftHumanBot,
                    mode: 'analysis',
                  });
                }}
                className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl bg-[#24211C] hover:bg-[#312D26] border border-[#D4A84F]/35 text-xs font-semibold text-[#E6BC64] cursor-pointer whitespace-nowrap"
              >
                Free Analysis
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartMatch({
                    botStyle: draftStyle,
                    botElo: draftElo,
                    playerColor: resolveColor(),
                    timeControl: draftTime,
                    gameVariant: draftVariant,
                    humanBotEnabled: draftHumanBot,
                    mode: 'play_bot',
                  });
                }}
                className="flex-1 sm:flex-initial min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-b from-[#E1B862] to-[#C8993E] hover:from-[#EAC473] hover:to-[#D4A84F] text-[#15130E] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Start Game</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
