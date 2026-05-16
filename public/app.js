const socket = io(); 

let currentUser = "";
let localStream;
let remoteStream;
let peerConnection;

const rtcConfig = {
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

// 1. CHỨC NĂNG ĐĂNG NHẬP (Tối ưu cho giao diện Fullscreen PC)
function login() {
    const username = document.getElementById("username").value;
    const password = document.getElementById("password").value;

    if ((username === "admin" || username === "user2") && password === "123") {
        currentUser = username;

        // Ẩn hộp đăng nhập đi
        document.getElementById("loginBox").style.display = "none";
        
        // Hiện khung ứng dụng tổng (Sử dụng flex để ăn khớp giao diện 2 cột)
        document.getElementById("mainApp").style.display = "flex";
        document.getElementById("chatBox").style.display = "flex";
        
        // Đảm bảo hiển thị trạng thái nút bấm ban đầu chuẩn xác
        document.getElementById("callBtn").style.display = "inline-block";
        document.getElementById("muteMicBtn").style.display = "none";
        document.getElementById("muteCamBtn").style.display = "none";
        document.getElementById("hangupBtn").style.display = "none";

        socket.emit("register", username);
    } else {
        alert("Sai tài khoản (demo: admin hoặc user2 / mật khẩu: 123)");
    }
}

// 2. MỞ WEBCAM
async function setupWebcam() {
    try {
        localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        document.getElementById("localVideo").srcObject = localStream;
    } catch (error) {
        console.error("Không truy cập được webcam:", error);
        alert("Vui lòng cấp quyền truy cập Camera và Micro để sử dụng tính năng gọi Video!");
    }
}

// 3. KHỞI TẠO WEBRTC KẾT NỐI
function createPeerConnection() {
    peerConnection = new RTCPeerConnection(rtcConfig);
    
    // Đảm bảo localStream đã sẵn sàng trước khi add track
    if (localStream) {
        localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));
    }

    peerConnection.ontrack = (event) => {
        if (!remoteStream) {
            remoteStream = new MediaStream();
            document.getElementById("remoteVideo").srcObject = remoteStream;
        }
        remoteStream.addTrack(event.track);
    };

    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit("ice-candidate", event.candidate);
        }
    };
}

// 4. GỌI VIDEO (Bật cam xong mới phát tín hiệu gọi)
async function startCall() {
    // Thay đổi trạng thái hiển thị của các nút bấm điều khiển
    document.getElementById("callBtn").style.display = "none";
    document.getElementById("hangupBtn").style.display = "inline-block";
    document.getElementById("muteMicBtn").style.display = "inline-block";
    document.getElementById("muteCamBtn").style.display = "inline-block";
    
    // 1. Kích hoạt thiết bị phần cứng (Cam/Mic) trước
    await setupWebcam();
    
    // 2. Sau khi cam đã lên hình, mới tạo kết nối Peer và phát Offer đi
    if (localStream) {
        createPeerConnection();
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);
        socket.emit("video-offer", offer);
    } else {
        alert("Không thể thực hiện cuộc gọi vì không mở được Camera/Micro.");
        hangUp();
    }
}

// 5. NHẬN TÍN HIỆU VIDEO TỪ SERVER
socket.on("video-offer", async (offer) => {
    // Máy nhận cuộc gọi tự động cấu hình lại trạng thái các nút chức năng
    document.getElementById("callBtn").style.display = "none";
    document.getElementById("hangupBtn").style.display = "inline-block";
    document.getElementById("muteMicBtn").style.display = "inline-block";
    document.getElementById("muteCamBtn").style.display = "inline-block";

    // 1. Máy nhận cuộc gọi cũng phải tự động kích hoạt Cam/Mic của họ lên trước
    await setupWebcam();

    // 2. Tạo kết nối và phản hồi lại đầu dây bên kia
    createPeerConnection();
    await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);
    socket.emit("video-answer", answer);
});

// 6. TẮT CUỘC GỌI
function hangUp() {
    // Ngắt kết nối giữa 2 máy
    if (peerConnection) { 
        peerConnection.close(); 
        peerConnection = null; 
    }
    
    // 🔴 DỪNG HOÀN TOÀN CAMERA VÀ MICRO (Tắt đèn phần cứng)
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    
    // Xóa hình hiển thị trên giao diện
    document.getElementById("localVideo").srcObject = null;
    document.getElementById("remoteVideo").srcObject = null;
    
    // Reset lại trạng thái ẩn hiện của các nút bấm về ban đầu
    document.getElementById("callBtn").style.display = "inline-block";
    document.getElementById("hangupBtn").style.display = "none";
    document.getElementById("muteMicBtn").style.display = "none";
    document.getElementById("muteCamBtn").style.display = "none";
    
    // Phục hồi lại giao diện văn bản gốc của các nút điều hướng
    document.getElementById("muteMicBtn").innerText = "🎙️ Tắt Mic";
    document.getElementById("muteMicBtn").style.backgroundColor = "#f1f2f6";
    document.getElementById("muteMicBtn").style.color = "#333";
    
    document.getElementById("muteCamBtn").innerText = "📷 Tắt Cam";
    document.getElementById("muteCamBtn").style.backgroundColor = "#f1f2f6";
    document.getElementById("muteCamBtn").style.color = "#333";
}

