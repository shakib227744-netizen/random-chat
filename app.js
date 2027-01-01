import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase, ref, set, push, get, remove, onValue, onChildAdded, onDisconnect, update
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyA9dLARxdZRv4A7ikc5F1vrwQ0JbLNfJqY",
  authDomain: "random-chat-a25fa.firebaseapp.com",
  databaseURL: "https://random-chat-a25fa-default-rtdb.firebaseio.com",
  projectId: "random-chat-a25fa",
  storageBucket: "random-chat-a25fa.firebasestorage.app",
  messagingSenderId: "824157426897",
  appId: "1:824157426897:web:832be7b90f8b9f1d10a1f0",
  measurementId: "G-6X7CYDHS4C"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

const myId = "u_" + crypto.randomUUID().slice(0, 8);
let currentRoomId = null;
let unsubRoom = null;
let unsubMsgs = null;

const startBtn = document.getElementById("startBtn");
const nextBtn = document.getElementById("nextBtn");
const statusEl = document.getElementById("status");
const messagesEl = document.getElementById("messages");
const msgInput = document.getElementById("msgInput");
const chatForm = document.getElementById("chatForm");

function addLog(text) {
  const p = document.createElement("div");
  p.textContent = text;
  p.style.marginBottom = "6px";
  messagesEl.appendChild(p);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function setConnectedUI(connected) {
  msgInput.disabled = !connected;
  nextBtn.disabled = !currentRoomId;
  startBtn.disabled = Boolean(currentRoomId);
}

async function cleanupCurrentRoom(deleteRoom = true) {
  if (unsubRoom) { unsubRoom(); unsubRoom = null; }
  if (unsubMsgs) { unsubMsgs(); unsubMsgs = null; }

  const waitingRef = ref(db, `waiting/${myId}`);
  await remove(waitingRef).catch(() => {});

  if (currentRoomId) {
    const roomId = currentRoomId;
    currentRoomId = null;
    if (deleteRoom) {
      await remove(ref(db, `rooms/${roomId}`)).catch(() => {});
    }
  }
  setConnectedUI(false);
}

async function findOrCreateMatch() {
  messagesEl.innerHTML = "";
  statusEl.textContent = "কাউকে খোঁজা হচ্ছে...";
  await cleanupCurrentRoom(false);

  const waitingSnap = await get(ref(db, "waiting"));
  let peerId = null;

  if (waitingSnap.exists()) {
    const entries = Object.entries(waitingSnap.val());
    const found = entries.find(([id]) => id !== myId);
    if (found) peerId = found[0];
  }

  if (peerId) {
    const roomId = `room_${[myId, peerId].sort().join("_")}`;
    await remove(ref(db, `waiting/${peerId}`));
    await set(ref(db, `rooms/${roomId}`), {
      users: { [myId]: true, [peerId]: true },
      createdAt: Date.now()
    });
    attachRoom(roomId);
  } else {
    const myWaitRef = ref(db, `waiting/${myId}`);
    await set(myWaitRef, { joinedAt: Date.now() });
    onDisconnect(myWaitRef).remove();

    const roomsRef = ref(db, "rooms");
    unsubRoom = onValue(roomsRef, (snap) => {
      if (!snap.exists() || currentRoomId) return;
      const rooms = snap.val();
      for (const [roomId, roomData] of Object.entries(rooms)) {
        if (roomData.users && roomData.users[myId]) {
          attachRoom(roomId);
          break;
        }
      }
    });
  }
}

function attachRoom(roomId) {
  if (unsubRoom) { unsubRoom(); unsubRoom = null; }
  currentRoomId = roomId;
  statusEl.textContent = "কানেক্টেড!";
  setConnectedUI(true);
  addLog("--- নতুন চ্যাট শুরু হয়েছে ---");

  const roomRef = ref(db, `rooms/${roomId}`);
  onDisconnect(roomRef).remove();

  unsubRoom = onValue(roomRef, async (snap) => {
    if (!snap.exists() && currentRoomId === roomId) {
      statusEl.textContent = "অপরজন চ্যাট শেষ করেছে।";
      addLog("--- চ্যাট শেষ হয়ে গেছে ---");
      await cleanupCurrentRoom(false);
    }
  });

  const msgsRef = ref(db, `rooms/${roomId}/messages`);
  unsubMsgs = onChildAdded(msgsRef, (snap) => {
    const m = snap.val();
    if (!m) return;
    const senderLabel = m.sender === myId ? "আপনি" : "অচেনা";
    addLog(`${senderLabel}: ${m.text}`);
  });
}

startBtn.addEventListener("click", findOrCreateMatch);

nextBtn.addEventListener("click", async () => {
  statusEl.textContent = "ডিসকানেক্ট হচ্ছে...";
  await cleanupCurrentRoom(true);
  statusEl.textContent = "আলাদা হয়ে গেছেন।";
});

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = msgInput.value.trim();
  if (!text || !currentRoomId) return;
  msgInput.value = "";
  await push(ref(db, `rooms/${currentRoomId}/messages`), {
    sender: myId,
    text,
    at: Date.now()
  });
});

void update;
