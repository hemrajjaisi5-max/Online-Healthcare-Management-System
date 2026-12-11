const toggle=document.getElementById("menuToggle"),nav=document.getElementById("mainNav");if(toggle&&nav)toggle.addEventListener("click",()=>nav.classList.toggle("open"));document.querySelectorAll(".flash").forEach(el=>setTimeout(()=>el.classList.add("fade"),4500));
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/static/service-worker.js").catch(err => console.warn("MediCare service worker registration failed:", err)));
}
