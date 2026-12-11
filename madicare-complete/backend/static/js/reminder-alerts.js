(() => {
  const enableButton = document.getElementById("enableAlerts");
  const help = document.getElementById("alertHelp");
  if (!enableButton) return;

  const bar = document.getElementById("reminderAlertBar") || enableButton.parentElement;
  let stopButton = document.getElementById("stopAlarm");
  let alarmStatus = document.getElementById("alarmStatus");
  if (!stopButton && bar) {
    stopButton = document.createElement("button");
    stopButton.type = "button";
    stopButton.id = "stopAlarm";
    stopButton.className = "button tiny";
    stopButton.textContent = "Stop alarm";
    stopButton.hidden = true;
    stopButton.style.cssText = "background:#b42318;color:white;border-color:#b42318;margin-left:8px";
    bar.appendChild(stopButton);
  }
  if (!alarmStatus && bar) {
    alarmStatus = document.createElement("div");
    alarmStatus.id = "alarmStatus";
    alarmStatus.setAttribute("role", "alert");
    alarmStatus.setAttribute("aria-live", "assertive");
    alarmStatus.hidden = true;
    alarmStatus.style.cssText = "flex-basis:100%;padding:10px 12px;margin-top:8px;border-radius:8px;background:#fff0ed;color:#9d2118;font-weight:800";
    bar.appendChild(alarmStatus);
  }

  let audioContext = null;
  let soundEnabled = false;
  let ringingTimer = null;
  let alarmStep = 0;
  const notified = new Set();

  function playAlarmBurst() {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Web Audio is not supported");
      audioContext = audioContext || new AudioContextClass();
      if (audioContext.state === "suspended") audioContext.resume();

      const frequencies = alarmStep++ % 2 === 0 ? [880, 1174] : [988, 1318];
      frequencies.forEach((frequency, index) => {
        const start = audioContext.currentTime + index * 0.22;
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = "square";
        oscillator.frequency.setValueAtTime(frequency, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.65, start + 0.025);
        gain.gain.setValueAtTime(0.65, start + 0.15);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.21);
      });
    } catch (error) {
      console.warn("MediCare alarm sound could not play:", error);
      if (help) help.textContent = "Sound is unavailable. Check device volume and browser audio settings.";
    }
  }

  function startAlarm(names) {
    if (ringingTimer || !soundEnabled) return;
    if (alarmStatus) {
      alarmStatus.hidden = false;
      alarmStatus.textContent = "Medicine due: " + names + ". Alarm keeps ringing until you press Stop alarm.";
    }
    if (stopButton) stopButton.hidden = false;
    playAlarmBurst();
    ringingTimer = window.setInterval(playAlarmBurst, 900);
  }

  function stopAlarm() {
    if (ringingTimer) window.clearInterval(ringingTimer);
    ringingTimer = null;
    if (stopButton) stopButton.hidden = true;
    if (alarmStatus) {
      alarmStatus.hidden = true;
      alarmStatus.textContent = "";
    }
  }

  async function checkReminders() {
    try {
      const response = await fetch("/api/reminders", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (!response.ok) return;
      const reminders = await response.json();
      const now = new Date();
      const dueNames = [];

      for (const reminder of reminders) {
        const due = new Date(reminder.reminder_date + "T" + reminder.reminder_time + ":00");
        if (!Number.isNaN(due.getTime()) && now >= due &&
            now - due < 24 * 60 * 60 * 1000) {
          dueNames.push(reminder.medicine_name);
          const key = String(reminder.id);
          if (!notified.has(key)) {
            notified.add(key);
            if ("Notification" in window && Notification.permission === "granted") {
              try {
                const notification = new Notification("MediCare: medicine reminder", {
                  body: "It's time for your scheduled medicine: " + reminder.medicine_name + " · " + reminder.dosage,
                  icon: "/static/images/medicare-icon.svg",
                  tag: "medicare-reminder-" + key,
                  requireInteraction: true
                });
                notification.onclick = () => {
                  window.focus();
                  notification.close();
                };
              } catch (error) {
                console.warn("MediCare notification could not be shown:", error);
              }
            }
          }
        }
      }
      if (dueNames.length) startAlarm(Array.from(new Set(dueNames)).join(", "));
    } catch (error) {
      console.warn("MediCare reminder check failed:", error);
    }
  }

  enableButton.addEventListener("click", async () => {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Audio unsupported");
      audioContext = audioContext || new AudioContextClass();
      await audioContext.resume();
      soundEnabled = true;
      playAlarmBurst();
      enableButton.textContent = "Sound enabled";
      enableButton.disabled = true;
    } catch (error) {
      if (help) help.textContent = "Could not enable sound. Check your browser audio settings.";
    }

    if ("Notification" in window) {
      try {
        if (Notification.permission === "default") await Notification.requestPermission();
        if (help) {
          help.textContent = Notification.permission === "granted"
            ? "Notifications allowed. Keep this MediCare page open for the loud ringtone."
            : "Notifications are blocked. Allow them in your browser site settings.";
        }
      } catch (error) {
        if (help) help.textContent = "Use browser site settings to allow notifications.";
      }
    } else if (help) {
      help.textContent = "Sound enabled for this open page. This browser has no desktop notification support.";
    }
    checkReminders();
  });

  if (stopButton) stopButton.addEventListener("click", stopAlarm);
  checkReminders();
  window.setInterval(checkReminders, 10000);
})();