# Sistema de Monitoreo Profesional - SPEC.md

## 1. Project Overview

**Project Name:** ProView Monitoring System
**Type:** Web Application (Single Page Application)
**Core Functionality:** Sistema de monitoreo de video en tiempo real con capacidades de detección de objetos (rostros, placas, vehículos) y registro profesional.
**Target Users:** Empresas de seguridad, vigilancia, hoteles, bancos, estacionamientos.

---

## 2. UI/UX Specification

### Layout Structure

```
┌─────────────────────────────────────────────────────────────────┐
│  HEADER - Logo + Sistema de Monitoreo + Usuario + Modo           │
├─────────────────────────────────────────────────────────────────┤
│  SIDEBAR (240px)     │  MAIN CONTENT                             │
│  - Cámaras          │  ┌─────────────────────────────────────┐   │
│  - Subir Video     │  │  VIDEO PLAYER (16:9)               │   │
│  - Detección      │  │  - Controls: Play/Pause, Vol, FS   │   │
│  - Registros      │  │  - Overlay de detección           │   │
│  - Configuración  │  └─────────────────────────────────────┘   │
│                     │  ┌─────────────────────────────────────┐   │
│                     │  │  PANEL DE DETECCIÓN                 │   │
│                     │  │  Rostros | Placas | Vehiculos       │   │
│                     │  └─────────────────────────────────────┘   │
│                     │  ┌─────────────────────────────────────┐   │
│                     │  │  REGISTRO DE ACTIVIDADES            │   │
│                     │  │  Timestamp | Evento | Detalles      │   │
│                     │  └─────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### Responsive Breakpoints
- **Desktop:** > 1024px (Full layout)
- **Tablet:** 768px - 1024px (Sidebar collapsed)
- **Mobile:** < 768px (Bottom navigation)

### Visual Design

**Color Palette:**
- Primary: `#0D1B2A` (Deep Navy)
- Secondary: `#1B263B` (Dark Blue)
- Accent: `#00D9FF` (Cyan Neon)
- Success: `#00FF88` (Green Neon)
- Warning: `#FFB800` (Amber)
- Danger: `#FF3366` (Red Neon)
- Background: `#0A0F1A` (Near Black)
- Surface: `#141E2B` (Dark Surface)
- Text Primary: `#FFFFFF`
- Text Secondary: `#8892A0`

**Typography:**
- Font Family: `'JetBrains Mono', 'Fira Code', monospace`
- Headings: 700 weight
- Body: 400 weight
- Logo: `'Orbitron', sans-serif`

**Spacing System:**
- Base unit: 8px
- xs: 4px, sm: 8px, md: 16px, lg: 24px, xl: 32px

**Visual Effects:**
- Neon glow: `box-shadow: 0 0 20px rgba(0, 217, 255, 0.3)`
- Cards: `border: 1px solid rgba(0, 217, 255, 0.2)`
- Animations: smooth 0.3s ease transitions
- Scanline effect on video player

### Components

1. **Video Player**
   - Custom controls (play/pause, volume, fullscreen, speed)
   - Timestamp display
   - Quality enhancer (brightness/contrast/saturation sliders)
   - Frame-by-frame navigation
   - States: loading, playing, paused, error

2. **Detection Panels**
   - Toggle buttons for cada tipo de detección
   - Confidence score display
   - Bounding boxes color-coded:
     - Rostros: `#00FF88` (green)
     - Placas: `#FFB800` (amber)
     - Vehículos: `#00D9FF` (cyan)
   - Count display

3. **Upload Zone**
   - Drag & drop area
   - File browser button
   - Upload progress bar
   - Preview thumbnail

4. **Activity Log**
   - Table with sortable columns
   - Filter by type
   - Export button
   - Pagination

5. **Sidebar Navigation**
   - Icon + Label items
   - Active state indicator
   - Hover glow effect

---

## 3. Functionality Specification

### Core Features

#### 3.1 Video Playback
- Load MP4 videos from local files
- Play/Pause control
- Volume control with mute
- Fullscreen toggle
- Playback speed (0.5x, 1x, 1.5x, 2x)
- Seek bar with preview
- Frame-by-frame navigation (arrows)
- Current time / Duration display

#### 3.2 Video Enhancement (Clarity)
- Brightness adjustment (-100 to +100)
- Contrast adjustment (-100 to +100)
- Saturation adjustment (-100 to +100)
- Sharpness filter
- Noise reduction toggle
- Night vision mode
- Preset buttons: Day, Night, Auto

#### 3.3 Face Detection
- Uses TensorFlow.js with BlazeFace model
- Real-time detection in video
- Bounding box overlay
- Face count display
- Confidence percentage
- Detection log entry

#### 3.4 License Plate Detection
- OCR-based detection using Tesseract.js
- Bounding box on detected plates
- Alphanumeric readout
- Confidence score
- Plate image capture
- Detection log entry

#### 3.5 Vehicle Detection
- Object detection using COCO-SSD model
- Vehicle types: car, truck, bus, motorcycle, bicycle
- Bounding boxes
- Vehicle count
- Direction tracking (entry/exit)
- Detection log entry

#### 3.6 Professional Logging
- Auto-log all detections with timestamp
- Log fields: ID, Timestamp, Type, Details, Confidence, Screenshot
- Filter by date range, type, confidence
- Export to CSV
- Search functionality
- Auto-scroll toggle
- Clear log button

### User Interactions
- Click to upload or drag & drop
- Toggle detection types on/off
- Adjust video quality in real-time
- Click log entry to seek video
- Keyboard shortcuts:
  - Space: Play/Pause
  - F: Fullscreen
  - M: Mute
  - Left/Right: Frame step

### Data Handling
- Videos processed locally (no upload to server)
- Logs stored in localStorage
- Export logs as CSV file
- Clear all data option

### Edge Cases
- Invalid file format: Show error message
- No detections: Show "Sin detecciones" message
- Large files: Show loading indicator
- Browser compatibility warning

---

## 4. Acceptance Criteria

### Visual Checkpoints
- [ ] Dark neon theme applied consistently
- [ ] Video player renders correctly with controls
- [ ] Sidebar navigation is functional
- [ ] Detection overlays appear on video
- [ ] Activity log displays entries

### Functional Checkpoints
- [ ] Can upload MP4 file successfully
- [ ] Video plays with custom controls
- [ ] Quality adjustments affect video display
- [ ] Face detection works (shows bounding boxes)
- [ ] Vehicle detection works
- [ ] License plate detection works
- [ ] Logs are created for each detection
- [ ] Export CSV works
- [ ] Fullscreen works

### Performance
- [ ] Video playback is smooth
- [ ] Detection runs at reasonable FPS
- [ ] UI responds within 100ms

---

## 5. Technical Stack

- **HTML5:** Video element
- **CSS3:** Custom properties, animations
- **JavaScript:** ES6+
- **TensorFlow.js:** Face detection (BlazeFace)
- **COCO-SSD:** Object/Vehicle detection
- **Tesseract.js:** License plate OCR
- **No frameworks:** Vanilla JS for performance