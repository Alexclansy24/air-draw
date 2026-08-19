"use client";

import { useEffect, useRef, useState } from "react";
import {
  FilesetResolver,
  HandLandmarker,
  HandLandmarkerResult,
} from "@mediapipe/tasks-vision";

const MODEL_PATH = "/models/hand_landmarker.task";

const DRAWING_LINE_WIDTH = 5;
const SMOOTHING_FACTOR = 0.35;
const MIN_MOVEMENT = 2;

type Point = {
  x: number;
  y: number;
};

export default function Camera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const previousPointRef = useRef<Point | null>(null);
  const smoothedPointRef = useRef<Point | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [handDetected, setHandDetected] = useState(false);

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm",
        );

        const handLandmarker = await HandLandmarker.createFromOptions(
          vision,
          {
            baseOptions: {
              modelAssetPath: MODEL_PATH,
            },
            runningMode: "VIDEO",
            numHands: 1,
          },
        );

        if (!mounted) {
          handLandmarker.close();
          return;
        }

        handLandmarkerRef.current = handLandmarker;

        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });

        if (!mounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();

          detectHands();
        }
      } catch (err) {
        console.error("Camera initialization failed:", err);
        setError("Unable to initialize camera or hand tracking.");
      }
    };

    const detectHands = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const handLandmarker = handLandmarkerRef.current;

      if (!video || !canvas || !handLandmarker) {
        return;
      }

      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const result: HandLandmarkerResult =
          handLandmarker.detectForVideo(video, performance.now());

        const detected = result.landmarks.length > 0;

        setHandDetected(detected);

        const ctx = canvas.getContext("2d");

        if (!ctx) {
          return;
        }

        if (
          canvas.width !== video.videoWidth ||
          canvas.height !== video.videoHeight
        ) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;

          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.lineWidth = DRAWING_LINE_WIDTH;
        }

        if (!detected) {
          previousPointRef.current = null;
          smoothedPointRef.current = null;

          animationFrameRef.current =
            requestAnimationFrame(detectHands);

          return;
        }

        const indexFingerTip = result.landmarks[0][8];

        const rawPoint: Point = {
          x: indexFingerTip.x * canvas.width,
          y: indexFingerTip.y * canvas.height,
        };

        const previousSmoothedPoint = smoothedPointRef.current;

        const smoothedPoint: Point = previousSmoothedPoint
          ? {
              x:
                previousSmoothedPoint.x +
                (rawPoint.x - previousSmoothedPoint.x) *
                  SMOOTHING_FACTOR,
              y:
                previousSmoothedPoint.y +
                (rawPoint.y - previousSmoothedPoint.y) *
                  SMOOTHING_FACTOR,
            }
          : rawPoint;

        smoothedPointRef.current = smoothedPoint;

        const previousPoint = previousPointRef.current;

        if (previousPoint) {
          const distance = Math.hypot(
            smoothedPoint.x - previousPoint.x,
            smoothedPoint.y - previousPoint.y,
          );

          if (distance >= MIN_MOVEMENT) {
            ctx.beginPath();
            ctx.moveTo(previousPoint.x, previousPoint.y);
            ctx.lineTo(smoothedPoint.x, smoothedPoint.y);
            ctx.stroke();

            previousPointRef.current = smoothedPoint;
          }
        } else {
          previousPointRef.current = smoothedPoint;
        }
      }

      animationFrameRef.current =
        requestAnimationFrame(detectHands);
    };

    initialize();

    return () => {
      mounted = false;

      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());

      handLandmarkerRef.current?.close();
      handLandmarkerRef.current = null;
    };
  }, []);

  const clearDrawing = () => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    previousPointRef.current = null;
    smoothedPointRef.current = null;
  };

  if (error) {
    return (
      <div className="rounded-lg border border-red-500 p-4 text-red-500">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-lg">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="block h-auto w-full"
        />

        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      </div>

      <div className="flex items-center justify-between rounded-lg border p-4">
        <p>
          Hand detected:{" "}
          <span className="font-semibold">
            {handDetected ? "Yes" : "No"}
          </span>
        </p>

        <button
          type="button"
          onClick={clearDrawing}
          className="rounded-md bg-black px-4 py-2 text-white transition hover:opacity-80"
        >
          Clear
        </button>
      </div>
    </div>
  );
}