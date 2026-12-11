(() => {
  const button = document.getElementById("enableAlerts");
  const help = document.getElementById("alertHelp");
  if (!button) return;
  let audioContext = null, soundEnabled = false, ringingTimer = null;
  const notified = new Set();
  function playTone() {
    if (!soundEnabled) return;
    try {
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === "suspended") audioContext.resume();
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = "sine"; oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, audioContext.currentTime + 0.04);
      gain.gain.setValueAtTime(0.18, audioContext.currentTime + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.48);
      oscillator.connect(gain); gain.connect(audioContext.destination);
      oscillator.start(); oscillator.stop(audioContext.currentTime + 0.5);
    } catch (error) { console.warn("Could not play reminder tone:", error); }
  }
  function ringUntilAcknowledged() {
    if (ringingTimer) return;
    playTone(); ringingTimer = window.setInterval(playTone, 1500);
    const stop = () => { if (ringingTimer) clearInterval(ringingTimer); ringingTimer = null; window.removeEventListener("pointerdown", stop); window.removeEventListener("keydown", stop); };
    window.addEventListener("pointerdown", stop, { once: true }); window.addEventListener("keydown", stop, { once: true });
  }
  async function checkReminders() {
    try {
      const response = await fetch("/api/reminders", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) return;
      const reminders = await response.json(), now = new Date();
      for (const reminder of reminders) {
        const key = String(reminder.id); if (notified.has(key)) continue;
        const due = new Date(`${reminder.reminder_date}T${reminder.reminder_time}:00`);
        if (!Number.isNaN(due.getTime()) && now >= due && now - due < 24 * 60 * 60 * 1000) {
          notified.add(key);
          const message = `${reminder.medicine_name} · ${reminder.dosage}`;
          if ("Notification" in window && Notification.permission === "granted") {
            const notification = new Notification("MediCare: medicine reminder", { body: `It's time for your scheduled medicine: ${message}`, icon: "/static/images/medicare-icon.svg", tag: `medicare-reminder-${key}`, requireInteraction: true });
            notification.onclick = () => { window.focus(); notification.close(); };
          }
          ringUntilAcknowledged();
        }
      }
    } catch (error) { console.warn("MediCare reminder check failed:", error); }
  }
  button.addEventListener("click", async () => {
    try { audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)(); await audioContext.resume(); soundEnabled = true; playTone(); }
    catch (error) { help.textContent = "Sound could not be enabled in this browser."; }
    if ("Notification" in window) {
      if (Notification.permission === "default") await Notification.requestPermission();
      help.textContent = Notification.permission === "granted" ? "Alerts enabled on this device. Keep MediCare open for ringtone checks." : "Browser notifications are blocked. Allow them in browser settings.";
    } else help.textContent = "This browser does not support desktop notifications.";
    button.textContent = "Alerts enabled"; button.disabled = true; checkReminders();
  });
  checkReminders(); window.setInterval(checkReminders, 15000);
})();
