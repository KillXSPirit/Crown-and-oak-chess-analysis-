import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Eraser, Link2, RotateCcw, Shuffle, Upload } from 'lucide-react';
import type {
  AnimationQuality,
  AppSettings,
  BoardThemeId,
  BoardPiece,
  EngineWorkload,
  PerformanceMode,
  PieceColor,
  PieceStyleId,
  TimeControlId,
} from '../types/chess';
import { buildSharePositionUrl, generateChess960Fen } from '../utils/chessHelpers';
import type { DeviceCapabilities, EffectivePerformanceBudget } from '../utils/performanceGovernor';
import { TIME_CONTROL_PRESETS } from '../utils/timeControls';
import { ChessPiece } from './ChessPiece';

interface ToolsAndSettingsProps {
  currentFen: string;
  currentPgn: string;
  settings: AppSettings;
  isEditorMode: boolean;
  editorBrush: BoardPiece | 'erase' | null;
  editorTurn: PieceColor;
  editorError: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onLoadFen: (fen: string) => { ok: boolean; error?: string };
  onImportPgn: (pgn: string) => { ok: boolean; error?: string };
  onToggleEditorMode: (enable: boolean) => void;
  onSelectEditorBrush: (brush: BoardPiece | 'erase') => void;
  onClearBoardEmpty: () => void;
  onResetBoardStart: () => void;
  onSetEditorTurn: (color: PieceColor) => void;
  onApplyEditorBoard: () => void;
  onTestSound?: (kind: 'move' | 'capture' | 'check' | 'checkmate') => void;
  performanceBudget?: EffectivePerformanceBudget;
  deviceCapabilities?: DeviceCapabilities;
}

const PALETTE_PIECES: BoardPiece[] = [
  { color: 'w', type: 'k' },
  { color: 'w', type: 'q' },
  { color: 'w', type: 'r' },
  { color: 'w', type: 'b' },
  { color: 'w', type: 'n' },
  { color: 'w', type: 'p' },
  { color: 'b', type: 'k' },
  { color: 'b', type: 'q' },
  { color: 'b', type: 'r' },
  { color: 'b', type: 'b' },
  { color: 'b', type: 'n' },
  { color: 'b', type: 'p' },
];

const BOARD_THEMES: { id: BoardThemeId; name: string }[] = [
  { id: 'classic_green', name: 'Classic Green' },
  { id: 'emerald_marble', name: 'Emerald Marble' },
  { id: 'walnut_oak', name: 'Walnut & Oak' },
  { id: 'mahogany', name: 'Classic Mahogany' },
  { id: 'obsidian', name: 'Obsidian Charcoal' },
  { id: 'tournament_green', name: 'Tournament Green' },
  { id: 'marble', name: 'Marble Slate' },
  { id: 'midnight', name: 'Midnight Blue' },
];

