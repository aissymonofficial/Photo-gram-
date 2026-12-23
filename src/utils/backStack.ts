import { useEffect, useRef } from 'react';

interface BackEntry {
  id: symbol;
  handler: () => void;
}

const backStack: BackEntry[] = [];
const listeners = new Set<() => void>();

const notifyListeners = () => {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  });
};

export const subscribeBackStack = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const hasChildBackHandlers = (): boolean => backStack.length > 0;

export const runTopChildBackHandler = (): boolean => {
  const top = backStack[backStack.length - 1];
  if (!top) return false;
  top.handler();
  return true;
};

export const useBackHandler = (isActive: boolean, handler: () => void): void => {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!isActive) return;
    const entry: BackEntry = {
      id: Symbol('back_entry'),
      handler: () => handlerRef.current(),
    };
    backStack.push(entry);
    notifyListeners();

    return () => {
      const idx = backStack.findIndex((item) => item.id === entry.id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
        notifyListeners();
      }
    };
  }, [isActive]);
};
