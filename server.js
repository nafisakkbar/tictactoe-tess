const express = require('express');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

let gameRooms = {}; 

function createRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function createNewGameState() {
  return {
    board: ["", "", "", "", "", "", "", "", ""],
    currentPlayer: 'X', 
    gameActive: true
  };
}

io.on('connection', (socket) => {
  console.log('A user connected:', socket.id);

  let joinedRoom = null;

  for (const roomId in gameRooms) {
    if (gameRooms[roomId].players.length === 1) {
      joinedRoom = roomId;
      break;
    }
  }

  if (joinedRoom) {
    socket.join(joinedRoom);
    gameRooms[joinedRoom].players.push(socket.id);
    
    socket.emit('gameStart', { symbol: 'O' });

    io.to(joinedRoom).emit('gameUpdate', {
      board: gameRooms[joinedRoom].gameState.board,
      turn: gameRooms[joinedRoom].gameState.currentPlayer,
      message: "Player O joined! Player X's turn."
    });

  } else {
    joinedRoom = createRoomId();
    socket.join(joinedRoom);
    
    gameRooms[joinedRoom] = {
      players: [socket.id],
      gameState: createNewGameState()
    };
    
    socket.emit('gameStart', { symbol: 'X' });
    socket.emit('statusMessage', `Waiting for opponent... Your room ID is ${joinedRoom}`);
  }

  socket.on('playerMove', (data) => {
    const roomId = Array.from(socket.rooms)[1]; 
    if (!roomId || !gameRooms[roomId]) return;

    let room = gameRooms[roomId];
    let state = room.gameState;

    const playerSymbol = room.players.indexOf(socket.id) === 0 ? 'X' : 'O';
    if (state.gameActive && 
        state.currentPlayer === playerSymbol &&
        state.board[data.index] === "") {

      state.board[data.index] = playerSymbol;
      const { won, draw } = checkGameResult(state.board);

      if (won) {
        state.gameActive = false;
        io.to(roomId).emit('gameOver', { winner: playerSymbol, board: state.board });
      } else if (draw) {
        state.gameActive = false;
        io.to(roomId).emit('gameOver', { winner: 'draw', board: state.board });
      } else {
        state.currentPlayer = state.currentPlayer === 'X' ? 'O' : 'X';
        io.to(roomId).emit('gameUpdate', {
          board: state.board,
          turn: state.currentPlayer,
          message: `Player ${state.currentPlayer}'s turn`
        });
      }
    }
  });

  socket.on('restartRequest', () => {
    const roomId = Array.from(socket.rooms)[1];
    if (roomId && gameRooms[roomId]) {
      gameRooms[roomId].gameState = createNewGameState();
      
      io.to(roomId).emit('gameUpdate', {
        board: gameRooms[roomId].gameState.board,
        turn: gameRooms[roomId].gameState.currentPlayer,
        message: "Game restarted! Player X's turn."
      });
    }
  });
  socket.on('disconnect', () => {
    console.log('A user disconnected:', socket.id);
    const roomId = Array.from(socket.rooms)[1];
    if (roomId && gameRooms[roomId]) {
      io.to(roomId).emit('statusMessage', 'Opponent disconnected. Game over.');
      delete gameRooms[roomId];
    }
  });
});

function checkGameResult(board) {
  const winConditions = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  let won = false;
  for (let i = 0; i < winConditions.length; i++) {
    const [a, b, c] = winConditions[i];
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      won = true;
      break;
    }
  }

  let draw = !won && !board.includes("");
  return { won, draw };
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});