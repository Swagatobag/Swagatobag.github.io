<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Swagato Bag | Laboratory Incharge & Medical Technologist</title>
  
  <!-- Fonts & Icons -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

  <style>
    :root {
      --bg-dark: #080d1a;
      --card-bg: rgba(16, 24, 40, 0.65);
      --card-border: rgba(255, 255, 255, 0.08);
      --accent-cyan: #00f2fe;
      --accent-emerald: #10b981;
      --accent-gradient: linear-gradient(135deg, #00f2fe 0%, #4facfe 100%);
      --text-main: #f8fafc;
      --text-muted: #94a3b8;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      scroll-behavior: smooth;
    }

    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      background-color: var(--bg-dark);
      color: var(--text-main);
      overflow-x: hidden;
      min-height: 100vh;
      position: relative;
    }

    /* Background Canvas */
    #bg-canvas {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: -1;
      pointer-events: none;
    }

    /* Custom Cursor */
    .cursor-dot, .cursor-outline {
      pointer-events: none;
      position: fixed;
      top: 50%;
      left: 50%;
      border-radius: 50%;
      opacity: 0;
      transform: translate(-50%, -50%);
      transition: opacity 0.3s ease, transform 0.15s ease-out;
      z-index: 9999;
    }
    .cursor-dot {
      width: 8px;
      height: 8px;
      background-color: var(--accent-cyan);
    }
    .cursor-outline {
      width: 40px;
      height: 40px;
      border: 1.5px solid rgba(0, 242, 254, 0.5);
      transition: all 0.08s ease-out;
    }

    /* Container */
    .container {
      max-width: 1000px;
      margin: 0 auto;
      padding: 3rem 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 3.5rem;
    }

    /* Header / Hero Section */
    .hero {
      position: relative;
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 28px;
      padding: 3rem;
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.5);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2.5rem;
      overflow: hidden;
    }
    .hero::before {
      content: '';
      position: absolute;
      top: -50%;
      left: -50%;
      width: 200%;
      height: 200%;
      background: radial-gradient(circle at 30% 30%, rgba(0, 242, 254, 0.08) 0%, transparent 60%);
      pointer-events: none;
    }
    .avatar-wrapper {
      position: relative;
      flex-shrink: 0;
    }
    .avatar-wrapper::after {
      content: '';
      position: absolute;
      inset: -6px;
      border-radius: 50%;
      background: var(--accent-gradient);
      z-index: -1;
      filter: blur(8px);
      opacity: 0.7;
      animation: pulseGlow 4s infinite alternate;
    }
    .avatar {
      width: 120px;
      height: 120px;
      border-radius: 50%;
      object-fit: cover;
      border: 3px solid rgba(255, 255, 255, 0.2);
      display: block;
    }
    .hero-info {
      flex: 1 1 300px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      background: rgba(16, 185, 129, 0.12);
      color: var(--accent-emerald);
      border: 1px solid rgba(16, 185, 129, 0.3);
      padding: 0.35rem 0.9rem;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 0.8rem;
    }
    .badge-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background-color: var(--accent-emerald);
      box-shadow: 0 0 8px var(--accent-emerald);
    }
    .hero-info h1 {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 2.8rem;
      letter-spacing: -0.03em;
      background: linear-gradient(180deg, #ffffff 0%, #cbd5e1 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 0.4rem;
    }
    .hero-info p.role {
      font-size: 1.15rem;
      color: var(--accent-cyan);
      font-weight: 500;
      margin-bottom: 1.2rem;
    }
    .contact-links {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .contact-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--card-border);
      color: var(--text-main);
      padding: 0.6rem 1.2rem;
      border-radius: 12px;
      font-size: 0.9rem;
      text-decoration: none;
      font-weight: 500;
      transition: all 0.3s ease;
    }
    .contact-btn:hover {
      background: rgba(0, 242, 254, 0.1);
      border-color: rgba(0, 242, 254, 0.4);
      color: var(--accent-cyan);
      transform: translateY(-2px);
    }

    /* Stats Grid */
    .stats-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 1.2rem;
    }
    .stat-card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 18px;
      padding: 1.5rem;
      text-align: center;
      backdrop-filter: blur(12px);
    }
    .stat-number {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 2.2rem;
      font-weight: 700;
      color: var(--accent-cyan);
      margin-bottom: 0.2rem;
    }
    .stat-label {
      color: var(--text-muted);
      font-size: 0.85rem;
      font-weight: 500;
    }

    /* Section Styling */
    section {
      opacity: 0;
      transform: translateY(30px);
      transition: all 0.8s cubic-bezier(0.16, 1, 0.3, 1);
    }
    section.visible {
      opacity: 1;
      transform: translateY(0);
    }
    .section-title {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1.6rem;
      margin-bottom: 1.5rem;
      display: flex;
      align-items: center;
      gap: 0.8rem;
    }
    .section-title i {
      color: var(--accent-cyan);
      font-size: 1.3rem;
    }

    /* Cards */
    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 20px;
      padding: 1.8rem;
      backdrop-filter: blur(12px);
      position: relative;
      overflow: hidden;
      transition: transform 0.2s ease, border-color 0.3s ease, box-shadow 0.3s ease;
      cursor: default;
    }
    .card:hover {
      border-color: rgba(0, 242, 254, 0.3);
      box-shadow: 0 10px 30px -10px rgba(0, 242, 254, 0.15);
    }
    .card p {
      color: var(--text-muted);
      line-height: 1.7;
      font-size: 1rem;
    }

    /* Timeline / Experience Elements */
    .timeline {
      display: flex;
      flex-direction: column;
      gap: 1.4rem;
    }
    .timeline-card {
      position: relative;
      padding-left: 2rem;
    }
    .timeline-card::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 3px;
      background: linear-gradient(180deg, var(--accent-cyan) 0%, transparent 100%);
      border-radius: 2px;
    }
    .card-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 0.8rem;
    }
    .card-title {
      font-size: 1.25rem;
      font-weight: 700;
      color: #fff;
    }
    .card-subtitle {
      color: var(--accent-cyan);
      font-size: 1rem;
      font-weight: 600;
    }
    .card-date {
      font-size: 0.8rem;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--card-border);
      padding: 0.25rem 0.7rem;
      border-radius: 6px;
      color: var(--text-muted);
    }
    .card-date.active {
      background: rgba(16, 185, 129, 0.15);
      border-color: rgba(16, 185, 129, 0.4);
      color: var(--accent-emerald);
      font-weight: 600;
    }
    .timeline-card ul {
      margin-top: 0.8rem;
      list-style-position: inside;
      color: var(--text-muted);
      line-height: 1.75;
    }

    /* Analyzers Grid */
    .analyzer-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem;
    }
    .analyzer-pill {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid var(--card-border);
      border-radius: 14px;
      padding: 1.1rem;
      display: flex;
      align-items: center;
      gap: 0.9rem;
      transition: all 0.3s ease;
    }
    .analyzer-pill:hover {
      background: rgba(0, 242, 254, 0.08);
      border-color: rgba(0, 242, 254, 0.3);
      transform: translateY(-2px);
    }
    .analyzer-pill i {
      font-size: 1.4rem;
      color: var(--accent-cyan);
    }
    .analyzer-text h4 {
      font-size: 0.95rem;
      color: #fff;
      margin-bottom: 0.2rem;
    }
    .analyzer-text span {
      font-size: 0.78rem;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    /* Skills Grid */
    .skills-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 1.2rem;
    }
    .skill-card {
      display: flex;
      align-items: flex-start;
      gap: 1rem;
      padding: 1.4rem;
    }
    .skill-icon {
      font-size: 1.3rem;
      color: var(--accent-cyan);
      background: rgba(0, 242, 254, 0.1);
      padding: 0.75rem;
      border-radius: 12px;
    }
    .skill-info h4 {
      font-size: 1rem;
      margin-bottom: 0.3rem;
      color: #fff;
    }
    .skill-info p {
      font-size: 0.85rem;
      color: var(--text-muted);
      line-height: 1.5;
    }

    /* Footer */
    footer {
      text-align: center;
      padding: 2rem 0;
      color: var(--text-muted);
      font-size: 0.9rem;
      border-top: 1px solid var(--card-border);
    }
    footer a {
      color: var(--accent-cyan);
      text-decoration: none;
    }

    /* Keyframes */
    @keyframes pulseGlow {
      0% { transform: scale(0.98); opacity: 0.4; }
      100% { transform: scale(1.04); opacity: 0.8; }
    }

    @media (max-width: 768px) {
      .hero {
        padding: 2rem;
        flex-direction: column;
        text-align: center;
      }
      .contact-links {
        justify-content: center;
      }
      .cursor-dot, .cursor-outline {
        display: none;
      }
    }
  </style>
