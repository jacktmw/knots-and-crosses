"use client";

type Player = "X" | "O";
type Cell = Player | null;

interface GameBoardProps {
  board: Cell[];
  onCellClick: (index: number) => void;
  disabled?: boolean;
  currentTurn: Player;
  playerRole: Player;
}

export function GameBoard({ board, onCellClick, disabled, currentTurn, playerRole }: GameBoardProps) {
  const isMyTurn = currentTurn === playerRole;

  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-[320px] sm:max-w-[400px] aspect-square mx-auto">
      {board.map((cell, index) => (
        <button
          key={index}
          onClick={() => onCellClick(index)}
          disabled={disabled || cell !== null || !isMyTurn}
          className={`
            aspect-square rounded-xl sm:rounded-2xl
            bg-background-lighter
            flex items-center justify-center
            text-5xl sm:text-6xl md:text-7xl font-bold
            transition-all duration-150
            ${!disabled && cell === null && isMyTurn 
              ? "hover:bg-background-lighter/80 active:scale-95 cursor-pointer" 
              : "cursor-not-allowed"
            }
            ${cell === null && isMyTurn && !disabled ? "hover:opacity-80" : ""}
          `}
          aria-label={`Cell ${index + 1}${cell ? `, marked ${cell}` : ", empty"}`}
        >
          {cell === "X" && (
            <span className="text-player-x drop-shadow-[0_0_8px_rgba(45,212,191,0.5)]">
              X
            </span>
          )}
          {cell === "O" && (
            <span className="text-player-o drop-shadow-[0_0_8px_rgba(251,146,60,0.5)]">
              O
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
