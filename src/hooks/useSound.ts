import { useCallback } from 'react';
import {
  playArmorCrack,
  playArrowRelease,
  playBlockedTap,
  playHintPing,
  playKeyUnlock,
  playLevelComplete,
  playLockedRattle,
  playOutOfHearts,
  playSelectTick,
  playUiTap,
  playUndoTap,
} from '../utils/audio';

export function useSound(enabled: boolean) {
  const playClear = useCallback(() => {
    if (enabled) playArrowRelease();
  }, [enabled]);

  const playBlocked = useCallback(() => {
    if (enabled) playBlockedTap();
  }, [enabled]);

  const playCrack = useCallback(() => {
    if (enabled) playArmorCrack();
  }, [enabled]);

  const playUnlock = useCallback(() => {
    if (enabled) playKeyUnlock();
  }, [enabled]);

  const playLocked = useCallback(() => {
    if (enabled) playLockedRattle();
  }, [enabled]);

  const playUndo = useCallback(() => {
    if (enabled) playUndoTap();
  }, [enabled]);

  const playHint = useCallback(() => {
    if (enabled) playHintPing();
  }, [enabled]);

  const playSelect = useCallback(() => {
    if (enabled) playSelectTick();
  }, [enabled]);

  const playTap = useCallback(() => {
    if (enabled) playUiTap();
  }, [enabled]);

  const playWin = useCallback(() => {
    if (enabled) playLevelComplete();
  }, [enabled]);

  const playLoss = useCallback(() => {
    if (enabled) playOutOfHearts();
  }, [enabled]);

  return {
    playClear,
    playBlocked,
    playCrack,
    playUnlock,
    playLocked,
    playUndo,
    playHint,
    playSelect,
    playTap,
    playWin,
    playLoss,
  } as const;
}
