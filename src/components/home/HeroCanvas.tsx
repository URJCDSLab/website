"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { attachHeroFieldController, type HeroFieldController } from "./heroFieldController";
import { type DataPoint, createStructuredPoints } from "./heroFieldPhysics";

interface HeroCanvasProps {
  paused?: boolean;
}

export function HeroCanvas({ paused = false }: HeroCanvasProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const { resolvedTheme } = useTheme();

  const pointsRef = React.useRef<DataPoint[]>([]);
  const timeRef = React.useRef(0);
  const pausedRef = React.useRef(paused);
  const isDarkRef = React.useRef(resolvedTheme === "dark");
  const controllerRef = React.useRef<HeroFieldController | null>(null);

  React.useEffect(() => {
    pausedRef.current = paused;
    controllerRef.current?.syncLoop();
  }, [paused]);

  React.useEffect(() => {
    isDarkRef.current = resolvedTheme === "dark";
    controllerRef.current?.syncLoop();
  }, [resolvedTheme]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !parent || !ctx) return;

    if (pointsRef.current.length === 0) {
      pointsRef.current = createStructuredPoints();
    }

    const controller = attachHeroFieldController({
      canvas,
      parent,
      ctx,
      points: pointsRef.current,
      timeRef,
      pausedRef,
      isDarkRef,
    });
    controllerRef.current = controller;

    return () => {
      controllerRef.current = null;
      controller.destroy();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="hero-scroll-canvas hero-interactive-canvas absolute inset-0 w-full h-full"
      aria-hidden="true"
    />
  );
}
