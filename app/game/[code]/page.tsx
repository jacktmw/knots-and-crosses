"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSocket, GameState } from "../../contexts/SocketContext";
import { GameBoard } from "../../components/GameBoard";
import { Button } from "../../components/Button";

type Player = "X" | "O";

function GameContent() {
  const params = useParams();
  const router = useRouter();
  const code = (params.code as string).toUpperCase();
  
  const { socket, isConnected, joinRoom, makeMove, playAgain, leaveGame } = useSocket();
  
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [playerRole, setPlayerRole] = useState<Player | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [waitingForRematch, setWaitingForRematch] = useState(false);
  const [opponentWantsRematch, setOpponentWantsRematch] = useState(false);

  // Join the room on mount
  useEffect(() => {
    if (!isConnected || !code) return;

    const join = async () => {
      try {
        const result = await joinRoom(code);
        setGameState(result.gameState);
        setPlayerRole(result.playerRole);
        setIsLoading(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to join game");
        setIsLoading(false);
      }
    };

    join();
  }, [isConnected, code, joinRoom]);

  // Listen for game updates
  useEffect(() => {
    if (!socket) return;

    const handleGameUpdate = (newGameState: GameState) => {
      setGameState(newGameState);
    };

    const handlePlayerJoined = (newGameState: GameState) => {
      setGameState(newGameState);
    };

    const handleOpponentLeft = () => {
      setOpponentLeft(true);
    };

    const handleOpponentDisconnected = () => {
      setOpponentLeft(true);
    };

    const handleOpponentWantsRematch = () => {
      setOpponentWantsRematch(true);
    };

    const handleGameRestarted = () => {
      setWaitingForRematch(false);
      setOpponentWantsRematch(false);
    };

    socket.on("game-update", handleGameUpdate);
    socket.on("player-joined", handlePlayerJoined);
    socket.on("opponent-left", handleOpponentLeft);
    socket.on("opponent-disconnected", handleOpponentDisconnected);
    socket.on("opponent-wants-rematch", handleOpponentWantsRematch);
    socket.on("game-restarted", handleGameRestarted);

    return () => {
      socket.off("game-update", handleGameUpdate);
      socket.off("player-joined", handlePlayerJoined);
      socket.off("opponent-left", handleOpponentLeft);
      socket.off("opponent-disconnected", handleOpponentDisconnected);
      socket.off("opponent-wants-rematch", handleOpponentWantsRematch);
      socket.off("game-restarted", handleGameRestarted);
    };
  }, [socket]);

  const handleCellClick = useCallback(async (index: number) => {
    if (!gameState || !playerRole) return;
    if (gameState.winner) return;
    if (gameState.currentTurn !== playerRole) return;
    if (gameState.board[index] !== null) return;

    try {
      await makeMove(code, index);
    } catch (err) {
      console.error("Move failed:", err);
    }
  }, [gameState, playerRole, code, makeMove]);

  const handlePlayAgain = async () => {
    setWaitingForRematch(true);
    try {
      await playAgain(code);
    } catch (err) {
      console.error("Play again failed:", err);
      setWaitingForRematch(false);
    }
  };

  const handleBackToMenu = () => {
    leaveGame(code);
    router.push("/");
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center p-6">
        <div className="animate-pulse text-foreground-muted">
          {isConnected ? "Joining game..." : "Connecting..."}
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center p-6 gap-6">
        <div className="text-red-400 text-center">{error}</div>
        <Button onClick={() => router.push("/")} variant="secondary">
          Back to Menu
        </Button>
      </div>
    );
  }

  // Opponent left state
  if (opponentLeft) {
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center p-6 gap-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Opponent Left
          </h2>
          <p className="text-foreground-muted">
            Your opponent has left the game.
          </p>
        </div>
        <Button onClick={handleBackToMenu} fullWidth size="lg">
          Back to Menu
        </Button>
      </div>
    );
  }

  if (!gameState || !playerRole) {
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center p-6">
        <div className="text-foreground-muted">Loading game...</div>
      </div>
    );
  }

  const isWaiting = !gameState.players.X || !gameState.players.O;
  const isMyTurn = gameState.currentTurn === playerRole;
  const opponentRole: Player = playerRole === "X" ? "O" : "X";

  // Determine end game state
  let endGameMessage = "";
  let endGameSubtext = "";
  if (gameState.winner === "draw") {
    endGameMessage = "It's a Draw!";
    endGameSubtext = "Well played!";
  } else if (gameState.winner === playerRole) {
    endGameMessage = "You Won!";
    endGameSubtext = "Congratulations!";
  } else if (gameState.winner) {
    endGameMessage = "You Lost";
    endGameSubtext = "Better luck next time!";
  }

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col p-4 sm:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={handleBackToMenu}
          className="text-foreground-muted hover:text-foreground transition-colors p-2 -ml-2"
          aria-label="Back to menu"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7"/>
          </svg>
        </button>
        <div className="bg-background-lighter rounded-lg px-3 py-1.5">
          <span className="text-sm text-foreground-muted">Room: </span>
          <span className="font-semibold tracking-wider">{code}</span>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col items-center justify-center gap-6">
        {/* Waiting for opponent */}
        {isWaiting && !gameState.winner && (
          <div className="text-center mb-4">
            <p className="text-foreground-muted animate-pulse">
              Waiting for opponent to join...
            </p>
            <p className="text-sm text-foreground-muted mt-2">
              Share code: <span className="font-bold text-accent">{code}</span>
            </p>
          </div>
        )}

        {/* Player indicator */}
        {!isWaiting && !gameState.winner && (
          <div className="text-center mb-2">
            <p className="text-sm text-foreground-muted mb-1">
              You are{" "}
              <span className={playerRole === "X" ? "text-player-x font-bold" : "text-player-o font-bold"}>
                {playerRole}
              </span>
            </p>
            <p className={`text-lg font-semibold ${isMyTurn ? "text-accent" : "text-foreground-muted"}`}>
              {isMyTurn ? "Your turn" : "Opponent's turn"}
            </p>
          </div>
        )}

        {/* End game message */}
        {gameState.winner && (
          <div className="text-center mb-4">
            <h2 className={`text-3xl sm:text-4xl font-bold mb-1 ${
              gameState.winner === playerRole 
                ? "text-accent" 
                : gameState.winner === "draw" 
                  ? "text-foreground" 
                  : "text-foreground-muted"
            }`}>
              {endGameMessage}
            </h2>
            <p className="text-foreground-muted">{endGameSubtext}</p>
          </div>
        )}

        {/* Game board */}
        <GameBoard
          board={gameState.board}
          onCellClick={handleCellClick}
          disabled={isWaiting || !!gameState.winner}
          currentTurn={gameState.currentTurn}
          playerRole={playerRole}
        />

        {/* Turn indicator dots */}
        {!isWaiting && !gameState.winner && (
          <div className="flex items-center gap-4 mt-2">
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${
                gameState.currentTurn === "X" 
                  ? "bg-player-x animate-pulse" 
                  : "bg-player-x/30"
              }`} />
              <span className={`text-sm ${
                gameState.currentTurn === "X" ? "text-player-x" : "text-foreground-muted"
              }`}>
                X {playerRole === "X" ? "(You)" : ""}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${
                gameState.currentTurn === "O" 
                  ? "bg-player-o animate-pulse" 
                  : "bg-player-o/30"
              }`} />
              <span className={`text-sm ${
                gameState.currentTurn === "O" ? "text-player-o" : "text-foreground-muted"
              }`}>
                O {playerRole === "O" ? "(You)" : ""}
              </span>
            </div>
          </div>
        )}

        {/* End game buttons */}
        {gameState.winner && (
          <div className="w-full max-w-[320px] sm:max-w-[400px] flex flex-col gap-3 mt-4">
            {opponentWantsRematch && !waitingForRematch && (
              <p className="text-center text-sm text-accent mb-2">
                Opponent wants a rematch!
              </p>
            )}
            
            {waitingForRematch ? (
              <div className="text-center text-foreground-muted animate-pulse">
                Waiting for opponent...
              </div>
            ) : (
              <Button onClick={handlePlayAgain} fullWidth size="lg">
                Play Again
              </Button>
            )}
            
            <Button onClick={handleBackToMenu} variant="secondary" fullWidth>
              Back to Menu
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function GamePage() {
  return <GameContent />;
}