// 7. CHỨC NĂNG CHAT (Cập nhật nhận diện Link Video)
function sendMessage() {
    const msg = document.getElementById("message").value;
    if (msg.trim() === "") return;
    socket.emit("chat_message", { user: currentUser, message: msg });
    document.getElementById("message").value = "";
}

socket.on("chat_message", (data) => {
    const div = document.getElementById("messages");
    
    // Mặc định nội dung tin nhắn là chữ
    let messageContent = `<b>${data.user}:</b> ${data.message}`;
    
    // Bắt đầu kiểm tra xem tin nhắn có chứa link video không
    if (data.message.includes("http://") || data.message.includes("https://")) {
        // Kiểm tra xem có phải link trực tiếp (đuôi .mp4, .webm, .ogg) không
        if (data.message.match(/\.(mp4|webm|ogg)$/i)) {
            messageContent = `
                <b>${data.user}:</b><br>
                <video src="${data.message}" controls class="chat-shared-video"></video>
            `;
        } 
        // Kiểm tra nếu người dùng dán link Youtube thông thường hoặc Youtube Short
        else if (data.message.includes("youtube.com") || data.message.includes("youtu.be")) {
            let videoId = "";
            if (data.message.includes("youtu.be/")) {
                videoId = data.message.split("youtu.be/")[1].split(/[?#]/)[0];
            } else if (data.message.includes("embed/")) {
                videoId = data.message.split("embed/")[1].split(/[?#]/)[0];
            } else if (data.message.includes("shorts/")) {
                videoId = data.message.split("shorts/")[1].split(/[?#]/)[0];
            } else {
                videoId = data.message.split("v=")[1].split("&")[0];
            }
            
            if (videoId) {
                messageContent = `
                    <b>${data.user}:</b><br>
                    <iframe src="https://www.youtube.com/embed/${videoId}" frameborder="0" allowfullscreen class="chat-shared-iframe"></iframe>
                `;
            }
        }
    }

    // Đưa vào khối container chuẩn để không bị vỡ giao diện
    div.innerHTML += `<div class="msg-container"><div class="msg-item">${messageContent}</div></div>`;
    div.scrollTop = div.scrollHeight; // Tự cuộn xuống dưới
});

socket.on("system", (msg) => {
    const div = document.getElementById("messages");
    div.innerHTML += `<div class="msg-container"><div class="msg-system">${msg}</div></div>`;
    div.scrollTop = div.scrollHeight;
});

// 8. TÍNH NĂNG BẬT / TẮT MICRO
function toggleMic() {
    if (!localStream) return;
    
    const audioTrack = localStream.getAudioTracks()[0];
    if (audioTrack) {
        if (audioTrack.enabled) {
            audioTrack.enabled = false; // Tắt mic
            document.getElementById("muteMicBtn").innerText = "🔇 Bật Mic";
            document.getElementById("muteMicBtn").style.backgroundColor = "#ff4757";
            document.getElementById("muteMicBtn").style.color = "white";
        } else {
            audioTrack.enabled = true; // Bật lại mic
            document.getElementById("muteMicBtn").innerText = "🎙️ Tắt Mic";
            document.getElementById("muteMicBtn").style.backgroundColor = "#f1f2f6";
            document.getElementById("muteMicBtn").style.color = "#333";
        }
    }
}

// 9. TÍNH NĂNG BẬT / TẮT CAMERA
function toggleCam() {
    if (!localStream) return;
    
    const videoTrack = localStream.getVideoTracks()[0];
    if (videoTrack) {
        if (videoTrack.enabled) {
            videoTrack.enabled = false; // Tắt camera
            document.getElementById("muteCamBtn").innerText = "📷 Bật Cam";
            document.getElementById("muteCamBtn").style.backgroundColor = "#ff4757";
            document.getElementById("muteCamBtn").style.color = "white";
        } else {
            videoTrack.enabled = true; // Bật lại camera
            document.getElementById("muteCamBtn").innerText = "📷 Tắt Cam";
            document.getElementById("muteCamBtn").style.backgroundColor = "#f1f2f6";
            document.getElementById("muteCamBtn").style.color = "#333";
        }
    }
}