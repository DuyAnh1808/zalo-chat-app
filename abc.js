const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Dòng này bắt buộc phải có để server hiểu và chạy được file app.js ở client
app.use(express.static("public"));

let users = {};

io.on("connection", (socket) => {
    socket.on("register", (username) => {
        users[socket.id] = username;
        io.emit("system", `${username} đã tham gia chat`);
    });

    socket.on("chat_message", (data) => {
        io.emit("chat_message", {
            user: users[socket.id] || "Ẩn danh",
            message: data.message
        });
    });

    // Các cổng kết nối xử lý tín hiệu Video Call
    socket.on("video-offer", (offer) => {
        socket.broadcast.emit("video-offer", offer);
    });

    socket.on("video-answer", (answer) => {
        socket.broadcast.emit("video-answer", answer);
    });

    socket.on("ice-candidate", (candidate) => {
        socket.broadcast.emit("ice-candidate", candidate);
    });

    socket.on("disconnect", () => {
        if (users[socket.id]) {
            io.emit("system", `${users[socket.id]} đã rời phòng chat`);
            delete users[socket.id];
        }
    });
});

server.listen(3000, () => {
    console.log("Server running at http://localhost:3000");
});