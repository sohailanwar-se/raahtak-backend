import http from "http";
import app from "./app.js";
import { initializeSocket } from "./src/socket/socketManager.js";

const PORT = process.env.PORT || 8000;

// Create HTTP server
const server = http.createServer(app);

// Initialize socket.io
initializeSocket(server);

// Start server
server.listen(PORT, () => {
  console.log(`🚀 App is listening at PORT:[~${PORT}~]`);
});