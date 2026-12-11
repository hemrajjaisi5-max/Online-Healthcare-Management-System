(() => {
  "use strict";

  const enableButton = document.getElementById("enableAlerts");
  const help = document.getElementById("alertHelp");
  const bar = document.getElementById("reminderAlertBar");
  if (!enableButton || !bar) return;

  const status = document.getElementById("alarmStatus");
  let stopButton = document.getElementById("stopAlarm");
  if (!stopButton) {
    stopButton = document.createElement("button");
    stopButton.type = "button";
    stopButton.id = "stopAlarm";
    stopButton.className = "button tiny alarm-stop";
    stopButton.textContent = "Stop alarm";
    stopButton.hidden = true;
    bar.appendChild(stopButton);
  }

  let audioContext = null;
  let soundEnabled = false;
  let ringingTimer = null;
  let alarmSequence = 0;
  let activeDue = [];
  const notified = new Set();
  const dismissed = new Set(readSessionList("medicare-dismissed-reminders"));

  function readSessionList(key) {
    try {
      const value = JSON.parse(sessionStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value.map(String) : [];
    } catch (_) {
      return [];
    }
  }

  function saveDismissed() {
    try {
      sessionStorage.setItem("medicare-dismissed-reminders", JSON.stringify([...dismissed]));
    } catch (_) {}
  }

  function setStatus(message, kind = "info") {
    if (!status) return;
    status.hidden = !message;
    status.textContent = message || "";
    status.dataset.kind = kind;
  }

  function playTone() {
    if (!soundEnabled || !audioContext || audioContext.state !== "running") return;
    const notes = alarmSequence++ % 2 === 0 ? [880, 1174, 880] : [988, 1318, 988];
    notes.forEach((frequency, index) => {
      const start = audioContext.currentTime + index * 0.19;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.32, start + 0.025);
      gain.gain.setValueAtTime(0.32, start + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.17);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.18);
    });
  }

  function startAlarm(reminders) {
    if (!soundEnabled || !reminders.length || ringingTimer) return;
    activeDue = reminders;
    const names = [...new Set(reminders.map(item => item.medicine_name))].join(", ");
    setStatus("Medicine reminder due: " + names + ". The alarm will continue until you stop it.", "alert");
    stopButton.hidden = false;
    bar.classList.add("is-ringing");
    playTone();
    ringingTimer = window.setInterval(playTone, 1100);
  }

  function stopAlarm() {
    if (ringingTimer) window.clearInterval(ringingTimer);
    ringingTimer = null;
    activeDue.forEach(item => dismissed.add(String(item.id)));
    saveDismissed();
    activeDue = [];
    stopButton.hidden = true;
    bar.classList.remove("is-ringing");
    setStatus("Alarm stopped. Your reminder is still listed in MediCare.", "success");
  }

  async function showNotification(reminder) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const key = String(reminder.id);
    if (notified.has(key)) return;
    notified.add(key);
    try {
      const notification = new Notification("MediCare reminder", {
        body: "It's time for: " + reminder.medicine_name + " (" + reminder.dosage + ")",
        tag: "medicare-reminder-" + key,
        requireInteraction: true
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    } catch (error) {
      console.warn("MediCare notification unavailable:", error);
    }
  }

  async function checkReminders() {
    try {
      const response = await fetch("/api/reminders", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (response.status === 401 || response.redirected) return;
      if (!response.ok) throw new Error("Reminder service returned " + response.status);
      const reminders = await response.json();
      const now = Date.now();
      const due = [];

      for (const reminder of reminders) {
        const key = String(reminder.id);
        const scheduled = new Date(reminder.reminder_date + "T" + reminder.reminder_time + ":00").getTime();
        if (!Number.isFinite(scheduled)) continue;

        // Alert for up to 60 minutes after the scheduled time; avoid ringing for old reminders.
        const isDue = now >= scheduled && now - scheduled <= 60 * 60 * 1000;
        if (isDue && !dismissed.has(key)) {
          due.push(reminder);
          await showNotification(reminder);
        }
      }

      if (due.length) {
        if (soundEnabled) startAlarm(due);
        else setStatus("A medicine reminder is due. Select “Enable sound & notifications” to hear the alarm.", "alert");
      } else if (!ringingTimer && status && status.dataset.kind === "alert") {
        setStatus("", "info");
        bar.classList.remove("is-ringing");
      }
    } catch (error) {
      console.warn("MediCare reminder check failed:", error);
      if (help) help.textContent = "Could not check reminders. Please refresh the page.";
    }
  }

  enableButton.addEventListener("click", async () => {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Audio is not supported by this browser.");
      audioContext = audioContext || new AudioContextClass();
      await audioContext.resume();
      if (audioContext.state !== "running") throw new Error("Browser audio is still blocked.");
      soundEnabled = true;
      enableButton.textContent = "Sound enabled";
      enableButton.disabled = true;
      setStatus("Sound is enabled on this device. Keep this page open for the ringtone.", "success");
    } catch (error) {
      if (help) help.textContent = "Could not enable sound. Check device volume and browser audio permissions.";
      return;
    }

    if ("Notification" in window && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch (_) {}
    }
    if (help) {
      help.textContent = ("Notification" in window && Notification.permission === "granted")
        ? "Desktop notifications allowed. Keep this page open for the ringtone."
        : "Sound is enabled. Allow notifications in browser site settings for desktop alerts.";
    }
    await checkReminders();
  });

  stopButton.addEventListener("click", stopAlarm);
  checkReminders();
  window.setInterval(checkReminders, 10000);
})();