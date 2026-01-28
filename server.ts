import { createServer } from "http";
import next from "next";
import { Server, Socket } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// Game types
type Player = "X" | "O";
type Cell = Player | null;
type Board = Cell[];

interface GameState {
  board: Board;
  currentTurn: Player;
  winner: Player | "draw" | null;
  players: {
    X: string | null; // socket id
    O: string | null;
  };
  playAgainVotes: {
    X: boolean;
    O: boolean;
  };
}

interface Room {
  code: string;
  gameState: GameState;
  createdAt: number;
}

// In-memory storage for game rooms
const rooms = new Map<string, Room>();

// Generate a 6-character room code
function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Removed ambiguous chars (0, O, 1, I)
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  // Ensure uniqueness
  if (rooms.has(code)) {
    return generateRoomCode();
  }
  return code;
}

// Create initial game state
function createInitialGameState(): GameState {
  return {
    board: Array(9).fill(null),
    currentTurn: "X",
    winner: null,
    players: { X: null, O: null },
    playAgainVotes: { X: false, O: false },
  };
}

// Check for winner
function checkWinner(board: Board): Player | "draw" | null {
  const lines = [
    [0, 1, 2], // rows
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6], // columns
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8], // diagonals
    [2, 4, 6],
  ];

  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a] as Player;
    }
  }

  // Check for draw
  if (board.every((cell) => cell !== null)) {
    return "draw";
  }

  return null;
}

// Get player role from socket id
function getPlayerRole(room: Room, socketId: string): Player | null {
  if (room.gameState.players.X === socketId) return "X";
  if (room.gameState.players.O === socketId) return "O";
  return null;
}

// Clean up old rooms (older than 1 hour)
function cleanupOldRooms() {
  const oneHourAgo = Date.now() - 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (room.createdAt < oneHourAgo) {
      rooms.delete(code);
    }
  }
}

// Run cleanup every 10 minutes
setInterval(cleanupOldRooms, 10 * 60 * 1000);

app.prepare().then(() => {
  const httpServer = createServer(handle);

  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket: Socket) => {
    console.log("Client connected:", socket.id);

    // Create a new game room
    socket.on("create-room", (callback: (response: { success: boolean; code?: string; error?: string }) => void) => {
      const code = generateRoomCode();
      const room: Room = {
        code,
        gameState: createInitialGameState(),
        createdAt: Date.now(),
      };
      room.gameState.players.X = socket.id;
      rooms.set(code, room);
      socket.join(code);
      
      console.log(`Room ${code} created by ${socket.id}`);
      callback({ success: true, code });
    });

    // Join an existing game room
    socket.on("join-room", (code: string, callback: (response: { success: boolean; error?: string; gameState?: GameState; playerRole?: Player }) => void) => {
      const room = rooms.get(code.toUpperCase());
      
      if (!room) {
        callback({ success: false, error: "Room not found" });
        return;
      }

      // Check if player is already in this room
      const existingRole = getPlayerRole(room, socket.id);
      if (existingRole) {
        socket.join(code);
        callback({ success: true, gameState: room.gameState, playerRole: existingRole });
        return;
      }

      // Check if room is full
      if (room.gameState.players.X && room.gameState.players.O) {
        callback({ success: false, error: "Room is full" });
        return;
      }

      // Assign player to O slot
      room.gameState.players.O = socket.id;
      socket.join(code.toUpperCase());
      
      console.log(`Player ${socket.id} joined room ${code} as O`);
      
      // Notify the other player that someone joined
      socket.to(code.toUpperCase()).emit("player-joined", room.gameState);
      
      callback({ success: true, gameState: room.gameState, playerRole: "O" });
    });

    // Make a move
    socket.on("make-move", (data: { code: string; cellIndex: number }, callback: (response: { success: boolean; error?: string }) => void) => {
      const room = rooms.get(data.code.toUpperCase());
      
      if (!room) {
        callback({ success: false, error: "Room not found" });
        return;
      }

      const playerRole = getPlayerRole(room, socket.id);
      
      if (!playerRole) {
        callback({ success: false, error: "You are not in this game" });
        return;
      }

      if (room.gameState.winner) {
        callback({ success: false, error: "Game is already over" });
        return;
      }

      if (room.gameState.currentTurn !== playerRole) {
        callback({ success: false, error: "Not your turn" });
        return;
      }

      if (room.gameState.board[data.cellIndex] !== null) {
        callback({ success: false, error: "Cell is already occupied" });
        return;
      }

      // Make the move
      room.gameState.board[data.cellIndex] = playerRole;
      
      // Check for winner
      const winner = checkWinner(room.gameState.board);
      if (winner) {
        room.gameState.winner = winner;
      } else {
        // Switch turns
        room.gameState.currentTurn = playerRole === "X" ? "O" : "X";
      }

      // Broadcast updated game state to all players in the room
      io.to(data.code.toUpperCase()).emit("game-update", room.gameState);
      
      callback({ success: true });
    });

    // Play again vote
    socket.on("play-again", (code: string, callback: (response: { success: boolean; error?: string }) => void) => {
      const room = rooms.get(code.toUpperCase());
      
      if (!room) {
        callback({ success: false, error: "Room not found" });
        return;
      }

      const playerRole = getPlayerRole(room, socket.id);
      
      if (!playerRole) {
        callback({ success: false, error: "You are not in this game" });
        return;
      }

      room.gameState.playAgainVotes[playerRole] = true;

      // Check if both players voted to play again
      if (room.gameState.playAgainVotes.X && room.gameState.playAgainVotes.O) {
        // Reset the game
        room.gameState.board = Array(9).fill(null);
        room.gameState.winner = null;
        room.gameState.currentTurn = "X";
        room.gameState.playAgainVotes = { X: false, O: false };
        
        io.to(code.toUpperCase()).emit("game-update", room.gameState);
        io.to(code.toUpperCase()).emit("game-restarted");
      } else {
        // Notify other player
        socket.to(code.toUpperCase()).emit("opponent-wants-rematch");
      }

      callback({ success: true });
    });

    // Leave game / go back to menu
    socket.on("leave-game", (code: string) => {
      const room = rooms.get(code.toUpperCase());
      
      if (room) {
        const playerRole = getPlayerRole(room, socket.id);
        
        if (playerRole) {
          room.gameState.players[playerRole] = null;
          socket.leave(code.toUpperCase());
          
          // Notify other player
          socket.to(code.toUpperCase()).emit("opponent-left");
          
          // If both players left, delete the room
          if (!room.gameState.players.X && !room.gameState.players.O) {
            rooms.delete(code.toUpperCase());
            console.log(`Room ${code} deleted (empty)`);
          }
        }
      }
    });

    // Handle disconnect
    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
      
      // Find and clean up any rooms this player was in
      for (const [code, room] of rooms.entries()) {
        const playerRole = getPlayerRole(room, socket.id);
        
        if (playerRole) {
          room.gameState.players[playerRole] = null;
          
          // Notify other player
          socket.to(code).emit("opponent-disconnected");
          
          // If both players gone, delete room
          if (!room.gameState.players.X && !room.gameState.players.O) {
            rooms.delete(code);
            console.log(`Room ${code} deleted (both disconnected)`);
          }
        }
      }
    });
  });

  httpServer.listen(port, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
  });
});