export const ToolsAndSettings: React.FC<ToolsAndSettingsProps> = ({
  currentFen,
  currentPgn,
  settings,
  isEditorMode,
  editorBrush,
  editorTurn,
  editorError,
  onUpdateSettings,
  onLoadFen,
  onImportPgn,
  onToggleEditorMode,
  onSelectEditorBrush,
  onClearBoardEmpty,
  onResetBoardStart,
  onSetEditorTurn,
  onApplyEditorBoard,
  onTestSound,
  performanceBudget,
  deviceCapabilities,
}) => {
  const [fenInput, setFenInput] = useState(currentFen);
  const [pgnInput, setPgnInput] = useState(currentPgn);
  const [fenMessage, setFenMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pgnMessage, setPgnMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedFen, setCopiedFen] = useState(false);
  const [copiedPgn, setCopiedPgn] = useState(false);

  useEffect(() => {
    setFenInput(currentFen);
  }, [currentFen]);

  useEffect(() => {
    setPgnInput(currentPgn);
  }, [currentPgn]);

  const handleCopyFen = async () => {
    try {
      await navigator.clipboard.writeText(currentFen);
      setCopiedFen(true);
      setTimeout(() => setCopiedFen(false), 1600);
    } catch {
      setFenMessage({ type: 'err', text: 'Clipboard access blocked.' });
    }
  };

  const handleCopyPgn = async () => {
    try {
      await navigator.clipboard.writeText(currentPgn);
      setCopiedPgn(true);
      setTimeout(() => setCopiedPgn(false), 1600);
    } catch {
      setPgnMessage({ type: 'err', text: 'Clipboard access blocked.' });
    }
  };

  const handleDownloadPgn = () => {
    const blob = new Blob([currentPgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crown-and-oak-${new Date().toISOString().slice(0, 10)}.pgn`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUploadPgnFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setPgnInput(text);
      const res = onImportPgn(text);
      setPgnMessage(
        res.ok
          ? { type: 'ok', text: `Loaded "${file.name}".` }
          : { type: 'err', text: res.error || 'Could not parse PGN file.' }
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Board Editor Section */}
      <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-xs font-semibold text-[#F2EDE4]">Board Setup &amp; Clear</h3>
          {!isEditorMode ? (
            <button
              type="button"
              onClick={() => onToggleEditorMode(true)}
              className="px-2.5 py-1 rounded bg-[#2A2620] hover:bg-[#363129] border border-white/10 text-[11px] font-medium text-[#D4A84F] cursor-pointer"
            >
              Open Editor
            </button>
          ) : (
            <button
              type="button"
              onClick={onApplyEditorBoard}
              className="px-2.5 py-1 rounded bg-[#D4A84F] hover:bg-[#E0B760] text-[#161512] text-[11px] font-semibold cursor-pointer"
            >
              Analyze Position
            </button>
          )}
        </div>

        {isEditorMode ? (
          <div className="space-y-2.5">
            <p className="text-[11px] text-[#A89F91]">
              Select a piece or Eraser below, then click squares on the board to place or remove pieces.
            </p>
            <div className="grid grid-cols-6 gap-1">
              {PALETTE_PIECES.map((p) => {
                const selected =
                  editorBrush &&
                  editorBrush !== 'erase' &&
                  editorBrush.color === p.color &&
                  editorBrush.type === p.type;
                return (
                  <button
                    key={`${p.color}-${p.type}`}
                    type="button"
                    onClick={() => onSelectEditorBrush(p)}
                    className={`h-10 rounded flex items-center justify-center border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#D4A84F]/25 border-[#D4A84F]'
                        : 'bg-[#26231D] border-white/8 hover:border-white/20'
                    }`}
                    aria-label={`${p.color === 'w' ? 'White' : 'Black'} ${p.type}`}
                  >
                    <ChessPiece type={p.type} color={p.color} className="w-7 h-7" />
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectEditorBrush('erase')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] border cursor-pointer ${
                  editorBrush === 'erase'
                    ? 'bg-[#D4A84F]/25 border-[#D4A84F] text-[#D4A84F]'
                    : 'bg-[#26231D] border-white/8 text-[#B8AFA0]'
                }`}
              >
                <Eraser className="w-3 h-3" />
                <span>Erase</span>
              </button>
              <button
                type="button"
                onClick={onClearBoardEmpty}
                className="px-2.5 py-1.5 rounded text-[11px] bg-[#26231D] hover:bg-[#322E26] border border-white/8 text-[#E6DFD3] cursor-pointer"
              >
                Clear All
              </button>
              <button
                type="button"
                onClick={onResetBoardStart}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] bg-[#26231D] hover:bg-[#322E26] border border-white/8 text-[#E6DFD3] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Starting</span>
              </button>
              <div className="ml-auto flex items-center gap-1 bg-[#141310] p-0.5 rounded border border-white/8">
                <button
                  type="button"
                  onClick={() => onSetEditorTurn('w')}
                  className={`px-2 py-1 text-[11px] rounded cursor-pointer ${
                    editorTurn === 'w' ? 'bg-[#EFE7D6] text-[#161512] font-semibold' : 'text-[#A89F91]'
                  }`}
                >
                  White
                </button>
                <button
                  type="button"
                  onClick={() => onSetEditorTurn('b')}
                  className={`px-2 py-1 text-[11px] rounded cursor-pointer ${
                    editorTurn === 'b' ? 'bg-[#3A352C] text-[#F2EDE4] font-semibold' : 'text-[#A89F91]'
                  }`}
                >
                  Black
                </button>
              </div>
            </div>

            {editorError && (
              <div className="rounded bg-red-950/60 border border-red-500/30 px-2.5 py-1.5 text-[11px] text-red-200">
                {editorError}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClearBoardEmpty}
              className="flex-1 py-1.5 px-3 rounded bg-[#26231D] hover:bg-[#322E26] border border-white/8 text-xs text-[#E6DFD3] cursor-pointer"
            >
              Clear Board
            </button>
            <button
              type="button"
              onClick={onResetBoardStart}
              className="flex-1 py-1.5 px-3 rounded bg-[#26231D] hover:bg-[#322E26] border border-white/8 text-xs text-[#E6DFD3] cursor-pointer"
            >
              Starting
            </button>
            <button
              type="button"
              onClick={() => {
                const fen = generateChess960Fen();
                onLoadFen(fen);
                setFenMessage({ type: 'ok', text: 'Chess960 position loaded.' });
              }}
              className="inline-flex items-center justify-center gap-1 py-1.5 px-3 rounded bg-[#26231D] hover:bg-[#322E26] border border-[#D4A84F]/35 text-xs text-[#D4A84F] cursor-pointer"
              title="Generate Chess960 starting position"
            >
              <Shuffle className="w-3 h-3" />
              <span>960</span>
            </button>
          </div>
        )}
      </div>

      {/* FEN Section */}
      <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-xs font-semibold text-[#F2EDE4]">FEN Position</h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(buildSharePositionUrl(currentFen));
                  setFenMessage({ type: 'ok', text: 'Share link copied.' });
                } catch {
                  setFenMessage({ type: 'err', text: 'Clipboard access blocked.' });
                }
              }}
              className="flex items-center gap-1 text-[11px] text-[#B8AFA0] hover:text-[#F2EDE4] cursor-pointer"
              title="Copy shareable position URL"
            >
              <Link2 className="w-3 h-3" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={handleCopyFen}
              className="flex items-center gap-1 text-[11px] text-[#D4A84F] hover:text-[#E8C472] cursor-pointer"
            >
              {copiedFen ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedFen ? 'Copied' : 'Copy FEN'}</span>
            </button>
          </div>
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={fenInput}
            onChange={(e) => {
              setFenInput(e.target.value);
              setFenMessage(null);
            }}
            spellCheck={false}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#141310] border border-white/10 focus:border-[#D4A84F]/60 focus:outline-none font-mono-tabular text-[11px] text-[#E6DFD3]"
          />
          <button
            type="button"
            onClick={() => {
              const res = onLoadFen(fenInput.trim());
              setFenMessage(
                res.ok
                  ? { type: 'ok', text: 'FEN loaded.' }
                  : { type: 'err', text: res.error || 'Invalid FEN string.' }
              );
            }}
            className="px-3 py-1.5 rounded bg-[#2A2620] hover:bg-[#D4A84F] text-[#F2EDE4] hover:text-[#161512] text-xs font-medium border border-white/10 transition-colors cursor-pointer shrink-0"
          >
            Load
          </button>
        </div>
        {fenMessage && (
          <p
            className={`mt-1.5 text-[11px] ${
              fenMessage.type === 'ok' ? 'text-emerald-400' : 'text-red-300'
            }`}
          >
            {fenMessage.text}
          </p>
        )}
      </div>

      {/* PGN Import / Export */}
      <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-xs font-semibold text-[#F2EDE4]">PGN Import &amp; Export</h3>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyPgn}
              className="flex items-center gap-1 text-[11px] text-[#D4A84F] hover:text-[#E8C472] cursor-pointer"
            >
              {copiedPgn ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedPgn ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPgn}
              className="flex items-center gap-1 text-[11px] text-[#B8AFA0] hover:text-[#F2EDE4] cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Export</span>
            </button>
          </div>
        </div>
        <textarea
          rows={3}
          value={pgnInput}
          onChange={(e) => {
            setPgnInput(e.target.value);
            setPgnMessage(null);
          }}
          placeholder="Paste PGN moves or full PGN headers here…"
          spellCheck={false}
          className="w-full px-2.5 py-2 rounded bg-[#141310] border border-white/10 focus:border-[#D4A84F]/60 focus:outline-none font-mono-tabular text-[11px] text-[#E6DFD3] resize-y"
        />
        <div className="flex items-center justify-between gap-2 mt-2">
          <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#26231D] hover:bg-[#322E26] border border-white/10 text-[11px] text-[#E6DFD3] cursor-pointer">
            <Upload className="w-3 h-3" />
            <span>Upload .pgn</span>
            <input type="file" accept=".pgn,.txt" onChange={handleUploadPgnFile} className="hidden" />
          </label>

          <button
            type="button"
            onClick={() => {
              const res = onImportPgn(pgnInput);
              setPgnMessage(
                res.ok
                  ? { type: 'ok', text: 'PGN imported cleanly.' }
                  : { type: 'err', text: res.error || 'Invalid PGN format.' }
              );
            }}
            className="px-3 py-1.5 rounded bg-[#D4A84F] hover:bg-[#E0B760] text-[#161512] text-xs font-semibold transition-colors cursor-pointer"
          >
            Import PGN
          </button>
        </div>
        {pgnMessage && (
          <p
            className={`mt-1.5 text-[11px] ${
              pgnMessage.type === 'ok' ? 'text-emerald-400' : 'text-red-300'
            }`}
          >
            {pgnMessage.text}
          </p>
        )}
      </div>

      {/* Board & Engine Preferences */}
      <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3.5 space-y-3">
        <h3 className="text-xs font-semibold text-[#F2EDE4]">Preferences &amp; Themes</h3>

        {/* Board Theme */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#B8AFA0]">Board Theme</span>
          <select
            value={settings.boardTheme}
            onChange={(e) => onUpdateSettings({ boardTheme: e.target.value as BoardThemeId })}
            aria-label="Board theme selection"
            className="px-2.5 py-1 rounded bg-[#141310] border border-white/10 text-xs text-[#E6DFD3] cursor-pointer"
          >
            {BOARD_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {/* Piece Style */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#B8AFA0]">Piece Style</span>
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#141310] border border-white/8">
            {(
              [
                ['staunton', 'Staunton'],
                ['classic', 'Classic'],
                ['minimal', 'Minimal'],
              ] as [PieceStyleId, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateSettings({ pieceStyle: id })}
                className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                  settings.pieceStyle === id
                    ? 'bg-[#D4A84F] text-[#161512] font-semibold'
                    : 'text-[#968E80] hover:text-[#F2EDE4]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Time Control */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#B8AFA0]">Time Control</span>
          <select
            value={settings.timeControl}
            onChange={(e) => onUpdateSettings({ timeControl: e.target.value as TimeControlId })}
            aria-label="Time control selection"
            className="px-2.5 py-1 rounded bg-[#141310] border border-white/10 text-xs text-[#E6DFD3] cursor-pointer"
          >
            {TIME_CONTROL_PRESETS.map((tc) => (
              <option key={tc.id} value={tc.id}>
                {tc.label}
              </option>
            ))}
          </select>
        </div>

        {/* Perspective */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#B8AFA0]">Board Perspective</span>
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#141310] border border-white/8">
            <button
              type="button"
              onClick={() => onUpdateSettings({ orientation: 'white' })}
              className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer ${
                settings.orientation === 'white'
                  ? 'bg-[#EFE7D6] text-[#161512]'
                  : 'text-[#968E80] hover:text-[#F2EDE4]'
              }`}
            >
              White
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ orientation: 'black' })}
              className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer ${
                settings.orientation === 'black'
                  ? 'bg-[#363129] text-[#F2EDE4]'
                  : 'text-[#968E80] hover:text-[#F2EDE4]'
              }`}
            >
              Black
            </button>
          </div>
        </div>

        {/* Adjustable Board Size */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#B8AFA0]">Board Size</span>
            <span className="font-mono-tabular text-[#D4A84F]">
              {settings.boardSize === 0 ? 'Auto Fit' : `${settings.boardSize} px`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ boardSize: 0 })}
              className={`px-2 py-1 rounded text-[11px] border cursor-pointer ${
                settings.boardSize === 0
                  ? 'bg-[#D4A84F] text-[#161512] border-[#D4A84F] font-semibold'
                  : 'bg-[#26231D] text-[#B8AFA0] border-white/8'
              }`}
            >
              Auto
            </button>
            <input
              type="range"
              min={320}
              max={720}
              step={16}
              value={settings.boardSize === 0 ? 544 : settings.boardSize}
              onChange={(e) => onUpdateSettings({ boardSize: Number(e.target.value) })}
              className="flex-1 accent-[#D4A84F] cursor-pointer"
            />
          </div>
        </div>

        {/* Sound Volume & Animation Speed */}
        <div className="space-y-2.5 pt-1 border-t border-white/8">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#B8AFA0]">Sound Volume</span>
              <span className="font-mono-tabular text-[#D4A84F]">
                {settings.soundEnabled ? `${settings.soundVolume}%` : 'Muted'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                className={`px-2 py-1 rounded text-[11px] border cursor-pointer shrink-0 ${
                  settings.soundEnabled
                    ? 'bg-[#D4A84F] text-[#161512] border-[#D4A84F] font-semibold'
                    : 'bg-[#26231D] text-[#B8AFA0] border-white/8'
                }`}
              >
                {settings.soundEnabled ? 'On' : 'Off'}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={settings.soundVolume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateSettings({ soundVolume: val, soundEnabled: val > 0 });
                }}
                aria-label="Sound volume"
                className="flex-1 accent-[#D4A84F] cursor-pointer"
              />
            </div>
            <div className="grid grid-cols-4 gap-1 pt-0.5">
              {(
                [
                  ['move', 'Move'],
                  ['capture', 'Capture'],
                  ['check', 'Check'],
                  ['checkmate', 'Mate'],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onTestSound?.(kind)}
                  className="py-1 rounded bg-[#141310] hover:bg-[#26231D] border border-white/8 text-[10px] font-medium text-[#D6CEC0] cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#B8AFA0]">Animation Speed</span>
              <span className="font-mono-tabular text-[#D4A84F]">
                {settings.animationSpeedMs === 0 ? 'Off' : `${settings.animationSpeedMs} ms`}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  [0, 'Off'],
                  [100, 'Fast'],
                  [160, 'Normal'],
                  [260, 'Slow'],
                ] as const
              ).map(([ms, label]) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => onUpdateSettings({ animationSpeedMs: ms })}
                  className={`py-1 rounded text-[11px] border cursor-pointer ${
                    settings.animationSpeedMs === ms
                      ? 'bg-[#D4A84F] text-[#161512] border-[#D4A84F] font-semibold'
                      : 'bg-[#141310] text-[#B8AFA0] border-white/8 hover:text-[#F2EDE4]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          {(
            [
              ['showCoordinates', 'Coordinates'],
              ['showLegalMoves', 'Legal Moves'],
              ['showArrows', 'Engine Arrows'],
              ['soundEnabled', 'Move Sounds'],
              ['showWdl', 'WDL Stats'],
              ['adaptiveDepth', 'Adaptive Depth'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#141310] border border-white/6 text-[11px] text-[#D6CEC0] cursor-pointer"
            >
              <span>{label}</span>
              <input
                type="checkbox"
                checked={settings[key]}
                onChange={(e) => onUpdateSettings({ [key]: e.target.checked })}
                className="accent-[#D4A84F] cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Engine Hash */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-[#B8AFA0]">Engine Hash Table</span>
          <select
            value={settings.hashMb}
            onChange={(e) => onUpdateSettings({ hashMb: Number(e.target.value) })}
            aria-label="Engine hash memory size"
            className="px-2.5 py-1 rounded bg-[#141310] border border-white/10 text-xs font-mono-tabular text-[#E6DFD3] cursor-pointer"
          >
            {[16, 32, 64, 128].map((mb) => (
              <option key={mb} value={mb}>
                {mb} MB
              </option>
            ))}
          </select>
        </div>

        {/* Performance Center */}
        <div className="space-y-2.5 pt-2 border-t border-white/8">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-[#F2EDE4]">Performance Center</h4>
            <span className="text-[10px] font-medium text-[#D4A84F]">
              {performanceBudget?.statusLabel ?? 'Balanced'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-0.5 rounded-md bg-[#141310] border border-white/8">
            {(
              [
                ['battery_saver', 'Battery Saver', 'on'],
                ['balanced', 'Balanced', 'auto'],
                ['performance', 'Performance', 'off'],
                ['automatic', 'Automatic', 'auto'],
              ] as [PerformanceMode, string, 'on' | 'auto' | 'off'][]
            ).map(([modeId, label, legacyMode]) => {
              const currentMode: PerformanceMode =
                settings.performanceMode ??
                (settings.powerSaverMode === 'on'
                  ? 'battery_saver'
                  : settings.powerSaverMode === 'off'
                    ? 'performance'
                    : 'automatic');
              const active = currentMode === modeId;
              return (
                <button
                  key={modeId}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      performanceMode: modeId,
                      powerSaverMode: legacyMode,
                    })
                  }
                  className={`py-1.5 px-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#D4A84F] text-[#15130E] font-semibold'
                      : 'text-[#9E9689] hover:text-[#F2EDE4]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#B8AFA0]">Engine Workload</span>
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#141310] border border-white/8">
              {(
                [
                  ['eco', 'Eco'],
                  ['balanced', 'Balanced'],
                  ['max', 'Max'],
                ] as [EngineWorkload, string][]
              ).map(([wl, label]) => {
                const active = (settings.engineWorkload ?? 'balanced') === wl;
                return (
                  <button
                    key={wl}
                    type="button"
                    onClick={() => onUpdateSettings({ engineWorkload: wl })}
                    className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer ${
                      active
                        ? 'bg-[#D4A84F] text-[#15130E] font-semibold'
                        : 'text-[#9E9689] hover:text-[#F2EDE4]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#B8AFA0]">Animation Quality</span>
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#141310] border border-white/8">
              {(
                [
                  ['full', 'Full'],
                  ['reduced', 'Reduced'],
                  ['off', 'Off'],
                ] as [AnimationQuality, string][]
              ).map(([aq, label]) => {
                const active = (settings.animationQuality ?? 'full') === aq;
                return (
                  <button
                    key={aq}
                    type="button"
                    onClick={() => onUpdateSettings({ animationQuality: aq })}
                    className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer ${
                      active
                        ? 'bg-[#D4A84F] text-[#15130E] font-semibold'
                        : 'text-[#9E9689] hover:text-[#F2EDE4]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#141310] border border-white/6 text-[11px] text-[#D6CEC0] cursor-pointer">
            <span>Reduce Visual Effects (shadows &amp; glows)</span>
            <input
              type="checkbox"
              checked={Boolean(settings.reducedEffects)}
              onChange={(e) => onUpdateSettings({ reducedEffects: e.target.checked })}
              className="accent-[#D4A84F] cursor-pointer"
            />
          </label>

          {performanceBudget && deviceCapabilities && (
            <div className="rounded-md bg-[#141310] border border-white/6 px-2.5 py-2 text-[10px] text-[#9E9689] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="capitalize">
                  {deviceCapabilities.deviceClass} · {deviceCapabilities.hardwareConcurrency} cores
                  {deviceCapabilities.deviceMemoryGb ? ` · ${deviceCapabilities.deviceMemoryGb} GB` : ''}
                </span>
                <span className="font-mono-tabular text-[#D4A84F]">
                  {performanceBudget.effectiveHashMb} MB · {performanceBudget.allowSecondaryWorker ? '2' : '1'} worker
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="capitalize">
                  Governor: {performanceBudget.thermalState}
                  {performanceBudget.avgFrameMs > 0 ? ` (${performanceBudget.avgFrameMs}ms/frame)` : ''}
                </span>
                <span>
                  {deviceCapabilities.batterySupported && deviceCapabilities.batteryLevel !== null
                    ? `Battery ${Math.round(deviceCapabilities.batteryLevel * 100)}%${
                        deviceCapabilities.batteryCharging ? ' (charging)' : ''
                      }`
                    : `Live depth cap: d${performanceBudget.maxLiveDepth}`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Bot Search Time Budget */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-[#B8AFA0]">Bot Search Time</span>
          <select
            value={settings.botMoveTimeMs ?? 0}
            onChange={(e) => onUpdateSettings({ botMoveTimeMs: Number(e.target.value) })}
            aria-label="Bot search time budget"
            className="px-2.5 py-1 rounded bg-[#141310] border border-white/10 text-xs font-mono-tabular text-[#E6DFD3] cursor-pointer"
          >
            <option value={0}>Auto (By Elo)</option>
            <option value={500}>0.5s Fast</option>
            <option value={1000}>1.0s Balanced</option>
            <option value={2000}>2.0s Strong</option>
            <option value={4000}>4.0s Deep</option>
          </select>
        </div>
      </div>
    </div>
  );
};
