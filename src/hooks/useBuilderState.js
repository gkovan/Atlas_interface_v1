import { useState, useRef, useCallback } from "react";
import { clonePlan, DEFAULT_PLAN } from "../utils/plan-engine.js";

export function useBuilderState() {
  const [builderStep, setBuilderStep] = useState(0);
  const [builderPlan, _setBuilderPlan] = useState(() => clonePlan(DEFAULT_PLAN));
  const historyRef = useRef({ past: [], future: [] });

  const resetHistory = useCallback(() => {
    historyRef.current = { past: [], future: [] };
  }, []);

  const replaceBuilderPlan = useCallback((nextPlan) => {
    _setBuilderPlan(nextPlan);
  }, []);

  const setBuilderPlan = useCallback((planOrFn) => {
    _setBuilderPlan(prev => {
      const next = typeof planOrFn === "function" ? planOrFn(prev) : planOrFn;
      historyRef.current.past.push(prev);
      if (historyRef.current.past.length > 40) historyRef.current.past.shift();
      historyRef.current.future = [];
      return next;
    });
  }, []);

  const canUndo = historyRef.current.past.length > 0;
  const canRedo = historyRef.current.future.length > 0;

  const undo = useCallback(() => {
    if (!historyRef.current.past.length) return;
    _setBuilderPlan(currentPlan => {
      const prev = historyRef.current.past.pop();
      historyRef.current.future.push(currentPlan);
      return prev;
    });
  }, []);

  const redo = useCallback(() => {
    if (!historyRef.current.future.length) return;
    _setBuilderPlan(currentPlan => {
      const next = historyRef.current.future.pop();
      historyRef.current.past.push(currentPlan);
      return next;
    });
  }, []);

  const resetBuilder = useCallback((nextPlan = clonePlan(DEFAULT_PLAN), nextStep = 0) => {
    resetHistory();
    replaceBuilderPlan(nextPlan);
    setBuilderStep(nextStep);
  }, [replaceBuilderPlan, resetHistory]);

  const canNext = builderStep === 0
    ? !!builderPlan.splitKey
    : builderStep === 1
      ? builderPlan.weekTemplate.some(d => !d.isRest)
      : builderStep === 2
        ? builderPlan.weekTemplate.some(d => !d.isRest && d.exercises && d.exercises.length > 0)
        : true;

  return {
    builderStep,
    setBuilderStep,
    builderPlan,
    setBuilderPlan,
    canUndo,
    canRedo,
    undo,
    redo,
    canNext,
    resetBuilder,
  };
}
