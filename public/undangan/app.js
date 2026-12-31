"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const preloader = document.getElementById("preloader");
  const openingCover = document.getElementById("openingCover");
  const openBtn = document.getElementById("openInvitationBtn");
  const musicToggleBtn = document.getElementById("musicToggleBtn");
  const musicStatusLabel = document.getElementById("musicStatusLabel");
  const bottomNav = document.getElementById("bottomNav");
  const toastEl = document.getElementById("toast");

  // 1. Personalize guest name from URL ?to=Nama+Tamu
  const urlParams = new URLSearchParams(window.location.search);
  const guestParam = urlParams.get("to");
  if (guestParam && guestParam.trim()) {
    const guestDisplay = document.getElementById("guestNameDisplay");
    if (guestDisplay) guestDisplay.textContent = guestParam.trim();
  }

  // 2. Preloader hide
  window.addEventListener("load", () => {
    setTimeout(() => {
      preloader?.classList.add("fade-out");
    }, 650);
  });
  setTimeout(() => preloader?.classList.add("fade-out"), 1800);

  // 3. Toast helper
  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  // 4. Romantic Wedding Song Player (Most Romantic Section: 03:07 - 04:14)
  // "Demi Tuhan aku berjanji padamu... aku kan menjadi pasangan hidupmu satu dan selamanya
  //  Demi cinta ini aku akan bersumpah... Engkau satunya cintaku"
  class WeddingSongPlayer {
    constructor() {
      this.audio = document.getElementById("bgMusic");
      this.isPlaying = false;
      this.segmentStart = 187; // 03:07
      this.segmentEnd = 254;   // 04:14
      this.targetVolume = 0.85;
      this.fadeTimer = null;

      if (this.audio) {
        this.audio.addEventListener("loadedmetadata", () => {
          if (this.audio.currentTime < this.segmentStart) {
            this.audio.currentTime = this.segmentStart;
          }
        });

        this.audio.addEventListener("timeupdate", () => {
          if (!this.isPlaying || !this.audio) return;
          if (this.audio.currentTime >= this.segmentEnd) {
            this.audio.currentTime = this.segmentStart;
            this.fadeIn();
          }
        });
      }
    }

    fadeIn() {
      if (!this.audio) return;
      clearInterval(this.fadeTimer);
      this.audio.volume = 0.1;
      this.fadeTimer = setInterval(() => {
        if (!this.audio || !this.isPlaying) {
          clearInterval(this.fadeTimer);
          return;
        }
        if (this.audio.volume < this.targetVolume - 0.05) {
          this.audio.volume = Math.min(this.targetVolume, this.audio.volume + 0.08);
        } else {
          this.audio.volume = this.targetVolume;
          clearInterval(this.fadeTimer);
        }
      }, 120);
    }

    start() {
      if (!this.audio || this.isPlaying) return;
      if (this.audio.currentTime < this.segmentStart || this.audio.currentTime >= this.segmentEnd) {
        this.audio.currentTime = this.segmentStart;
      }
      this.isPlaying = true;
      this.fadeIn();
      this.audio.play().catch(() => {
        this.isPlaying = false;
        this.updateUI();
      });
      this.updateUI();
    }

    stop() {
      if (!this.audio) return;
      this.isPlaying = false;
      clearInterval(this.fadeTimer);
      this.audio.pause();
      this.updateUI();
    }

    toggle() {
      if (this.isPlaying) this.stop();
      else this.start();
    }

    updateUI() {
      if (!musicToggleBtn || !musicStatusLabel) return;
      if (this.isPlaying) {
        musicToggleBtn.classList.add("is-playing");
        musicStatusLabel.textContent = "Musik ON";
      } else {
        musicToggleBtn.classList.remove("is-playing");
        musicStatusLabel.textContent = "Musik OFF";
      }
    }
  }

  const player = new WeddingSongPlayer();

  // 5. Open Invitation Transition
  openBtn?.addEventListener("click", () => {
    openingCover?.classList.add("is-opened");
    document.body.classList.remove("is-locked");
    musicToggleBtn?.classList.remove("hidden");
    bottomNav?.classList.remove("hidden");
    player.start();
  });

  musicToggleBtn?.addEventListener("click", () => {
    player.toggle();
  });

  // 6. Countdown Timer (20 Februari 2027 08:00 WIB)
  const targetDate = new Date("2027-02-20T08:00:00+07:00").getTime();
  const cdDays = document.getElementById("cdDays");
  const cdHours = document.getElementById("cdHours");
  const cdMinutes = document.getElementById("cdMinutes");
  const cdSeconds = document.getElementById("cdSeconds");

  function setCdValue(el, val) {
    if (!el) return;
    const str = String(val).padStart(2, "0");
    if (el.textContent !== str) {
      el.textContent = str;
      el.classList.add("tick");
      setTimeout(() => el.classList.remove("tick"), 220);
    }
  }

  function updateCountdown() {
    const diff = Math.max(0, targetDate - Date.now());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const seconds = Math.floor((diff / 1000) % 60);

    setCdValue(cdDays, days);
    setCdValue(cdHours, hours);
    setCdValue(cdMinutes, minutes);
    setCdValue(cdSeconds, seconds);
  }

  updateCountdown();
  setInterval(updateCountdown, 1000);

  // 7. Scroll Reveal & Active Bottom Nav Highlight
  const revealEls = document.querySelectorAll(".reveal-up, .reveal-left, .reveal-right");
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.14 }
  );
  revealEls.forEach((el) => revealObserver.observe(el));

  const navSections = ["home", "mempelai", "acara", "galeri", "rsvp"];
  const navLinks = document.querySelectorAll(".bottom-nav .nav-link");
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const id = entry.target.getAttribute("id");
          navLinks.forEach((link) => {
            link.classList.toggle("active", link.dataset.section === id);
          });
        }
      });
    },
    { threshold: 0.35 }
  );
  navSections.forEach((id) => {
    const el = document.getElementById(id);
    if (el) sectionObserver.observe(el);
  });

  // 8. Subtle Parallax on Scroll
  const parallaxLayers = document.querySelectorAll(".parallax-layer");
  window.addEventListener(
    "scroll",
    () => {
      const y = window.scrollY;
      parallaxLayers.forEach((layer) => {
        const speed = Number.parseFloat(layer.dataset.speed || "0.2");
        const rect = layer.parentElement?.getBoundingClientRect();
        if (!rect) return;
        const offset = (rect.top + y - y) * -speed * 0.25;
        layer.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      });
    },
    { passive: true }
  );

  // 9. Ambient Sparkle Particles & Floating White/Gold Petals
  const canvas = document.getElementById("ambientCanvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    window.addEventListener("resize", () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    const particles = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: i % 3 === 0 ? 4.5 + Math.random() * 4 : 1.5 + Math.random() * 2,
      isPetal: i % 3 === 0,
      vx: (Math.random() - 0.5) * 0.45,
      vy: 0.35 + Math.random() * 0.55,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.02,
      alpha: 0.25 + Math.random() * 0.45,
    }));

    function drawAmbient() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx + Math.sin(p.angle) * 0.22;
        p.y += p.vy;
        p.angle += p.spin;
        if (p.y > height + 15) {
          p.y = -15;
          p.x = Math.random() * width;
        }
        if (p.x > width + 15) p.x = -15;
        if (p.x < -15) p.x = width + 15;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        if (p.isPetal) {
          ctx.fillStyle = `rgba(251, 249, 243, ${p.alpha})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(237, 211, 130, ${p.alpha})`;
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      requestAnimationFrame(drawAmbient);
    }
    drawAmbient();
  }

  // 10. Gallery Lightbox
  const galleryItems = Array.from(document.querySelectorAll(".gallery-item"));
  const lightboxModal = document.getElementById("lightboxModal");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  let currentImgIdx = 0;

  function openLightbox(idx) {
    currentImgIdx = (idx + galleryItems.length) % galleryItems.length;
    const item = galleryItems[currentImgIdx];
    const img = item.querySelector("img");
    const cap = item.querySelector(".gallery-caption");
    if (lightboxImg && img) {
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt;
    }
    if (lightboxCaption) {
      lightboxCaption.textContent = cap?.textContent || "";
    }
    lightboxModal?.classList.add("open");
    lightboxModal?.setAttribute("aria-hidden", "false");
  }

  function closeLightbox() {
    lightboxModal?.classList.remove("open");
    lightboxModal?.setAttribute("aria-hidden", "true");
  }

  galleryItems.forEach((item, idx) => {
    item.addEventListener("click", () => openLightbox(idx));
  });
  document.getElementById("lightboxClose")?.addEventListener("click", closeLightbox);
  document.getElementById("lightboxPrev")?.addEventListener("click", () => openLightbox(currentImgIdx - 1));
  document.getElementById("lightboxNext")?.addEventListener("click", () => openLightbox(currentImgIdx + 1));
  lightboxModal?.addEventListener("click", (e) => {
    if (e.target === lightboxModal) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (!lightboxModal?.classList.contains("open")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") openLightbox(currentImgIdx - 1);
    if (e.key === "ArrowRight") openLightbox(currentImgIdx + 1);
  });

  // 11. Wedding Gift Copy to Clipboard
  document.querySelectorAll(".btn-copy-rek").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = btn.dataset.copy || "";
      const label = btn.dataset.label || "Nomor";
      try {
        await navigator.clipboard.writeText(text);
        showToast(`${label} (${text}) berhasil disalin!`);
      } catch {
        const tmp = document.createElement("textarea");
        tmp.value = text;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand("copy");
        tmp.remove();
        showToast(`${label} (${text}) berhasil disalin!`);
      }
    });
  });

  // 12. RSVP & Dynamic Guest Wishes (with localStorage)
  const STORAGE_KEY = "undangan_islami_wishes_v1";
  const defaultWishes = [
    {
      name: "Ustadz H. Rahmat Hidayat",
      attendance: "Hadir",
      message: "Barakallahu lakuma wa baraka 'alaikuma wa jama'a bainakuma fi khair. Semoga menjadi keluarga sakinah, mawaddah, warahmah.",
      time: "Baru saja",
    },
    {
      name: "dr. Nadia Azzahra",
      attendance: "Hadir",
      message: "Selamat menempuh hidup baru Fauzan & Aisyah! Semoga Allah senantiasa melimpahkan keberkahan dalam rumah tangga kalian.",
      time: "1 jam lalu",
    },
    {
      name: "Muhammad Rizky Pratama",
      attendance: "Tidak Hadir",
      message: "Mohon maaf belum bisa hadir langsung karena tugas luar kota, namun doa terbaik selalu menyertai pernikahan kalian berdua.",
      time: "3 jam lalu",
    },
  ];

  function loadWishes() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return defaultWishes;
  }

  let wishes = loadWishes();
  const wishesListEl = document.getElementById("wishesList");
  const wishesCountEl = document.getElementById("wishesCountBadge");

  function renderWishes() {
    if (!wishesListEl) return;
    wishesListEl.innerHTML = "";
    if (wishesCountEl) wishesCountEl.textContent = `${wishes.length} Ucapan`;

    wishes.forEach((w) => {
      const card = document.createElement("div");
      card.className = "wish-item";

      const top = document.createElement("div");
      top.className = "wish-top";

      const author = document.createElement("span");
      author.className = "wish-author";
      author.textContent = w.name;

      const badge = document.createElement("span");
      badge.className = `wish-badge ${w.attendance === "Hadir" ? "hadir" : "tidak"}`;
      badge.textContent = w.attendance;

      top.append(author, badge);

      const msg = document.createElement("p");
      msg.className = "wish-text";
      msg.textContent = w.message;

      const time = document.createElement("span");
      time.className = "wish-time";
      time.textContent = w.time;

      card.append(top, msg, time);
      wishesListEl.appendChild(card);
    });
  }

  renderWishes();

  const rsvpForm = document.getElementById("rsvpForm");
  rsvpForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const nameInput = document.getElementById("rsvpName");
    const msgInput = document.getElementById("rsvpMessage");
    const attendanceInput = rsvpForm.querySelector('input[name="attendance"]:checked');

    const name = nameInput?.value.trim() || "";
    const message = msgInput?.value.trim() || "";
    const attendance = attendanceInput?.value || "Hadir";

    if (!name || !message) {
      showToast("Mohon lengkapi nama dan ucapan doa Anda.");
      return;
    }

    wishes.unshift({
      name,
      attendance,
      message,
      time: "Baru saja",
    });

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(wishes));
    } catch {
      // ignore storage errors
    }

    renderWishes();
    rsvpForm.reset();
    showToast("Terima kasih! Konfirmasi & doa Anda telah tersimpan.");
  });
});
