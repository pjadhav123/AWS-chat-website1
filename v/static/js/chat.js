/* ===== NEXCHAT CLIENT ===== */
(function () {
  "use strict";

  const socket = io();
  const $messages    = document.getElementById("messages");
  const $input       = document.getElementById("message-input");
  const $sendBtn     = document.getElementById("send-btn");
  const $userList    = document.getElementById("user-list");
  const $onlineCount = document.getElementById("online-count");
  const $typing      = document.getElementById("typing-indicator");
  const $charLeft    = document.getElementById("char-left");
  const $meDot       = document.getElementById("me-dot");

  let typingTimer = null;
  let isTyping    = false;
  const typingUsers = new Set();

  // ── Helpers ──────────────────────────────────────────────

  function initials(name) {
    return name.slice(0, 2).toUpperCase();
  }

  function escHtml(s) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function scrollToBottom(smooth = true) {
    $messages.parentElement.scrollTo({
      top: $messages.parentElement.scrollHeight,
      behavior: smooth ? "smooth" : "instant",
    });
  }

  function renderAvatar(name, color, size = 34) {
    return `<div class="msg-avatar" style="background:${color};width:${size}px;height:${size}px">${initials(name)}</div>`;
  }

  // ── Render messages ──────────────────────────────────────

  function appendMessage(msg) {
    const li = document.createElement("li");
    li.className = "msg";
    li.innerHTML = `
      ${renderAvatar(msg.username, msg.color)}
      <div class="msg-body">
        <div class="msg-meta">
          <span class="msg-user" style="color:${msg.color}">${escHtml(msg.username)}</span>
          <span class="msg-time">${escHtml(msg.timestamp)}</span>
        </div>
        <p class="msg-text">${escHtml(msg.text)}</p>
      </div>`;
    $messages.appendChild(li);
    scrollToBottom();
  }

  function appendSystem(text) {
    const li = document.createElement("li");
    li.className = "msg-system";
    li.innerHTML = `<span class="sys-dot">●</span><span>${escHtml(text)}</span><span class="sys-dot">●</span>`;
    $messages.appendChild(li);
    scrollToBottom();
  }

  // ── User list ────────────────────────────────────────────

  function updateUserList(users) {
    $userList.innerHTML = "";
    users.forEach((u) => {
      const li = document.createElement("li");
      li.innerHTML = `
        <div class="user-avatar" style="background:${u.color}">${initials(u.username)}</div>
        <span>${escHtml(u.username)}</span>
        <span class="online-dot"></span>`;
      $userList.appendChild(li);
    });
    $onlineCount.textContent = `${users.length} online`;
  }

  // ── Typing indicator ─────────────────────────────────────

  function updateTypingUI() {
    if (typingUsers.size === 0) {
      $typing.classList.add("hidden");
      return;
    }
    const names = [...typingUsers].join(", ");
    const verb  = typingUsers.size === 1 ? "is" : "are";
    $typing.classList.remove("hidden");
    $typing.innerHTML = `
      <div class="typing-dots"><span></span><span></span><span></span></div>
      <span>${escHtml(names)} ${verb} typing…</span>`;
  }

  // ── Send message ─────────────────────────────────────────

  function sendMessage() {
    const text = $input.value.trim();
    if (!text) return;
    socket.emit("send_message", { text });
    $input.value = "";
    $charLeft.textContent = 500;
    autoResize();
    stopTyping();
  }

  // ── Typing events ─────────────────────────────────────────

  function startTyping() {
    if (!isTyping) {
      isTyping = true;
      socket.emit("typing", { typing: true });
    }
    clearTimeout(typingTimer);
    typingTimer = setTimeout(stopTyping, 2000);
  }

  function stopTyping() {
    if (isTyping) {
      isTyping = false;
      socket.emit("typing", { typing: false });
    }
    clearTimeout(typingTimer);
  }

  // ── Auto-resize textarea ─────────────────────────────────

  function autoResize() {
    $input.style.height = "auto";
    $input.style.height = Math.min($input.scrollHeight, 120) + "px";
  }

  // ── Event listeners ──────────────────────────────────────

  $input.addEventListener("input", () => {
    autoResize();
    const left = 500 - $input.value.length;
    $charLeft.textContent = left;
    $charLeft.style.color = left < 50 ? "var(--danger)" : "var(--muted)";
    if ($input.value.trim()) startTyping();
    else stopTyping();
  });

  $input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  $sendBtn.addEventListener("click", sendMessage);

  // ── Socket events ─────────────────────────────────────────

  socket.on("connect", () => {
    console.log("🟢 Connected:", socket.id);
  });

  socket.on("disconnect", () => {
    appendSystem("Connection lost — reconnecting…");
  });

  socket.on("message_history", (history) => {
    history.forEach(appendMessage);
    scrollToBottom(false);
  });

  socket.on("new_message", (msg) => {
    appendMessage(msg);
    // Remove from typing if they sent a message
    typingUsers.delete(msg.username);
    updateTypingUI();
  });

  socket.on("user_joined", (data) => {
    updateUserList(data.users);
    if (data.username !== CURRENT_USER) {
      appendSystem(`${data.username} joined the room`);
    }
    // Set own dot color
    const me = data.users.find((u) => u.username === CURRENT_USER);
    if (me) {
      $meDot.style.background = me.color;
      $meDot.style.color      = me.color;
    }
  });

  socket.on("user_left", (data) => {
    updateUserList(data.users);
    appendSystem(`${data.username} left the room`);
    typingUsers.delete(data.username);
    updateTypingUI();
  });

  socket.on("user_typing", (data) => {
    if (data.username === CURRENT_USER) return;
    if (data.typing) {
      typingUsers.add(data.username);
    } else {
      typingUsers.delete(data.username);
    }
    updateTypingUI();
  });

  // ── Focus input ───────────────────────────────────────────
  $input.focus();
})();
