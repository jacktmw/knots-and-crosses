"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { io, Socket } from "socket.io-client";

type Player = "X" | "O";
type Cell = Player | null;

export interface GameState {
  board: Cell[];
  currentTurn: Player;
  winner: Player | "draw" | null;
  players: {
    X: string | null;
    O: string | null;
  };
  playAgainVotes: {
    X: boolean;
    O: boolean;
  };
}

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  createRoom: () => Promise<string>;
  joinRoom: (code: string) => Promise<{ gameState: GameState; playerRole: Player }>;
  makeMove: (code: string, cellIndex: number) => Promise<void>;
  playAgain: (code: string) => Promise<void>;
  leaveGame: (code: string) => void;
}

const SocketContext = createContext<SocketContextType | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socketInstance = io({
      transports: ["websocket", "polling"],
    });

    socketInstance.on("connect", () => {
      console.log("Connected to server");
      setIsConnected(true);
    });

    socketInstance.on("disconnect", () => {
      console.log("Disconnected from server");
      setIsConnected(false);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  const createRoom = (): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!socket) {
        reject(new Error("Not connected"));
        return;
      }

      socket.emit("create-room", (response: { success: boolean; code?: string; error?: string }) => {
        if (response.success && response.code) {
          resolve(response.code);
        } else {
          reject(new Error(response.error || "Failed to create room"));
        }
      });
    });
  };

  const joinRoom = (code: string): Promise<{ gameState: GameState; playerRole: Player }> => {
    return new Promise((resolve, reject) => {
      if (!socket) {
        reject(new Error("Not connected"));
        return;
      }

      socket.emit("join-room", code, (response: { success: boolean; error?: string; gameState?: GameState; playerRole?: Player }) => {
        if (response.success && response.gameState && response.playerRole) {
          resolve({ gameState: response.gameState, playerRole: response.playerRole });
        } else {
          reject(new Error(response.error || "Failed to join room"));
        }
      });
    });
  };

  const makeMove = (code: string, cellIndex: number): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (!socket) {
        reject(new Error("Not connected"));
        return;
      }

      socket.emit("make-move", { code, cellIndex }, (response: { success: boolean; error?: string }) => {
        if (response.success) {
          resolve();
        } else {
          reject(new Error(response.error || "Failed to make move"));
        }
      });
    });
  };

  const playAgain = (code: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (!socket) {
        reject(new Error("Not connected"));
        return;
      }

      socket.emit("play-again", code, (response: { success: boolean; error?: string }) => {
        if (response.success) {
          resolve();
        } else {
          reject(new Error(response.error || "Failed to request rematch"));
        }
      });
    });
  };

  const leaveGame = (code: string) => {
    if (socket) {
      socket.emit("leave-game", code);
    }
  };

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        createRoom,
        joinRoom,
        makeMove,
        playAgain,
        leaveGame,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error("useSocket must be used within a SocketProvider");
  }
  return context;
}
