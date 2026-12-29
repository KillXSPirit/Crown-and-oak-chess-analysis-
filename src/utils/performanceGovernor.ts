import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnimationQuality, EngineWorkload, PerformanceMode } from '../types/chess';

export type DeviceClass = 'phone' | 'tablet' | 'desktop';
export type ThermalState = 'nominal' | 'warm' | 'throttled';

export interface DeviceCapabilities {
  deviceClass: DeviceClass;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  prefersReducedMotion: boolean;
  batteryLevel: number | null; // 0..1 when Battery Status API is supported
  batteryCharging: boolean | null;
  batterySupported: boolean;
}

export interface EffectivePerformanceBudget {
  mode: PerformanceMode;
  deviceClass: DeviceClass;
  thermalState: ThermalState;
  isPowerSaverActive: boolean;
  effectiveHashMb: number;
  allowSecondaryWorker: boolean;
  engineThrottleMs: number;
  botThrottleMs: number;
  maxLiveDepth: number;
  maxLiveMultiPv: number;
  effectiveAnimationMs: number;
  animationQuality: AnimationQuality;
  reduceEffects: boolean;
  /** Optimization modes optimize rendering/engine cost — they NEVER hide analysis arrows. */
  keepArrowsVisible: true;
  evalCacheLimit: number;
  idleTerminateMs: number;
  avgFrameMs: number;
  statusLabel: string;
}

interface BatteryManagerLike {
  level: number;
  charging: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export function classifyDevice(viewportWidth: number, isCoarsePointer: boolean): DeviceClass {
  if (viewportWidth < 768) return 'phone';
  if (viewportWidth < 1180 && isCoarsePointer) return 'tablet';
  if (viewportWidth < 1024) return 'tablet';
  return 'desktop';
}

export function getInitialCapabilities(viewportWidth: number, isCoarsePointer: boolean): DeviceCapabilities {
  const deviceClass = classifyDevice(viewportWidth, isCoarsePointer);
  let hardwareConcurrency = 4;
  let deviceMemoryGb: number | null = null;
  let prefersReducedMotion = false;

  if (typeof navigator !== 'undefined') {
    if (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0) {
      hardwareConcurrency = navigator.hardwareConcurrency;
    }
    const navWithMem = navigator as Navigator & { deviceMemory?: number };
    if (typeof navWithMem.deviceMemory === 'number' && navWithMem.deviceMemory > 0) {
      deviceMemoryGb = navWithMem.deviceMemory;
    }
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      prefersReducedMotion = false;
    }
  }

  return {
    deviceClass,
    hardwareConcurrency,
    deviceMemoryGb,
    prefersReducedMotion,
    batteryLevel: null,
    batteryCharging: null,
    batterySupported: false,
  };
}

/**
 * Pure deterministic thermal hysteresis transition helper (unit-testable in Node).
 * Steps down promptly under sustained jank and recovers gradually after smooth windows.
 */
export function nextThermalState(
  current: ThermalState,
  avgFrameMs: number,
  smoothStreak: number
): { state: ThermalState; nextSmoothStreak: number } {
  if (avgFrameMs >= 36) {
    return { state: 'throttled', nextSmoothStreak: 0 };
  }
  if (avgFrameMs >= 25) {
    if (current === 'throttled') {
      return { state: 'throttled', nextSmoothStreak: 0 };
    }
    return { state: 'warm', nextSmoothStreak: 0 };
  }
  // Smooth frame window (< 25ms avg)
  if (avgFrameMs <= 20) {
    const nextStreak = smoothStreak + 1;
    // Gradual recovery: require 4 consecutive smooth windows (~10s+) before stepping up
    if (current === 'throttled' && nextStreak >= 4) {
      return { state: 'warm', nextSmoothStreak: 0 };
    }
    if (current === 'warm' && nextStreak >= 4) {
      return { state: 'nominal', nextSmoothStreak: 0 };
    }
    return { state: current, nextSmoothStreak: nextStreak };
  }
  return { state: current, nextSmoothStreak: smoothStreak };
}

export interface ResolveBudgetInput {
  mode: PerformanceMode;
  requestedHashMb: number;
  requestedDepth: number;
  requestedMultiPv: number;
  requestedAnimationMs: number;
  workload?: EngineWorkload;
  animationQuality?: AnimationQuality;
  reducedEffects?: boolean;
  capabilities: DeviceCapabilities;
  thermalState: ThermalState;
  avgFrameMs: number;
}