</head>
<body>

  <!-- Particle Web Canvas -->
  <canvas id="bg-canvas"></canvas>

  <!-- Interactive Cursor -->
  <div class="cursor-dot"></div>
  <div class="cursor-outline"></div>

  <div class="container">
    <!-- Hero / Profile -->
    <header class="hero">
      <div class="avatar-wrapper">
        <img src="https://user-gen-media-assets.s3.amazonaws.com/gemini_images/b81be427-8820-4357-9b61-f88ea87c753c.png" alt="Swagato Bag" class="avatar" />
      </div>
      <div class="hero-info">
        <div class="badge">
          <span class="badge-dot"></span> Laboratory Incharge @ MDPL
        </div>
        <h1>Swagato Bag</h1>
        <p class="role">Diploma in Medical Laboratory Technology (DMLT)</p>
        <div class="contact-links">
          <a href="mailto:Swagatobag@gmail.com" class="contact-btn"><i class="fa-solid fa-envelope"></i> Swagatobag@gmail.com</a>
          <a href="tel:+918759003758" class="contact-btn"><i class="fa-solid fa-phone"></i> +91 8759003758</a>
        </div>
      </div>
    </header>

    <!-- Key Metrics / Numbers -->
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-number" data-target="6">0</div>
        <div class="stat-label">Core Automated Analyzers</div>
      </div>
      <div class="stat-card">
        <div class="stat-number" data-target="66">0</div>
        <div class="stat-label">Academic Distinction (%)</div>
      </div>
      <div class="stat-card">
        <div class="stat-number" data-target="100">0</div>
        <div class="stat-label">% QC & Safety Adherence</div>
      </div>
    </div>

    <!-- Professional Summary -->
    <section>
      <h2 class="section-title"><i class="fa-solid fa-user-doctor"></i> Professional Summary</h2>
      <div class="card tilt-card">
        <p>Results-driven Medical Laboratory Technology professional currently serving as <strong>Laboratory Incharge at MDPL</strong>. Proficient in managing high-volume clinical laboratory operations, calibration, quality assurance (QC), and diagnostic reporting. Hands-on expertise across modern fully automated biochemistry, immunoassay, HPLC, and hematology analyzers, committed to delivering precise diagnostics and maintaining stringent biosafety standards.</p>
      </div>
    </section>

    <!-- Work Experience -->
    <section>
      <h2 class="section-title"><i class="fa-solid fa-briefcase"></i> Work Experience</h2>
      <div class="timeline">
        <!-- MDPL (Current) -->
        <div class="card timeline-card tilt-card">
          <div class="card-meta">
            <div>
              <div class="card-title">Laboratory Incharge</div>
              <div class="card-subtitle">MDPL</div>
            </div>
            <span class="card-date active">Present Role</span>
          </div>
          <ul>
            <li>Overseeing daily diagnostic workflows, quality control protocols, and turnaround times.</li>
            <li>Directing routine operations and calibrations across biochemistry, hematology, and specialized immunoassay platforms.</li>
            <li>Supervising staff, upholding biosafety standards, and ensuring verification of clinical reports.</li>
          </ul>
        </div>

        <!-- Apollo Clinic Barasat (Previous) -->
        <div class="card timeline-card tilt-card">
          <div class="card-meta">
            <div>
              <div class="card-title">Laboratory Technician</div>
              <div class="card-subtitle">Apollo Clinic Barasat</div>
            </div>
            <span class="card-date">Previous Role</span>
          </div>
          <ul>
            <li>Operated Erba H360 Hematology Analyzer, Erba EM200 Biochemistry Analyzer, and Maglumi 800.</li>
            <li>Executed sample collection, accessioning, barcode scanning, and electronic data logging.</li>
            <li>Assisted in preventive maintenance, reagent inventory management, and test validation.</li>
          </ul>
        </div>

        <!-- BMRC Hospital (Internship) -->
        <div class="card timeline-card tilt-card">
          <div class="card-meta">
            <div>
              <div class="card-title">Laboratory Intern</div>
              <div class="card-subtitle">BMRC Hospital Ltd.</div>
            </div>
            <span class="card-date">Internship</span>
          </div>
          <ul>
            <li>Gained hands-on bench exposure across Hematology, Biochemistry, and Microbiology departments.</li>
            <li>Assisted senior technicians in sample preparation, manual microscopy, and test execution.</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- Specific Analyzers Handled -->
    <section>
      <h2 class="section-title"><i class="fa-solid fa-microscope"></i> Diagnostic Analyzers & Instrumentation</h2>
      <div class="analyzer-grid">
        <div class="analyzer-pill">
          <i class="fa-solid fa-flask-vial"></i>
          <div class="analyzer-text">
            <h4>Mindray BS240E</h4>
            <span>Biochemistry Analyzer</span>
          </div>
        </div>
        <div class="analyzer-pill">
          <i class="fa-solid fa-dna"></i>
          <div class="analyzer-text">
            <h4>Mindray CL900i</h4>
            <span>Chemiluminescence (CLIA)</span>
          </div>
        </div>
        <div class="analyzer-pill">
          <i class="fa-solid fa-vials"></i>
          <div class="analyzer-text">
            <h4>Bio-Rad D-10</h4>
            <span>HbA1c / HPLC Assay</span>
          </div>
        </div>
        <div class="analyzer-pill">
          <i class="fa-solid fa-droplet"></i>
          <div class="analyzer-text">
            <h4>Bensphera H33s</h4>
            <span>Cell Counter / Hematology</span>
          </div>
        </div>
        <div class="analyzer-pill">
          <i class="fa-solid fa-gear"></i>
          <div class="analyzer-text">
            <h4>Erba EM200</h4>
            <span>Fully Automated Biochemistry</span>
          </div>
        </div>
        <div class="analyzer-pill">
          <i class="fa-solid fa-square-poll-vertical"></i>
          <div class="analyzer-text">
            <h4>Erba H360 & Maglumi 800</h4>
            <span>Hematology & CLIA Platform</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Technical & Clinical Competencies -->
    <section>
      <h2 class="section-title"><i class="fa-solid fa-sliders"></i> Core Competencies</h2>
      <div class="skills-grid">
        <div class="card skill-card tilt-card">
          <div class="skill-icon"><i class="fa-solid fa-clipboard-check"></i></div>
          <div class="skill-info">
            <h4>Lab Operations & QC</h4>
            <p>Day-to-day lab supervision, Westgard rules, standard calibrations, and audit compliance.</p>
          </div>
        </div>
        <div class="card skill-card tilt-card">
          <div class="skill-icon"><i class="fa-solid fa-vial-circle-check"></i></div>
          <div class="skill-info">
            <h4>Diagnostic Testing</h4>
            <p>Advanced HPLC assays, routine biochemistry, immunology profiles, and 3-part/5-part CBCs.</p>
          </div>
        </div>
        <div class="card skill-card tilt-card">
          <div class="skill-icon"><i class="fa-solid fa-shield-virus"></i></div>
          <div class="skill-info">
            <h4>Biosafety & Sterilization</h4>
            <p>Strict biomedical waste segregation, PPE compliance, and contamination control.</p>
          </div>
        </div>
        <div class="card skill-card tilt-card">
          <div class="skill-icon"><i class="fa-solid fa-desktop"></i></div>
          <div class="skill-info">
            <h4>LIMS & Documentation</h4>
            <p>Laboratory information management software, sample barcoding, and digital report sign-offs.</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Education & Languages -->
    <section>
      <h2 class="section-title"><i class="fa-solid fa-graduation-cap"></i> Education & Languages</h2>
      <div class="skills-grid">
        <div class="card tilt-card">
          <div class="card-title">Diploma in MLT (DMLT)</div>
          <div class="card-subtitle" style="margin-top: 0.3rem;">BMRC Hospital Ltd.</div>
          <p style="margin-top: 0.6rem; font-size: 0.9rem;">West Bengal State Medical Faculty (2023)<br>• Year 1: 64.5% | Year 2: 66.66%</p>
        </div>
        <div class="card tilt-card">
          <div class="card-title">Languages</div>
          <div class="card-subtitle" style="margin-top: 0.3rem;">Communication</div>
          <p style="margin-top: 0.6rem; font-size: 0.95rem;">• English (Fluent)<br>• Bengali (Native)</p>
        </div>
      </div>
    </section>

    <!-- Footer -->
    <footer>
      &copy; Swagato Bag. Laboratory Incharge & Medical Laboratory Technologist.
    </footer>
  </div>

  <script>
    // --- 1. Dynamic Interactive Particle Background ---
    const canvas = document.getElementById('bg-canvas');
    const ctx = canvas.getContext('2d');
    let particles = [];
    const particleCount = 45;

    function resizeCanvas() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    class Particle {
      constructor() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.vx = (Math.random() - 0.5) * 0.7;
        this.vy = (Math.random() - 0.5) * 0.7;
        this.radius = Math.random() * 2 + 1;
      }
      update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.x < 0 || this.x > canvas.width) this.vx *= -1;
        if (this.y < 0 || this.y > canvas.height) this.vy *= -1;
      }
      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 242, 254, 0.4)';
        ctx.fill();
      }
    }

    for (let i = 0; i < particleCount; i++) {
      particles.push(new Particle());
    }

    function animateParticles() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.strokeStyle = `rgba(0, 242, 254, ${0.15 * (1 - dist / 120)})`;
            ctx.lineWidth = 1;
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(animateParticles);
    }
    animateParticles();

    // --- 2. Custom Magnetic Cursor ---
    const dot = document.querySelector('.cursor-dot');
    const outline = document.querySelector('.cursor-outline');

    window.addEventListener('mousemove', (e) => {
      dot.style.opacity = '1';
      outline.style.opacity = '1';
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
      outline.animate({
        left: `${e.clientX}px`,
        top: `${e.clientY}px`
      }, { duration: 400, fill: "forwards" });
    });

    // --- 3. Scroll Reveal via Intersection Observer ---
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
        }
      });
    }, { threshold: 0.1 });

    document.querySelectorAll('section').forEach(sec => observer.observe(sec));

    // --- 4. Animated Stats Counter ---
    const statsObserver = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          document.querySelectorAll('.stat-number').forEach(counter => {
            const target = +counter.getAttribute('data-target');
            let count = 0;
            const step = Math.ceil(target / 40);
            const timer = setInterval(() => {
              count += step;
              if (count >= target) {
                counter.innerText = target + (target === 100 || target === 66 ? '%' : '+');
                clearInterval(timer);
              } else {
                counter.innerText = count;
              }
            }, 30);
          });
          obs.disconnect();
        }
      });
    }, { threshold: 0.5 });

    const statsRow = document.querySelector('.stats-row');
    if (statsRow) statsObserver.observe(statsRow);

    // --- 5. 3D Card Hover / Tilt Effect ---
    const cards = document.querySelectorAll('.tilt-card');
    cards.forEach(card => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;
        const tiltX = (y / (rect.height / 2)) * -6;
        const tiltY = (x / (rect.width / 2)) * 6;
        card.style.transform = `perspective(800px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) translateY(-4px)`;
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = `perspective(800px) rotateX(0deg) rotateY(0deg) translateY(0)`;
      });
    });
  </script>
</body>
</html>
