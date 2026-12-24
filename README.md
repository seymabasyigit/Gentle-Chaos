# GENTLE CHAOS

**Poetry in motion. — *生きている芸術***  
An interactive WebGL digital art installation by **Şeyma Başyiğit**.

> *Five souls. Infinite paths.*  
> *No choreography. No repetition. Just the quiet beauty of the unpredictable.*

---

## Concept

**GENTLE CHAOS** pairs monumental editorial typography with five autonomous butterfly koi (*Kohaku*, *Platinum*, *Tancho*, *Orange Utsuri*, and *Dark Utsuri*) gliding through a tactile vermilion (`#B80D09`) fine-art paper ground. Each koi follows a non-repeating generative trajectory, weaving organically behind and in front of individual letterforms of `GENTLE CHAOS` with real-time curved spine kinematics, trailing silk fins, soft directional warm-crimson shadows, and delicate optical water ripples.

The application runs 100% client-side in the browser with no external backend or API keys required.

---

## Features

- **Autonomous Non-Repeating Motion**: Five distinct koi personalities driven by multi-scale procedural noise, smooth behavioral state transitions, size-aware peripheral framing, and natural crossings.
- **Arc-Length-Preserving Spine Deformation**: Custom Three.js GLSL vertex shaders trace each fish's live curved swimming trajectory—flowing smoothly between deep C-curves and continuous S-shaped undulations with delayed butterfly tail silk and independent pectoral/pelvic fin strokes.
- **Dynamic Typography Depth Weaving**: Individual `GENTLE CHAOS` letterforms rendered on alternating WebGL depth planes with overlap-aware depth hysteresis so koi weave seamlessly between letters without abrupt layer popping.
- **Soft Warm-Crimson Underwater Shadows**: Synchronized 17-tap Gaussian directional shadows that bend in real time with each koi's body and fins.
- **Optical Water Ripples & Pointer Curiosity**: Click or tap anywhere on the surface to trigger delicate concentric liquid-glass refractive ripples; move your cursor to invite subtle, personality-differentiated curiosity from nearby koi.
- **Creative Motion Control Panel & Presentation Mode**:
  - Click **Explore** (or press `C`) to fine-tune global motion parameters or inspect and tune each koi individually.
  - Press `Space` to pause/resume, `R` to regenerate the motion seed, and `P` for distraction-free Presentation Mode.
- **Responsive & Accessible**: Tailored desktop and mobile editorial layouts, Canvas 2D fallback when WebGL is unavailable, and `prefers-reduced-motion` support.

---

## Technologies

- **React 19** & **TypeScript**
- **Three.js** & custom **WebGL / GLSL** vertex and fragment shaders
- **Vite** (configured for `/gentle-chaos/` GitHub Pages deployment)
- **Tailwind CSS v4**
- **Lucide React**
- **Google Fonts** (*Noto Serif Display*, *Bodoni Moda*, *DM Sans*, *Noto Serif JP*)

---

## Local Development

### Prerequisites

- Node.js `>= 20` (Node `22` recommended)
- npm `>= 10`

### Setup & Scripts

```bash
# Install dependencies
npm install

# Start the development server at http://localhost:3000
npm run dev

# Run TypeScript type checks
npm run lint

# Build the production bundle into ./dist (base path: /gentle-chaos/)
npm run build

# Preview the production build locally
npm run preview
```

---

## GitHub Pages Deployment

This repository includes an automated GitHub Actions workflow at `.github/workflows/deploy.yml` configured for the `/gentle-chaos/` base path:

1. Push your repository to GitHub (default branch `main`).
2. In your repository **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Every push to `main` (or manual trigger via **Actions → Deploy GENTLE CHAOS to GitHub Pages**) runs `npm ci`, verifies `npm run lint`, executes `npm run build`, and deploys `./dist` to GitHub Pages.

---

## Credits

Concept, creative direction, and digital artwork by **Şeyma Başyiğit**.