export function resolveEffectiveEngineBudget(input: ResolveBudgetInput): EffectivePerformanceBudget {
  const {
    mode,
    requestedHashMb,
    requestedDepth,
    requestedMultiPv,
    requestedAnimationMs,
    capabilities,
    thermalState,
    avgFrameMs,
  } = input;

  const isLowBattery =
    capabilities.batterySupported &&
    capabilities.batteryLevel !== null &&
    capabilities.batteryLevel <= 0.25 &&
    capabilities.batteryCharging === false;
  const isModerateBattery =
    capabilities.batterySupported &&
    capabilities.batteryLevel !== null &&
    capabilities.batteryLevel <= 0.45 &&
    capabilities.batteryCharging === false;
  const isLowSpecDevice =
    capabilities.deviceClass === 'phone' ||
    capabilities.hardwareConcurrency <= 4 ||
    (capabilities.deviceMemoryGb !== null && capabilities.deviceMemoryGb <= 4);

  const isAutomatic = mode === 'automatic';
  const thermalHot = thermalState === 'throttled';
  const thermalWarm = thermalState === 'warm';

  // Determine effective workload tier
  let effectiveWorkload: EngineWorkload = input.workload ?? 'balanced';
  if (!input.workload) {
    if (mode === 'battery_saver') effectiveWorkload = 'eco';
    else if (mode === 'performance') effectiveWorkload = 'max';
    else if (isAutomatic) {
      if (thermalHot || isLowBattery) effectiveWorkload = 'eco';
      else if (capabilities.deviceClass === 'desktop' && !isLowSpecDevice && !thermalWarm && !isModerateBattery) {
        effectiveWorkload = 'max';
      } else {
        effectiveWorkload = 'balanced';
      }
    } else {
      effectiveWorkload = isLowSpecDevice ? 'eco' : 'balanced';
    }
  }

  // Apply thermal / low-battery step-down automatically unless explicitly forced off in Performance
  const isPowerSaverActive =
    mode === 'battery_saver' ||
    effectiveWorkload === 'eco' ||
    thermalHot ||
    (isAutomatic && (isLowBattery || thermalWarm || capabilities.deviceClass === 'phone')) ||
    (mode === 'balanced' && (capabilities.deviceClass === 'phone' || isLowBattery || thermalWarm));

  // Hash memory tailored by device class + workload + thermal state
  let effectiveHashMb = requestedHashMb;
  if (isPowerSaverActive || effectiveWorkload === 'eco' || thermalHot) {
    effectiveHashMb = 16;
  } else if (capabilities.deviceClass === 'phone') {
    // Hard mobile memory guard: keep phones snappy & prevent WASM heap bloat even on Max workload
    effectiveHashMb = Math.min(32, requestedHashMb);
  } else if (capabilities.deviceClass === 'tablet') {
    effectiveHashMb = Math.min(mode === 'performance' ? 64 : 32, requestedHashMb);
  } else if (mode === 'performance' && !thermalWarm) {
    effectiveHashMb = Math.max(64, Math.min(128, requestedHashMb));
  } else {
    effectiveHashMb = Math.min(32, requestedHashMb);
  }

  // Secondary concurrent WASM engine worker: strictly forbidden on phones, eco, hot, or low battery
  const allowSecondaryWorker =
    !isPowerSaverActive &&
    !thermalWarm &&
    !thermalHot &&
    !isLowBattery &&
    capabilities.deviceClass !== 'phone' &&
    effectiveWorkload !== 'eco' &&
    (mode === 'performance' ||
      (capabilities.deviceClass === 'desktop' && capabilities.hardwareConcurrency >= 6));

  // Live UI update throttle (higher = fewer React renders & less battery/heat)
  let engineThrottleMs = 110;
  let botThrottleMs = 120;
  if (thermalHot || mode === 'battery_saver' || effectiveWorkload === 'eco') {
    engineThrottleMs = capabilities.deviceClass === 'phone' ? 240 : 195;
    botThrottleMs = 220;
  } else if (thermalWarm || capabilities.deviceClass === 'phone') {
    engineThrottleMs = 185;
    botThrottleMs = 175;
  } else if (capabilities.deviceClass === 'tablet') {
    engineThrottleMs = mode === 'performance' ? 110 : 145;
    botThrottleMs = 135;
  } else if (mode === 'performance' && effectiveWorkload === 'max') {
    engineThrottleMs = 80;
    botThrottleMs = 95;
  }

  // Live background depth cap (never lowers user-requested Game Review depth unnecessarily)
  let maxLiveDepth = Math.max(1, Math.min(30, requestedDepth));
  if (thermalHot) {
    maxLiveDepth = Math.min(maxLiveDepth, 10);
  } else if (mode === 'battery_saver' || effectiveWorkload === 'eco') {
    maxLiveDepth = Math.min(maxLiveDepth, capabilities.deviceClass === 'phone' ? 12 : 14);
  } else if (isAutomatic && (isLowBattery || thermalWarm)) {
    maxLiveDepth = Math.min(maxLiveDepth, 12);
  } else if (capabilities.deviceClass === 'phone' && mode !== 'performance') {
    maxLiveDepth = Math.min(maxLiveDepth, 14);
  }

  let maxLiveMultiPv = Math.max(1, Math.min(3, requestedMultiPv));
  if (thermalHot || (mode === 'battery_saver' && capabilities.deviceClass === 'phone')) {
    maxLiveMultiPv = Math.min(maxLiveMultiPv, 2);
  }

  // Animation quality resolution
  let animationQuality: AnimationQuality = input.animationQuality ?? 'full';
  if (capabilities.prefersReducedMotion || requestedAnimationMs === 0) {
    animationQuality = 'off';
  } else if (!input.animationQuality) {
    if (thermalHot || mode === 'battery_saver') {
      animationQuality = 'reduced';
    } else if (isAutomatic && (thermalWarm || isLowBattery)) {
      animationQuality = 'reduced';
    } else {
      animationQuality = 'full';
    }
  } else if (thermalHot && animationQuality === 'full') {
    animationQuality = 'reduced';
  }

  const effectiveAnimationMs =
    animationQuality === 'off'
      ? 0
      : animationQuality === 'reduced'
        ? Math.min(requestedAnimationMs || 120, 100)
        : requestedAnimationMs;

  const reduceEffects =
    Boolean(input.reducedEffects) ||
    mode === 'battery_saver' ||
    thermalHot ||
    (isAutomatic && (isLowBattery || thermalWarm)) ||
    (capabilities.deviceClass === 'phone' && mode !== 'performance');

  const evalCacheLimit =
    mode === 'battery_saver' || thermalHot
      ? 100
      : capabilities.deviceClass === 'phone'
        ? 140
        : capabilities.deviceClass === 'tablet'
          ? 240
          : mode === 'performance'
            ? 420
            : 320;

  const idleTerminateMs =
    mode === 'battery_saver' || thermalHot
      ? 35_000
      : capabilities.deviceClass === 'phone'
        ? 50_000
        : mode === 'performance'
          ? 180_000
          : 90_000;

  let statusLabel = 'Balanced';
  if (thermalHot) statusLabel = 'Cooling Down (Auto-Throttled)';
  else if (thermalWarm) statusLabel = 'Warm (Lighter Workload)';
  else if (isLowBattery && isAutomatic) statusLabel = 'Low Battery (Eco Active)';
  else if (mode === 'battery_saver') statusLabel = 'Battery Saver';
  else if (mode === 'performance') statusLabel = 'Performance';
  else if (mode === 'automatic') statusLabel = `Auto (${capabilities.deviceClass})`;

  return {
    mode,
    deviceClass: capabilities.deviceClass,
    thermalState,
    isPowerSaverActive,
    effectiveHashMb,
    allowSecondaryWorker,
    engineThrottleMs,
    botThrottleMs,
    maxLiveDepth,
    maxLiveMultiPv,
    effectiveAnimationMs,
    animationQuality,
    reduceEffects,
    keepArrowsVisible: true,
    evalCacheLimit,
    idleTerminateMs,
    avgFrameMs: Math.round(avgFrameMs * 10) / 10,
    statusLabel,
  };
}

