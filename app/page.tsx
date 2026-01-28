"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSocket } from "./contexts/SocketContext";
import { Button } from "./components/Button";

function LandingContent() {
  const router = useRouter();
  const { socket, isConnected, createRoom, joinRoom } = useSocket();
  const [mode, setMode] = useState<"menu" | "create" | "join">("menu");
  const [roomCode, setRoomCode] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // When opponent joins while creator is on create screen, auto-redirect to game
  useEffect(() => {
    if (!socket || mode !== "create" || !generatedCode) return;

    const handlePlayerJoined = () => {
      router.push(`/game/${generatedCode}`);
    };

    socket.on("player-joined", handlePlayerJoined);
    return () => {
      socket.off("player-joined", handlePlayerJoined);
    };
  }, [socket, mode, generatedCode, router]);

  const handleCreateGame = async () => {
    setIsLoading(true);
    setError("");
    try {
      const code = await createRoom();
      setGeneratedCode(code);
      setMode("create");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create game");
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinGame = async () => {
    if (!roomCode.trim()) {
      setError("Please enter a room code");
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      await joinRoom(roomCode.trim().toUpperCase());
      router.push(`/game/${roomCode.trim().toUpperCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join game");
    } finally {
      setIsLoading(false);
    }
  };

  const handleEnterGame = () => {
    router.push(`/game/${generatedCode}`);
  };

  const handleBack = () => {
    setMode("menu");
    setError("");
    setRoomCode("");
    setGeneratedCode("");
  };

  if (!isConnected) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <div className="animate-pulse text-foreground-muted">Connecting...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm flex flex-col items-center gap-8">
        {/* Logo / Title */}
        <div className="text-center">
          <h1 className="text-4xl sm:text-5xl font-bold text-accent mb-2">
            Knots & Crosses
          </h1>
          <p className="text-foreground-muted text-sm sm:text-base">
            Two-player tic-tac-toe
          </p>
        </div>

        {mode === "menu" && (
          <div className="w-full flex flex-col gap-4">
            <Button
              onClick={handleCreateGame}
              disabled={isLoading}
              fullWidth
              size="lg"
            >
              {isLoading ? "Creating..." : "Create Game"}
            </Button>
            <Button
              onClick={() => setMode("join")}
              variant="secondary"
              fullWidth
              size="lg"
            >
              Join Game
            </Button>
          </div>
        )}

        {mode === "create" && (
          <div className="w-full flex flex-col items-center gap-6">
            <div className="text-center">
              <p className="text-foreground-muted mb-3 text-sm">
                Share this code with your opponent:
              </p>
              <div className="bg-background-lighter rounded-2xl px-6 py-4 mb-2">
                <span className="text-4xl sm:text-5xl font-bold tracking-widest text-accent">
                  {generatedCode}
                </span>
              </div>
              <p className="text-foreground-muted text-xs">
                Waiting for player 2...
              </p>
            </div>

            <div className="w-full flex flex-col gap-3">
              <Button onClick={handleEnterGame} fullWidth size="lg">
                Enter Game
              </Button>
              <Button onClick={handleBack} variant="ghost" fullWidth>
                Back
              </Button>
            </div>
          </div>
        )}

        {mode === "join" && (
          <div className="w-full flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <label htmlFor="roomCode" className="text-sm text-foreground-muted">
                Enter room code:
              </label>
              <input
                id="roomCode"
                type="text"
                value={roomCode}
                onChange={(e) => {
                  setRoomCode(e.target.value.toUpperCase());
                  setError("");
                }}
                placeholder="XXXXXX"
                maxLength={6}
                className="w-full bg-background-lighter border-2 border-transparent focus:border-accent rounded-xl px-4 py-3 text-2xl text-center tracking-widest font-semibold outline-none transition-colors placeholder:text-foreground-muted/50"
                autoComplete="off"
                autoCapitalize="characters"
              />
            </div>

            {error && (
              <p className="text-red-400 text-sm text-center">{error}</p>
            )}

            <div className="flex flex-col gap-3">
              <Button
                onClick={handleJoinGame}
                disabled={isLoading || roomCode.length < 6}
                fullWidth
                size="lg"
              >
                {isLoading ? "Joining..." : "Join"}
              </Button>
              <Button onClick={handleBack} variant="ghost" fullWidth>
                Back
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Home() {
  return <LandingContent />;
}