export function usePerformanceGovernor(params: {
  mode: PerformanceMode;
  requestedHashMb: number;
  requestedDepth: number;
  requestedMultiPv: number;
  requestedAnimationMs: number;
  workload?: EngineWorkload;
  animationQuality?: AnimationQuality;
  reducedEffects?: boolean;
  viewportWidth: number;
  isCoarsePointer: boolean;
  isPageVisible: boolean;
  isEngineBusy: boolean;
}): {
  budget: EffectivePerformanceBudget;
  capabilities: DeviceCapabilities;
} {
  const [capabilities, setCapabilities] = useState<DeviceCapabilities>(() =>
    getInitialCapabilities(params.viewportWidth, params.isCoarsePointer)
  );
  const [thermalState, setThermalState] = useState<ThermalState>('nominal');
  const [avgFrameMs, setAvgFrameMs] = useState<number>(16.7);
  const smoothStreakRef = useRef<number>(0);

  // Keep deviceClass synced with viewport orientation / resize (e.g., iPad rotate)
  useEffect(() => {
    const nextClass = classifyDevice(params.viewportWidth, params.isCoarsePointer);
    setCapabilities((prev) =>
      prev.deviceClass === nextClass ? prev : { ...prev, deviceClass: nextClass }
    );
  }, [params.viewportWidth, params.isCoarsePointer]);

  // Listen to prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      setCapabilities((prev) => ({ ...prev, prefersReducedMotion: mq.matches }));
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Optional Battery Status API (only used where browsers natively expose it)
  useEffect(() => {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> }) : undefined;
    if (!nav?.getBattery) return;

    let mounted = true;
    let batteryRef: BatteryManagerLike | null = null;
    const syncBattery = () => {
      if (!mounted || !batteryRef) return;
      setCapabilities((prev) => ({
        ...prev,
        batterySupported: true,
        batteryLevel: batteryRef ? batteryRef.level : null,
        batteryCharging: batteryRef ? batteryRef.charging : null,
      }));
    };

    nav
      .getBattery()
      .then((bat) => {
        if (!mounted) return;
        batteryRef = bat;
        syncBattery();
        bat.addEventListener?.('levelchange', syncBattery);
        bat.addEventListener?.('chargingchange', syncBattery);
      })
      .catch(() => {
        // Ignore unsupported / blocked battery API
      });

    return () => {
      mounted = false;
      batteryRef?.removeEventListener?.('levelchange', syncBattery);
      batteryRef?.removeEventListener?.('chargingchange', syncBattery);
    };
  }, []);

  // Lightweight active-only frame-time sampler (stops completely when page hidden or idle!)
  useEffect(() => {
    if (!params.isPageVisible || typeof window === 'undefined' || !params.isEngineBusy) {
      return;
    }

    let rafId: number | null = null;
    let cancelled = false;
    let lastTs = 0;
    let windowStart = performance.now();
    let frameCount = 0;
    let frameSum = 0;

    const tick = (ts: number) => {
      if (cancelled) return;
      if (lastTs > 0) {
        const dt = ts - lastTs;
        // Ignore browser background tab jumps (> 250ms)
        if (dt > 0 && dt < 250) {
          frameSum += dt;
          frameCount += 1;
        }
      }
      lastTs = ts;

      if (ts - windowStart >= 2500 && frameCount >= 10) {
        const avg = frameSum / frameCount;
        frameSum = 0;
        frameCount = 0;
        windowStart = ts;
        setAvgFrameMs((prev) => (Math.abs(prev - avg) >= 0.8 ? avg : prev));
        setThermalState((prev) => {
          const next = nextThermalState(prev, avg, smoothStreakRef.current);
          smoothStreakRef.current = next.nextSmoothStreak;
          return next.state;
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [params.isPageVisible, params.isEngineBusy]);

  const budget = useMemo(
    () =>
      resolveEffectiveEngineBudget({
        mode: params.mode,
        requestedHashMb: params.requestedHashMb,
        requestedDepth: params.requestedDepth,
        requestedMultiPv: params.requestedMultiPv,
        requestedAnimationMs: params.requestedAnimationMs,
        workload: params.workload,
        animationQuality: params.animationQuality,
        reducedEffects: params.reducedEffects,
        capabilities,
        thermalState,
        avgFrameMs,
      }),
    [
      params.mode,
      params.requestedHashMb,
      params.requestedDepth,
      params.requestedMultiPv,
      params.requestedAnimationMs,
      params.workload,
      params.animationQuality,
      params.reducedEffects,
      capabilities,
      thermalState,
      avgFrameMs,
    ]
  );

  return { budget, capabilities };
}
