        const state = {
            videoLoaded: false,
            currentVideoName: '',
            isPlaying: false,
            faceDetection: true,
            plateDetection: true,
            vehicleDetection: true,
            personDetection: true,
            soundEnabled: true,
            lastAlertTime: 0,
            detections: { faces: [], plates: [], vehicles: [], persons: [] },
            logs: {},
            logId: 1,
            models: { blazeface: null, cocossd: null, ocr: null, facenet: null },
            knownFaces: [],
            registeredPersons: {},
            registeredPlates: {},
            lastDetections: {},
            plateMotionTracks: {},
            captures: { faces: [], plates: [], vehicles: [], persons: [] },
            captureId: 1,
            fps: 0,
            frameCount: 0,
            lastFrameTime: 0,
            analysisCanvas: null,
            analysisCtx: null,
            previousMotionFrame: null,
            lastMotionLogAt: 0,
            entityMotionTracks: {},
            enhancementCanvas: null,
            enhancementCtx: null,
            enhancementLoopActive: false,
            monitoringHudReady: false,
            autoEnhance: true,
            forensicMode: false,
            profileCanvas: null,
            profileCtx: null,
            frameProfile: { brightness: 0, contrastBoost: 0, sharpness: 0 },
            timelineByVideo: {},
            detectionBusy: false,
            lastDetectionAt: 0,
            detectionIntervalMs: 220,
            lastPlateOcrAt: 0,
            plateOcrIntervalMs: 1400,
            lastEnhancementAt: 0,
            enhancementIntervalMs: 66,
            zoomLevel: 1,
            zoomMin: 1,
            zoomMax: 4,
            zoomStep: 0.25,
            zoomOffsetX: 0,
            zoomOffsetY: 0,
            isPanning: false,
            uploadedPhoto: null,
            dbInitPromise: null,
            db: null,
            dbName: 'ProViewMAX_DB',
            dbVersion: 2,
            plateMotionMinDistance: 18,
            plateMotionLogCooldownMs: 1200
        };

        // Local Database System using IndexedDB
        async function initDatabase() {
            return new Promise((resolve, reject) => {
                const request = indexedDB.open(state.dbName, state.dbVersion);
                
                request.onerror = () => {
                    console.error('Error opening database');
                    reject(request.error);
                };
                
                request.onsuccess = () => {
                    state.db = request.result;
                    console.log('Database initialized successfully');
                    resolve(state.db);
                };
                
                request.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    
                    // Persons store
                    if (!db.objectStoreNames.contains('persons')) {
                        db.createObjectStore('persons', { keyPath: 'id', autoIncrement: true });
                    }

                    if (!db.objectStoreNames.contains('platesRegistry')) {
                        db.createObjectStore('platesRegistry', { keyPath: 'id', autoIncrement: true });
                    }
                    
                    // Captures store
                    if (!db.objectStoreNames.contains('captures')) {
                        db.createObjectStore('captures', { keyPath: 'id', autoIncrement: true });
                    }
                    
                    // Logs store
                    if (!db.objectStoreNames.contains('logs')) {
                        db.createObjectStore('logs', { keyPath: 'id', autoIncrement: true });
                    }
                    
                    // Detections store
                    if (!db.objectStoreNames.contains('detections')) {
                        db.createObjectStore('detections', { keyPath: 'id', autoIncrement: true });
                    }
                    
                    // Settings store
                    if (!db.objectStoreNames.contains('settings')) {
                        db.createObjectStore('settings', { keyPath: 'key' });
                    }
                };
            });
        }

        async function ensureDatabase() {
            if (state.db) return state.db;
            if (!state.dbInitPromise) {
                state.dbInitPromise = initDatabase().catch((error) => {
                    state.dbInitPromise = null;
                    throw error;
                });
            }
            return state.dbInitPromise;
        }

        // CRUD Operations for Database
        async function dbAdd(storeName, data) {
            const db = await ensureDatabase();
            return new Promise((resolve, reject) => {
                const transaction = db.transaction([storeName], 'readwrite');
                const store = transaction.objectStore(storeName);
                const request = store.add(data);
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
        }

        async function dbGetAll(storeName) {
            const db = await ensureDatabase();
            return new Promise((resolve, reject) => {
                const transaction = db.transaction([storeName], 'readonly');
                const store = transaction.objectStore(storeName);
                const request = store.getAll();
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
        }

        async function dbDelete(storeName, id) {
            const db = await ensureDatabase();
            return new Promise((resolve, reject) => {
                const transaction = db.transaction([storeName], 'readwrite');
                const store = transaction.objectStore(storeName);
                const request = store.delete(id);
                request.onsuccess = () => resolve(true);
                request.onerror = () => reject(request.error);
            });
        }

        async function dbClear(storeName) {
            const db = await ensureDatabase();
            return new Promise((resolve, reject) => {
                const transaction = db.transaction([storeName], 'readwrite');
                const store = transaction.objectStore(storeName);
                const request = store.clear();
                request.onsuccess = () => resolve(true);
                request.onerror = () => reject(request.error);
            });
        }

        async function dbUpdate(storeName, data) {
            const db = await ensureDatabase();
            return new Promise((resolve, reject) => {
                const transaction = db.transaction([storeName], 'readwrite');
                const store = transaction.objectStore(storeName);
                const request = store.put(data);
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
        }

        // Save person to database
        async function savePersonToDB(person) {
            const personData = {
                name: person.name,
                image: person.image,
                registeredAt: person.registeredAt || new Date().toISOString(),
                detectionCount: person.detectionCount || 0
            };
            return await dbAdd('persons', personData);
        }

        // Load all persons from database
        async function loadPersonsFromDB() {
            const persons = await dbGetAll('persons');
            state.registeredPersons = {};
            persons.forEach(p => {
                state.registeredPersons[p.name] = {
                    image: p.image,
                    registeredAt: p.registeredAt,
                    detectionCount: p.detectionCount
                };
            });
        }

        async function savePlateToDB(plate) {
            const plateData = {
                plateNumber: plate.plateNumber,
                ownerName: plate.ownerName || '',
                vehicleType: plate.vehicleType || '',
                notes: plate.notes || '',
                image: plate.image || '',
                registeredAt: plate.registeredAt || new Date().toISOString()
            };
            return await dbAdd('platesRegistry', plateData);
        }

        async function loadRegisteredPlatesFromDB() {
            const plates = await dbGetAll('platesRegistry');
            state.registeredPlates = {};
            plates.forEach(p => {
                const normalizedPlate = sanitizePlate(p.plateNumber);
                if (!normalizedPlate) return;
                state.registeredPlates[normalizedPlate] = {
                    ownerName: p.ownerName || '',
                    vehicleType: p.vehicleType || '',
                    notes: p.notes || '',
                    image: p.image || '',
                    registeredAt: p.registeredAt || new Date().toISOString()
                };
            });
        }

        // Save capture to database
        async function saveCaptureToDB(capture) {
            const captureData = {
                type: capture.type,
                image: capture.image,
                confidence: capture.confidence,
                videoTime: capture.videoTime,
                timestamp: capture.timestamp,
                videoName: capture.videoName
            };
            return await dbAdd('captures', captureData);
        }

        // Load all captures from database
        async function loadCapturesFromDB() {
            const captures = await dbGetAll('captures');
            state.captures = { faces: [], plates: [], vehicles: [], persons: [] };
            captures.forEach(c => {
                const captureType = normalizeCaptureType(c.type);
                const bucket = getCaptureBucket(captureType);
                if (state.captures[bucket]) {
                    state.captures[bucket].unshift({ ...c, type: captureType });
                }
            });
        }

        // Save log to database
        async function saveLogToDB(log) {
            const logData = {
                videoName: log.videoName,
                videoTime: log.videoTime,
                type: log.type,
                details: log.details,
                confidence: log.confidence,
                timestamp: log.timestamp
            };
            return await dbAdd('logs', logData);
        }

        // Export database to JSON
        async function exportDatabase() {
            const data = {
                persons: await dbGetAll('persons'),
                platesRegistry: await dbGetAll('platesRegistry'),
                captures: await dbGetAll('captures'),
                logs: await dbGetAll('logs'),
                detections: await dbGetAll('detections'),
                exportDate: new Date().toISOString()
            };
            
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `proview_backup_${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);
            
            showNotification('Base de datos exportada', 'success');
        }

        // Import database from JSON
        async function importDatabase(file) {
            try {
                const reader = new FileReader();
                reader.onload = async (e) => {
                    const data = JSON.parse(e.target.result);
                    
                    if (data.persons) {
                        await dbClear('persons');
                        for (const p of data.persons) {
                            await dbAdd('persons', p);
                        }
                    }

                    if (data.platesRegistry) {
                        await dbClear('platesRegistry');
                        for (const p of data.platesRegistry) {
                            await dbAdd('platesRegistry', p);
                        }
                    }
                    
                    if (data.captures) {
                        await dbClear('captures');
                        for (const c of data.captures) {
                            await dbAdd('captures', c);
                        }
                    }
                    
                    if (data.logs) {
                        await dbClear('logs');
                        for (const l of data.logs) {
                            await dbAdd('logs', l);
                        }
                        state.logs = {};
                        data.logs.forEach((log) => {
                            if (!log.videoName) return;
                            if (!state.logs[log.videoName]) state.logs[log.videoName] = [];
                            state.logs[log.videoName].push(log);
                        });
                        Object.keys(state.logs).forEach((videoName) => {
                            state.logs[videoName].sort((a, b) => {
                                const aId = typeof a.id === 'number' ? a.id : 0;
                                const bId = typeof b.id === 'number' ? b.id : 0;
                                return bId - aId;
                            });
                        });
                        saveLogsToStorage();
                    }
                    
                    await loadPersonsFromDB();
                    await loadRegisteredPlatesFromDB();
                    await loadCapturesFromDB();
                    renderLogs();
                    
                    showNotification('Base de datos importada', 'success');
                };
                reader.readAsText(file);
            } catch(e) {
                showNotification('Error al importar', 'error');
            }
        }

        // Clear all database
        async function clearDatabase() {
            if (confirm('¿Eliminar todos los datos? Esta acción no se puede deshacer.')) {
                await dbClear('persons');
                await dbClear('platesRegistry');
                await dbClear('captures');
                await dbClear('logs');
                await dbClear('detections');
                
                state.registeredPersons = {};
                state.registeredPlates = {};
                state.captures = { faces: [], plates: [], vehicles: [], persons: [] };
                state.logs = {};
                localStorage.removeItem('proview_persons');
                localStorage.removeItem('proview_registered_plates');
                localStorage.removeItem('proview_captures');
                localStorage.removeItem('provielogs');
                renderLogs();
                
                showNotification('Base de datos limpiada', 'success');
            }
        }

        // Database status
        async function showDatabaseStatus() {
            const persons = await dbGetAll('persons');
            const platesRegistry = await dbGetAll('platesRegistry');
            const captures = await dbGetAll('captures');
            const logs = await dbGetAll('logs');
            
            const modal = document.createElement('div');
            modal.setAttribute('data-modal', 'true');
            modal.style.cssText = `
                position:fixed;top:0;left:0;right:0;bottom:0;
                background:rgba(5,8,16,0.98);z-index:10000;
                display:flex;align-items:center;justify-content:center;
                font-family:'Share Tech Mono',monospace;
            `;
            
            modal.innerHTML = `
                <div style="background:#141E2B;border:2px solid #00f0ff;border-radius:16px;padding:30px;max-width:450px;width:90%;">
                    <h2 style="color:#00f0ff;text-align:center;margin-bottom:20px;">BASE DE DATOS LOCAL</h2>
                    
                    <div style="background:#0a0f1a;padding:20px;border-radius:10px;margin-bottom:20px;">
                        <p style="color:#00ff9d;font-size:14px;margin-bottom:10px;">📊 ESTADÍSTICAS</p>
                        <p style="color:#8892a0;font-size:12px;">• Personas registradas: ${persons.length}</p>
                        <p style="color:#8892a0;font-size:12px;">• Capturas guardadas: ${captures.length}</p>
                        <p style="color:#8892a0;font-size:12px;">• Registros de actividad: ${logs.length}</p>
                    </div>
                    
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                        <button onclick="document.getElementById('importFile').click()" 
                            style="padding:12px;background:#ffb800;color:#0a0f1a;border:none;border-radius:8px;cursor:pointer;font-size:13px;">
                            📥 IMPORTAR
                        </button>
                        <input type="file" id="importFile" accept=".json" style="display:none" 
                            onchange="importDatabase(this.files[0])">
                        
                        <button onclick="exportDatabase()" 
                            style="padding:12px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:8px;cursor:pointer;font-size:13px;">
                            📤 EXPORTAR
                        </button>
                        
                        <button onclick="clearDatabase()" 
                            style="padding:12px;background:#ff3366;color:white;border:none;border-radius:8px;cursor:pointer;font-size:13px;">
                            🗑️ LIMPIAR
                        </button>
                    </div>
                    
                    <button onclick="closeAllModals()" 
                        style="display:block;margin:20px auto 0;padding:12px 30px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold;">
                        CERRAR
                    </button>
                </div>
            `;
            
            document.body.appendChild(modal);
        }

        const video = document.getElementById('mainVideo');
        const canvas = document.getElementById('detectionCanvas');
        const ctx = canvas.getContext('2d');
        const videoStage = document.getElementById('videoStage');

        // Quick init function - no async blocking
        function init() {
            try {
                if (typeof window.hideLoadingOverlay === 'function') {
                    window.hideLoadingOverlay();
                } else {
                    const loading = document.getElementById('loadingOverlay');
                    if (loading) loading.style.display = 'none';
                }
            } catch (e) {}

            try { setupEventListeners(); } catch (e) { console.warn('setupEventListeners failed', e); }
            try { updateZoomUI(); } catch (e) { console.warn('updateZoomUI failed', e); }
            try { startClock(); } catch (e) { console.warn('startClock failed', e); }
            try { loadLogsFromStorage(); } catch (e) { console.warn('loadLogsFromStorage failed', e); }
            try { loadPersonsFromStorage(); } catch (e) { console.warn('loadPersonsFromStorage failed', e); }
            try { loadRegisteredPlatesFromStorage(); } catch (e) { console.warn('loadRegisteredPlatesFromStorage failed', e); }
            try { loadCapturesFromStorage(); } catch (e) { console.warn('loadCapturesFromStorage failed', e); }
            try { loadModelsInBackground(); } catch (e) { console.warn('loadModelsInBackground failed', e); }
            try {
                state.dbInitPromise = ensureDatabase();
                state.dbInitPromise
                    .then(() => Promise.allSettled([loadPersonsFromDB(), loadRegisteredPlatesFromDB(), loadCapturesFromDB()]))
                    .catch((e) => console.warn('initDatabase failed', e));
            } catch (e) { console.warn('initDatabase failed', e); }
            
            console.log('ProView MAX initialized');
        }

        function loadModelsInBackground() {
            // Load models silently without blocking
            setTimeout(() => {
                if (window.blazeface && typeof window.blazeface.load === 'function') {
                    window.blazeface.load().then(m => state.models.blazeface = m).catch(() => {});
                }
            }, 100);
            
            setTimeout(() => {
                if (window.cocoSsd && typeof window.cocoSsd.load === 'function') {
                    window.cocoSsd.load().then(m => state.models.cocossd = m).catch(() => {});
                }
            }, 100);
            
            setTimeout(() => {
                if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
                    window.Tesseract.createWorker('eng').then(w => state.models.ocr = w).catch(() => {});
                }
            }, 100);
        }

        function hasActiveDetection() {
            return state.faceDetection || state.vehicleDetection || state.plateDetection || state.personDetection;
        }

        function startClock() {
            setInterval(() => {
                const now = new Date();
                document.getElementById('currentTime').textContent = now.toTimeString().split(' ')[0];
            }, 1000);
        }

        function setupEventListeners() {
            const fileInput = document.getElementById('fileInput');
            const uploadOverlay = document.getElementById('uploadOverlay');

            uploadOverlay.addEventListener('click', () => fileInput.click());
            uploadOverlay.addEventListener('dragover', (e) => {
                e.preventDefault();
                uploadOverlay.classList.add('dragover');
            });
            uploadOverlay.addEventListener('dragleave', () => uploadOverlay.classList.remove('dragover'));
            uploadOverlay.addEventListener('drop', (e) => {
                e.preventDefault();
                uploadOverlay.classList.remove('dragover');
                const file = e.dataTransfer.files[0];
                if (file && file.type.startsWith('video/')) loadVideo(file);
                else showNotification('Formato no soportado', 'error');
            });

            fileInput.addEventListener('change', (e) => {
                if (e.target.files[0]) loadVideo(e.target.files[0]);
            });

            document.getElementById('playBtn').addEventListener('click', togglePlay);
            document.getElementById('prevFrame').addEventListener('click', () => stepFrame(-1));
            document.getElementById('nextFrame').addEventListener('click', () => stepFrame(1));
            document.getElementById('zoomOutBtn').addEventListener('click', () => adjustZoom(-state.zoomStep));
            document.getElementById('zoomInBtn').addEventListener('click', () => adjustZoom(state.zoomStep));
            document.getElementById('zoomResetBtn').addEventListener('click', () => resetZoom());
            document.getElementById('muteBtn').addEventListener('click', toggleMute);
            document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);
            document.getElementById('speedSelect').addEventListener('change', (e) => video.playbackRate = parseFloat(e.target.value));

            videoStage.addEventListener('wheel', (e) => {
                if (!state.videoLoaded) return;
                e.preventDefault();
                adjustZoom(e.deltaY < 0 ? state.zoomStep : -state.zoomStep);
            }, { passive: false });

            videoStage.addEventListener('pointerdown', startPan);
            window.addEventListener('pointermove', panVideo);
            window.addEventListener('pointerup', stopPan);
            window.addEventListener('pointercancel', stopPan);

            video.addEventListener('loadedmetadata', () => {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                resetZoom(true);
                updateTimeDisplay();
            });

            video.addEventListener('timeupdate', updateTimeDisplay);
            video.addEventListener('play', () => {
                state.isPlaying = true;
                updatePlayButton();
                if (hasActiveDetection()) detectFrame();
            });
            video.addEventListener('pause', () => {
                state.isPlaying = false;
                updatePlayButton();
            });

            document.getElementById('seekBar').addEventListener('click', (e) => {
                const rect = e.target.getBoundingClientRect();
                video.currentTime = ((e.clientX - rect.left) / rect.width) * video.duration;
            });

            document.getElementById('volumeSlider').addEventListener('click', (e) => {
                const rect = e.target.getBoundingClientRect();
                video.volume = (e.clientX - rect.left) / rect.width;
                document.getElementById('volumeProgress').style.width = (video.volume * 100) + '%';
            });

            ['brightness', 'contrast', 'saturation', 'sharpness'].forEach(prop => {
                document.getElementById(prop + 'Slider').addEventListener('input', (e) => {
                    document.getElementById(prop + 'Value').textContent = e.target.value;
                    applyEnhancements();
                });
            });

            document.querySelectorAll('.preset-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
                    e.target.classList.add('active');
                    applyPreset(e.target.dataset.preset);
                });
            });

            document.getElementById('faceToggle').addEventListener('click', (e) => {
                state.faceDetection = !state.faceDetection;
                e.currentTarget.classList.toggle('active', state.faceDetection);
                if (state.isPlaying && state.faceDetection) detectFrame();
            });
            document.getElementById('plateToggle').addEventListener('click', (e) => {
                state.plateDetection = !state.plateDetection;
                e.currentTarget.classList.toggle('active', state.plateDetection);
                if (state.isPlaying && state.plateDetection) detectFrame();
            });
            document.getElementById('vehicleToggle').addEventListener('click', (e) => {
                state.vehicleDetection = !state.vehicleDetection;
                e.currentTarget.classList.toggle('active', state.vehicleDetection);
                if (state.isPlaying && state.vehicleDetection) detectFrame();
            });
            document.getElementById('personToggle').addEventListener('click', (e) => {
                state.personDetection = !state.personDetection;
                e.currentTarget.classList.toggle('active', state.personDetection);
                if (state.isPlaying && state.personDetection) detectFrame();
            });

            document.getElementById('logFilter').addEventListener('change', renderLogs);
            document.getElementById('logSearch').addEventListener('input', renderLogs);
        }

        function loadVideo(file) {
            const url = URL.createObjectURL(file);
            video.src = url;
            video.load();
            video.play();
            
            state.currentVideoName = file.name;
            if (!state.logs[state.currentVideoName]) state.logs[state.currentVideoName] = [];
            
            document.getElementById('uploadOverlay').classList.add('hidden');
            document.getElementById('videoNameDisplay').textContent = file.name.toUpperCase().substring(0, 20);
            state.videoLoaded = true;
            resetPlateMotionTracking();
            state.previousMotionFrame = null;
            state.lastMotionLogAt = 0;
            state.entityMotionTracks = {};
            state.detectionBusy = false;
            state.lastDetectionAt = 0;
            state.lastPlateOcrAt = 0;
            state.lastEnhancementAt = 0;
            ensureMonitoringHud();
            updateMonitoringHud({
                quality: 'Preparando realce automatico',
                motion: 'Esperando reproduccion',
                scene: file.name
            });
            
            renderLogs();
            showNotification(`Video "${file.name}" cargado`, 'success');
        }

        function togglePlay() {
            if (!state.videoLoaded) return;
            video.paused ? video.play() : video.pause();
        }

        function stepFrame(dir) {
            video.pause();
            video.currentTime += dir * (1/30);
        }

        function toggleMute() {
            video.muted = !video.muted;
            state.soundEnabled = !video.muted;
        }

        function toggleFullscreen() {
            const btn = document.getElementById('fullscreenBtn');
            if (!document.fullscreenElement) {
                document.querySelector('.video-container').requestFullscreen();
                btn.style.background = 'var(--accent)';
                btn.style.color = 'var(--background)';
            } else {
                document.exitFullscreen();
                btn.style.background = '';
                btn.style.color = '';
            }
        }

        function updatePlayButton() {
            const btn = document.getElementById('playBtn');
            btn.innerHTML = video.paused 
                ? '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'
                : '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
        }

        function updateTimeDisplay() {
            if (!state.videoLoaded) return;
            const current = formatTime(video.currentTime);
            const duration = formatTime(video.duration);
            document.getElementById('timeDisplay').textContent = `${current} / ${duration}`;
            document.getElementById('seekProgress').style.width = ((video.currentTime / video.duration) * 100) + '%';
        }

        function formatTime(seconds) {
            const h = Math.floor(seconds / 3600);
            const m = Math.floor((seconds % 3600) / 60);
            const s = Math.floor(seconds % 60);
            return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        }

        function updateZoomUI() {
            const percent = Math.round(state.zoomLevel * 100);
            document.getElementById('zoomLevelDisplay').textContent = percent + '%';
            document.getElementById('zoomBadge').textContent = 'ZOOM ' + percent + '%';
            videoStage.style.transform = `translate(${state.zoomOffsetX}px, ${state.zoomOffsetY}px) scale(${state.zoomLevel})`;
            videoStage.classList.toggle('zoomed', state.zoomLevel > 1);
        }

        function clampPanOffsets() {
            if (state.zoomLevel <= 1) {
                state.zoomOffsetX = 0;
                state.zoomOffsetY = 0;
                return;
            }

            const container = document.querySelector('.video-container');
            const maxOffsetX = (container.clientWidth * (state.zoomLevel - 1)) / 2;
            const maxOffsetY = (container.clientHeight * (state.zoomLevel - 1)) / 2;
            state.zoomOffsetX = Math.max(-maxOffsetX, Math.min(maxOffsetX, state.zoomOffsetX));
            state.zoomOffsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY, state.zoomOffsetY));
        }

        function adjustZoom(delta) {
            const nextZoom = Math.max(state.zoomMin, Math.min(state.zoomMax, +(state.zoomLevel + delta).toFixed(2)));
            state.zoomLevel = nextZoom;
            clampPanOffsets();
            updateZoomUI();
        }

        function resetZoom(force = false) {
            if (!force && state.zoomLevel === 1 && state.zoomOffsetX === 0 && state.zoomOffsetY === 0) return;
            state.zoomLevel = 1;
            state.zoomOffsetX = 0;
            state.zoomOffsetY = 0;
            videoStage.classList.remove('dragging');
            updateZoomUI();
        }

        function startPan(e) {
            if (state.zoomLevel <= 1) return;
            state.isPanning = true;
            state.panStartX = e.clientX;
            state.panStartY = e.clientY;
            state.panOriginX = state.zoomOffsetX;
            state.panOriginY = state.zoomOffsetY;
            videoStage.classList.add('dragging');
        }

        function panVideo(e) {
            if (!state.isPanning) return;
            state.zoomOffsetX = state.panOriginX + (e.clientX - state.panStartX);
            state.zoomOffsetY = state.panOriginY + (e.clientY - state.panStartY);
            clampPanOffsets();
            updateZoomUI();
        }

        function stopPan() {
            state.isPanning = false;
            videoStage.classList.remove('dragging');
        }

        function applyEnhancements() {
            const b = document.getElementById('brightnessSlider').value;
            const c = document.getElementById('contrastSlider').value;
            const s = document.getElementById('saturationSlider').value;
            video.style.filter = `brightness(${100 + parseInt(b)}%) contrast(${100 + parseInt(c)}%) saturate(${100 + parseInt(s)}%)`;
            updateMonitoringHud({
                quality: `Manual ${100 + parseInt(b)}% / ${100 + parseInt(c)}% / ${100 + parseInt(s)}%`,
                motion: 'Seguimiento activo de escena',
                scene: state.currentVideoName || 'Video local'
            });
            if (state.videoLoaded && state.isPlaying) startEnhancementLoop();
        }

        function applyPreset(preset) {
            const presets = { day: {b:10,c:10,s:10}, night: {b:30,c:20,s:-20}, auto: {b:0,c:0,s:0} };
            const p = presets[preset];
            ['brightness', 'contrast', 'saturation'].forEach(prop => {
                document.getElementById(prop + 'Slider').value = p[prop.charAt(0)];
                document.getElementById(prop + 'Value').textContent = p[prop.charAt(0)];
            });
            applyEnhancements();
        }

        function ensureMonitoringHud() {
            if (state.monitoringHudReady) return;
            const overlay = document.querySelector('.video-overlay');
            if (!overlay) return;

            const hud = document.createElement('div');
            hud.id = 'monitoringHud';
            hud.style.cssText = `
                position:absolute;right:18px;bottom:84px;z-index:25;
                min-width:250px;padding:14px 16px;border-radius:14px;
                background:linear-gradient(180deg, rgba(8,18,30,0.88), rgba(7,12,22,0.72));
                border:1px solid rgba(0,240,255,0.35);box-shadow:0 0 22px rgba(0,240,255,0.16);
                backdrop-filter:blur(10px);font-family:'Share Tech Mono',monospace;color:#dffcff;
            `;
            hud.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <strong style="color:#7af7ff;font-size:12px;letter-spacing:1px;">MONITOREO AVANZADO</strong>
                    <span id="enhancementStatusBadge" style="padding:3px 8px;border-radius:999px;background:rgba(0,255,157,0.12);color:#00ff9d;font-size:11px;">AUTO</span>
                </div>
                <div style="display:flex;gap:8px;margin-bottom:10px;">
                    <button onclick="toggleForensicMode()" id="forensicModeBtn" style="flex:1;padding:7px 10px;border-radius:8px;border:1px solid rgba(255,184,0,0.4);background:rgba(255,184,0,0.1);color:#ffcf5a;font-size:11px;cursor:pointer;">MODO FORENSE</button>
                    <button onclick="exportEvidencePackage()" style="flex:1;padding:7px 10px;border-radius:8px;border:1px solid rgba(0,240,255,0.4);background:rgba(0,240,255,0.1);color:#7af7ff;font-size:11px;cursor:pointer;">EXPORTAR EVIDENCIA</button>
                </div>
                <div id="monitoringHudContent" style="display:grid;gap:6px;font-size:11px;color:#a9c8d6;">
                    <div>Calidad: inicializando...</div>
                    <div>Movimiento: analizando...</div>
                    <div>Escena: sin video</div>
                </div>
                <div id="timelineHud" style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(122,247,255,0.16);display:grid;gap:6px;">
                    <div style="color:#7af7ff;font-size:11px;">TIMELINE DE EVENTOS</div>
                    <div id="timelineHudContent" style="display:flex;gap:4px;align-items:flex-end;min-height:38px;"></div>
                </div>
            `;
            overlay.appendChild(hud);
            state.monitoringHudReady = true;
        }

        function updateMonitoringHud(summary = {}) {
            ensureMonitoringHud();
            const content = document.getElementById('monitoringHudContent');
            const badge = document.getElementById('enhancementStatusBadge');
            const forensicBtn = document.getElementById('forensicModeBtn');
            if (!content || !badge) return;

            const quality = summary.quality || 'Auto';
            const motion = summary.motion || 'Sin actividad';
            const scene = summary.scene || 'Esperando video';
            const profile = state.frameProfile || { brightness: 0, contrastBoost: 0, sharpness: 0 };
            badge.textContent = state.autoEnhance ? 'AUTO' : 'MANUAL';
            badge.style.color = state.forensicMode ? '#ffcf5a' : '#00ff9d';
            badge.style.background = state.forensicMode ? 'rgba(255,184,0,0.16)' : 'rgba(0,255,157,0.12)';
            if (forensicBtn) {
                forensicBtn.textContent = state.forensicMode ? 'FORENSE ACTIVO' : 'MODO FORENSE';
                forensicBtn.style.background = state.forensicMode ? 'rgba(255,184,0,0.22)' : 'rgba(255,184,0,0.1)';
            }
            content.innerHTML = `
                <div>Calidad: ${quality}</div>
                <div>Movimiento: ${motion}</div>
                <div>Escena: ${scene}</div>
                <div>Perfil: luz ${Math.round(profile.brightness)} | contraste +${Math.round(profile.contrastBoost)} | nitidez +${Math.round(profile.sharpness)}</div>
            `;
            updateTimelineHud();
        }

        function recordTimelineEvent(videoName, videoTime, type) {
            if (!videoName || !videoTime) return;
            if (!state.timelineByVideo[videoName]) state.timelineByVideo[videoName] = {};
            if (!state.timelineByVideo[videoName][videoTime]) {
                state.timelineByVideo[videoName][videoTime] = { total: 0, types: {} };
            }
            state.timelineByVideo[videoName][videoTime].total += 1;
            state.timelineByVideo[videoName][videoTime].types[type] = (state.timelineByVideo[videoName][videoTime].types[type] || 0) + 1;
        }

        function rebuildTimelineFromLogs() {
            state.timelineByVideo = {};
            Object.entries(state.logs || {}).forEach(([videoName, logs]) => {
                (logs || []).forEach((log) => {
                    recordTimelineEvent(videoName, log.videoTime, log.type);
                });
            });
        }

        function updateTimelineHud() {
            const timelineContainer = document.getElementById('timelineHudContent');
            if (!timelineContainer) return;
            const timeline = state.currentVideoName ? state.timelineByVideo[state.currentVideoName] : null;
            if (!timeline || Object.keys(timeline).length === 0) {
                timelineContainer.innerHTML = `<div style="color:#6e8794;font-size:10px;">Sin eventos en timeline</div>`;
                return;
            }

            const entries = Object.entries(timeline).sort((a, b) => a[0].localeCompare(b[0])).slice(-10);
            const maxTotal = Math.max(...entries.map(([, info]) => info.total), 1);
            timelineContainer.innerHTML = entries.map(([second, info]) => {
                const height = Math.max(8, Math.round((info.total / maxTotal) * 32));
                const title = `${second} | ${info.total} evento(s)`;
                return `<div title="${title}" style="display:grid;gap:4px;justify-items:center;">
                    <div style="width:12px;height:${height}px;border-radius:4px 4px 0 0;background:linear-gradient(180deg,#7af7ff,#00f0ff);box-shadow:0 0 10px rgba(0,240,255,0.35);"></div>
                    <div style="font-size:9px;color:#89a9b7;">${second.slice(-5)}</div>
                </div>`;
            }).join('');
        }

        function toggleForensicMode() {
            state.forensicMode = !state.forensicMode;
            showNotification(state.forensicMode ? 'Modo forense activado' : 'Modo forense desactivado', 'success');
            updateMonitoringHud({
                quality: state.forensicMode ? 'Forense nocturno activo' : 'Auto profesional',
                motion: 'Seguimiento activo de escena',
                scene: state.currentVideoName || 'Video local'
            });
            if (state.videoLoaded && state.isPlaying) startEnhancementLoop();
        }

        function exportEvidencePackage() {
            if (!state.currentVideoName) {
                showNotification('Carga un video antes de exportar evidencia', 'error');
                return;
            }

            const logs = state.logs[state.currentVideoName] || [];
            const captures = [
                ...(state.captures.faces || []).map((c) => ({ ...c, bucket: 'faces' })),
                ...(state.captures.plates || []).map((c) => ({ ...c, bucket: 'plates' })),
                ...(state.captures.vehicles || []).map((c) => ({ ...c, bucket: 'vehicles' })),
                ...(state.captures.persons || []).map((c) => ({ ...c, bucket: 'persons' }))
            ].filter((capture) => capture.videoName === state.currentVideoName || !capture.videoName);

            const generatedAt = new Date();
            const timeline = state.timelineByVideo[state.currentVideoName] || {};
            const html = `
                <!doctype html>
                <html lang="es">
                <head>
                    <meta charset="utf-8">
                    <title>Reporte de Evidencia - ${state.currentVideoName}</title>
                    <style>
                        body{font-family:Arial,sans-serif;background:#07111b;color:#e9f7ff;padding:24px}
                        h1,h2{margin:0 0 12px}
                        .card{background:#0d1a26;border:1px solid #17384a;border-radius:12px;padding:16px;margin-bottom:16px}
                        .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
                        .shot img{width:100%;border-radius:8px;border:1px solid #24526a}
                        table{width:100%;border-collapse:collapse}
                        th,td{padding:8px;border-bottom:1px solid #17384a;text-align:left;font-size:12px}
                    </style>
                </head>
                <body>
                    <h1>Reporte de Evidencia</h1>
                    <div class="card">
                        <p><strong>Video:</strong> ${state.currentVideoName}</p>
                        <p><strong>Generado:</strong> ${generatedAt.toLocaleString()} | ${generatedAt.toISOString()}</p>
                        <p><strong>Modo:</strong> ${state.forensicMode ? 'Forense nocturno' : 'Profesional auto'}</p>
                    </div>
                    <div class="card">
                        <h2>Timeline por segundo</h2>
                        <table>
                            <thead><tr><th>Segundo</th><th>Total</th><th>Detalle</th></tr></thead>
                            <tbody>
                                ${Object.entries(timeline).sort((a,b)=>a[0].localeCompare(b[0])).map(([second,info]) => `<tr><td>${second}</td><td>${info.total}</td><td>${Object.entries(info.types).map(([type,count]) => `${type}: ${count}`).join(', ')}</td></tr>`).join('') || '<tr><td colspan="3">Sin eventos</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                    <div class="card">
                        <h2>Registro exacto de eventos</h2>
                        <table>
                            <thead><tr><th>Hora exacta</th><th>Tiempo video</th><th>Tipo</th><th>Detalle</th><th>Confianza</th></tr></thead>
                            <tbody>
                                ${logs.map((log) => `<tr><td>${log.exactTimestamp || log.timestamp}</td><td>${log.videoTime}</td><td>${log.type}</td><td>${log.details}</td><td>${log.confidence}</td></tr>`).join('') || '<tr><td colspan="5">Sin registros</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                    <div class="card">
                        <h2>Capturas de evidencia</h2>
                        <div class="grid">
                            ${captures.map((capture) => `<div class="shot"><img src="${capture.imageData}"><p><strong>${capture.bucket}</strong></p><p>Tiempo video: ${capture.videoTime || 'N/D'}</p><p>Confianza: ${capture.confidence ? Math.round(capture.confidence * 100) + '%' : 'N/D'}</p></div>`).join('') || '<p>Sin capturas disponibles.</p>'}
                        </div>
                    </div>
                </body>
                </html>
            `;

            const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `evidencia_${state.currentVideoName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.html`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            showNotification('Reporte de evidencia exportado', 'success');
        }

        function ensureEnhancementCanvas() {
            if (state.enhancementCanvas) return state.enhancementCanvas;
            if (!videoStage) return null;

            const canvasEl = document.createElement('canvas');
            canvasEl.id = 'enhancementCanvas';
            canvasEl.style.cssText = `
                position:absolute;inset:0;width:100%;height:100%;z-index:1;
                pointer-events:none;mix-blend-mode:screen;opacity:0.96;
            `;
            videoStage.insertBefore(canvasEl, canvas);
            state.enhancementCanvas = canvasEl;
            state.enhancementCtx = canvasEl.getContext('2d', { willReadFrequently: true });
            video.style.opacity = '0.72';
            return canvasEl;
        }

        function syncEnhancementCanvasSize() {
            const enhancementCanvas = ensureEnhancementCanvas();
            if (!enhancementCanvas || !video.videoWidth || !video.videoHeight) return;
            if (enhancementCanvas.width !== video.videoWidth || enhancementCanvas.height !== video.videoHeight) {
                enhancementCanvas.width = video.videoWidth;
                enhancementCanvas.height = video.videoHeight;
            }
        }

        function analyzeVideoFrameProfile() {
            const enhancementCanvas = ensureEnhancementCanvas();
            if (!enhancementCanvas || !state.enhancementCtx || !video.videoWidth || !video.videoHeight) {
                return state.frameProfile;
            }

            const sampleWidth = 96;
            const sampleHeight = 54;
            const sampleCanvas = state.profileCanvas || document.createElement('canvas');
            sampleCanvas.width = sampleWidth;
            sampleCanvas.height = sampleHeight;
            state.profileCanvas = sampleCanvas;
            state.profileCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
            state.profileCtx.drawImage(video, 0, 0, sampleWidth, sampleHeight);
            const img = state.profileCtx.getImageData(0, 0, sampleWidth, sampleHeight).data;

            let total = 0;
            let min = 255;
            let max = 0;
            for (let i = 0; i < img.length; i += 4) {
                const luma = (img[i] * 0.299) + (img[i + 1] * 0.587) + (img[i + 2] * 0.114);
                total += luma;
                min = Math.min(min, luma);
                max = Math.max(max, luma);
            }

            const brightness = total / (img.length / 4);
            const contrastRange = max - min;
            const contrastBoost = Math.max(8, 40 - (contrastRange / 3));
            const sharpness = brightness < 92 ? 32 : brightness < 135 ? 20 : 10;
            state.frameProfile = { brightness, contrastBoost, sharpness };
            return state.frameProfile;
        }

        function renderEnhancedVideo() {
            if (!state.videoLoaded || !state.isPlaying || video.paused) {
                state.enhancementLoopActive = false;
                return;
            }

            const now = performance.now();
            if (now - state.lastEnhancementAt < state.enhancementIntervalMs) {
                requestAnimationFrame(renderEnhancedVideo);
                return;
            }
            state.lastEnhancementAt = now;

            const enhancementCanvas = ensureEnhancementCanvas();
            if (!enhancementCanvas || !state.enhancementCtx) {
                state.enhancementLoopActive = false;
                return;
            }

            syncEnhancementCanvasSize();
            const profile = analyzeVideoFrameProfile();
            const brightnessSlider = parseInt(document.getElementById('brightnessSlider')?.value || '0', 10);
            const contrastSlider = parseInt(document.getElementById('contrastSlider')?.value || '0', 10);
            const saturationSlider = parseInt(document.getElementById('saturationSlider')?.value || '0', 10);

            const autoBrightness = state.autoEnhance ? Math.max(0, Math.round((128 - profile.brightness) * 0.45)) : 0;
            const autoContrast = state.autoEnhance ? Math.round(profile.contrastBoost) : 0;
            const autoSaturation = state.autoEnhance ? (profile.brightness < 110 ? 10 : 0) : 0;

            const forensicBoost = state.forensicMode ? 24 : 0;
            const finalBrightness = 100 + brightnessSlider + autoBrightness + forensicBoost;
            const finalContrast = 100 + contrastSlider + autoContrast + (state.forensicMode ? 18 : 0);
            const finalSaturation = 100 + saturationSlider + autoSaturation + (state.forensicMode ? 6 : 0);

            const ectx = state.enhancementCtx;
            ectx.clearRect(0, 0, enhancementCanvas.width, enhancementCanvas.height);
            ectx.filter = `brightness(${finalBrightness}%) contrast(${finalContrast}%) saturate(${finalSaturation}%)`;
            ectx.drawImage(video, 0, 0, enhancementCanvas.width, enhancementCanvas.height);

            ectx.globalCompositeOperation = 'screen';
            ectx.globalAlpha = 0.22;
            ectx.filter = `contrast(${120 + autoContrast}%)`;
            ectx.drawImage(video, -1, 0, enhancementCanvas.width, enhancementCanvas.height);
            ectx.drawImage(video, 1, 0, enhancementCanvas.width, enhancementCanvas.height);
            ectx.drawImage(video, 0, -1, enhancementCanvas.width, enhancementCanvas.height);
            ectx.drawImage(video, 0, 1, enhancementCanvas.width, enhancementCanvas.height);
            ectx.globalAlpha = 1;
            ectx.globalCompositeOperation = 'source-over';
            ectx.filter = 'none';

            if (state.forensicMode) {
                ectx.save();
                ectx.strokeStyle = 'rgba(255, 207, 90, 0.55)';
                ectx.lineWidth = 1;
                for (let x = 0; x < enhancementCanvas.width; x += 48) {
                    ectx.beginPath();
                    ectx.moveTo(x, 0);
                    ectx.lineTo(x, enhancementCanvas.height);
                    ectx.stroke();
                }
                for (let y = 0; y < enhancementCanvas.height; y += 32) {
                    ectx.beginPath();
                    ectx.moveTo(0, y);
                    ectx.lineTo(enhancementCanvas.width, y);
                    ectx.stroke();
                }
                ectx.fillStyle = 'rgba(255, 207, 90, 0.12)';
                ectx.fillRect(0, enhancementCanvas.height - 28, enhancementCanvas.width, 28);
                ectx.fillStyle = '#ffcf5a';
                ectx.font = 'bold 14px Share Tech Mono';
                ectx.fillText(`FORENSE ${new Date().toLocaleTimeString()}`, 12, enhancementCanvas.height - 10);
                ectx.restore();
            }

            const qualityLabel = state.forensicMode
                ? 'Forense nocturna'
                : profile.brightness < 92 ? 'Nocturna reforzada' : profile.brightness < 135 ? 'Balanceada' : 'Diurna optimizada';
            updateMonitoringHud({
                quality: `${qualityLabel} | brillo ${finalBrightness}% | contraste ${finalContrast}%`,
                motion: 'Seguimiento activo de escena',
                scene: state.currentVideoName || 'Video local'
            });

            if (state.isPlaying && !video.paused) {
                requestAnimationFrame(renderEnhancedVideo);
            } else {
                state.enhancementLoopActive = false;
            }
        }

        function startEnhancementLoop() {
            if (state.enhancementLoopActive) return;
            state.enhancementLoopActive = true;
            requestAnimationFrame(renderEnhancedVideo);
        }

        function trackEntityMovement(kind, entityKey, bbox, confidence = 0.7, label = '') {
            if (!Array.isArray(bbox) || bbox.length < 4) return;
            const [x, y, w, h] = bbox;
            const key = `${kind}:${entityKey}`;
            const centerX = x + (w / 2);
            const centerY = y + (h / 2);
            const previous = state.entityMotionTracks[key];
            const now = Date.now();

            if (previous) {
                const dx = centerX - previous.centerX;
                const dy = centerY - previous.centerY;
                const distance = Math.hypot(dx, dy);
                const threshold = Math.max(14, Math.min(w, h) * 0.06);
                if (distance >= threshold && now - previous.lastLoggedAt >= 1400) {
                    const dirX = dx > 5 ? 'derecha' : dx < -5 ? 'izquierda' : '';
                    const dirY = dy > 5 ? 'abajo' : dy < -5 ? 'arriba' : '';
                    const direction = [dirY, dirX].filter(Boolean).join('-') || 'en escena';
                    addLog(kind, `Movimiento ${label || kind}: ${direction}`, confidence);
                    previous.lastLoggedAt = now;
                }
            }

            state.entityMotionTracks[key] = {
                centerX,
                centerY,
                lastLoggedAt: previous ? previous.lastLoggedAt : 0,
                updatedAt: now
            };
        }

        function drawTechBox(x, y, w, h, color, label) {
            if (w <= 0 || h <= 0) return;

            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = 2.5;
            ctx.shadowBlur = 16;
            ctx.shadowColor = color;
            ctx.strokeRect(x, y, w, h);

            const corner = Math.max(12, Math.min(w, h) * 0.18);
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(x, y + corner);
            ctx.lineTo(x, y);
            ctx.lineTo(x + corner, y);
            ctx.moveTo(x + w - corner, y);
            ctx.lineTo(x + w, y);
            ctx.lineTo(x + w, y + corner);
            ctx.moveTo(x + w, y + h - corner);
            ctx.lineTo(x + w, y + h);
            ctx.lineTo(x + w - corner, y + h);
            ctx.moveTo(x + corner, y + h);
            ctx.lineTo(x, y + h);
            ctx.lineTo(x, y + h - corner);
            ctx.stroke();

            if (label) {
                ctx.shadowBlur = 0;
                ctx.font = 'bold 13px Share Tech Mono';
                const textWidth = ctx.measureText(label).width + 18;
                const tagY = Math.max(0, y - 22);
                ctx.fillStyle = color;
                ctx.fillRect(x, tagY, textWidth, 18);
                ctx.fillStyle = '#08111f';
                ctx.fillText(label, x + 9, tagY + 13);
            }

            ctx.restore();
        }

        function ensureAnalysisCanvas() {
            if (!state.analysisCanvas) {
                state.analysisCanvas = document.createElement('canvas');
                state.analysisCanvas.width = 160;
                state.analysisCanvas.height = 90;
                state.analysisCtx = state.analysisCanvas.getContext('2d', { willReadFrequently: true });
            }
            return state.analysisCanvas;
        }

        function detectMotionRegions() {
            if (!state.videoLoaded || !video.videoWidth || !video.videoHeight) return [];

            ensureAnalysisCanvas();
            const motionCanvas = state.analysisCanvas;
            const motionCtx = state.analysisCtx;
            if (!motionCtx) return [];

            motionCtx.drawImage(video, 0, 0, motionCanvas.width, motionCanvas.height);
            const currentFrame = motionCtx.getImageData(0, 0, motionCanvas.width, motionCanvas.height);

            if (!state.previousMotionFrame) {
                state.previousMotionFrame = currentFrame;
                return [];
            }

            const cols = 16;
            const rows = 9;
            const cellW = Math.floor(motionCanvas.width / cols);
            const cellH = Math.floor(motionCanvas.height / rows);
            const activeCells = [];
            const previousData = state.previousMotionFrame.data;
            const currentData = currentFrame.data;

            for (let row = 0; row < rows; row++) {
                for (let col = 0; col < cols; col++) {
                    let energy = 0;
                    let samples = 0;

                    for (let y = row * cellH; y < Math.min((row + 1) * cellH, motionCanvas.height); y += 2) {
                        for (let x = col * cellW; x < Math.min((col + 1) * cellW, motionCanvas.width); x += 2) {
                            const i = (y * motionCanvas.width + x) * 4;
                            const diff =
                                Math.abs(currentData[i] - previousData[i]) +
                                Math.abs(currentData[i + 1] - previousData[i + 1]) +
                                Math.abs(currentData[i + 2] - previousData[i + 2]);
                            energy += diff;
                            samples++;
                        }
                    }

                    if (samples > 0 && (energy / samples) > 52) {
                        activeCells.push({ row, col });
                    }
                }
            }

            state.previousMotionFrame = currentFrame;

            if (activeCells.length === 0) return [];

            const visited = new Set();
            const groups = [];
            const keyFor = (r, c) => `${r}:${c}`;

            for (const cell of activeCells) {
                const startKey = keyFor(cell.row, cell.col);
                if (visited.has(startKey)) continue;

                const queue = [cell];
                visited.add(startKey);
                let minRow = cell.row;
                let maxRow = cell.row;
                let minCol = cell.col;
                let maxCol = cell.col;

                while (queue.length) {
                    const current = queue.shift();
                    const neighbors = [
                        { row: current.row - 1, col: current.col },
                        { row: current.row + 1, col: current.col },
                        { row: current.row, col: current.col - 1 },
                        { row: current.row, col: current.col + 1 }
                    ];

                    neighbors.forEach((neighbor) => {
                        const match = activeCells.find((item) => item.row === neighbor.row && item.col === neighbor.col);
                        const neighborKey = keyFor(neighbor.row, neighbor.col);
                        if (!match || visited.has(neighborKey)) return;
                        visited.add(neighborKey);
                        queue.push(match);
                        minRow = Math.min(minRow, match.row);
                        maxRow = Math.max(maxRow, match.row);
                        minCol = Math.min(minCol, match.col);
                        maxCol = Math.max(maxCol, match.col);
                    });
                }

                groups.push({ minRow, maxRow, minCol, maxCol });
            }

            return groups
                .map((group) => {
                    const x = (group.minCol * cellW / motionCanvas.width) * canvas.width;
                    const y = (group.minRow * cellH / motionCanvas.height) * canvas.height;
                    const w = (((group.maxCol - group.minCol) + 1) * cellW / motionCanvas.width) * canvas.width;
                    const h = (((group.maxRow - group.minRow) + 1) * cellH / motionCanvas.height) * canvas.height;
                    return { x, y, w, h };
                })
                .filter((box) => box.w >= 40 && box.h >= 30)
                .slice(0, 6);
        }

        async function detectFrame() {
            if (!state.isPlaying || video.paused) return;
            if (!state.faceDetection && !state.vehicleDetection && !state.plateDetection && !state.personDetection) return;
            if (state.detectionBusy) {
                if (state.isPlaying && !video.paused) requestAnimationFrame(detectFrame);
                return;
            }

            // Check if video has valid dimensions
            if (!video.videoWidth || !video.videoHeight || video.videoWidth === 0) {
                if (state.isPlaying && !video.paused) requestAnimationFrame(detectFrame);
                return;
            }

            const detectionNow = performance.now();
            if (detectionNow - state.lastDetectionAt < state.detectionIntervalMs) {
                if (state.isPlaying && !video.paused) requestAnimationFrame(detectFrame);
                return;
            }
            state.lastDetectionAt = detectionNow;
            state.detectionBusy = true;

            try {
                // Check canvas size
                if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                    canvas.width = video.videoWidth || 640;
                    canvas.height = video.videoHeight || 480;
                }
                
                ctx.clearRect(0, 0, canvas.width, canvas.height);

                const now = performance.now();
                state.frameCount++;
                if (now - state.lastFrameTime >= 1000) {
                    state.fps = state.frameCount;
                    state.frameCount = 0;
                    state.lastFrameTime = now;
                    const fpsEl = document.getElementById('fpsDisplay');
                    if (fpsEl) fpsEl.textContent = state.fps + ' FPS';
                }

                let faceCount = 0, vehicleCount = 0, plateCount = 0;
                let personCount = 0;
                let objectPredictions = [];

                if ((state.vehicleDetection || state.plateDetection || state.personDetection) && state.models.cocossd !== null) {
                    try {
                        objectPredictions = await state.models.cocossd.detect(video) || [];
                    } catch (e) {
                        console.error('Object detection error:', e);
                        objectPredictions = [];
                    }
                }

                objectPredictions.forEach((prediction) => {
                    if (!prediction || !prediction.bbox || !prediction.class) return;
                    const [x, y, w, h] = prediction.bbox;
                    if (prediction.class === 'person' && state.personDetection) {
                        drawTechBox(x, y, w, h, '#ff9500', `PERSONA ${Math.round((prediction.score || 0.5) * 100)}%`);
                        trackEntityMovement('person', `${Math.round(x)}-${Math.round(y)}-${Math.round(w)}`, prediction.bbox, prediction.score || 0.6, 'persona');
                    } else if (['car', 'truck', 'bus', 'motorcycle', 'bicycle'].includes(prediction.class) && state.vehicleDetection) {
                        drawTechBox(x, y, w, h, '#00f0ff', `${prediction.class.toUpperCase()} ${Math.round((prediction.score || 0.5) * 100)}%`);
                        trackEntityMovement('vehicle', `${prediction.class}-${Math.round(x)}-${Math.round(y)}`, prediction.bbox, prediction.score || 0.6, prediction.class);
                    }
                });

            // Face Detection
            if (state.faceDetection && state.models.blazeface !== null) {
                try {
                    // Check video is ready
                    if (video.readyState < 2) throw new Error('Video not ready');
                    
                    const predictions = await state.models.blazeface.estimateFaces(video, false);
                    faceCount = predictions ? predictions.length : 0;
                    
                    if (predictions && predictions.length > 0) {
                        predictions.forEach(p => {
                            if (!p || !p.topLeft || !p.bottomRight) return;
                            const [x, y] = p.topLeft;
                            const w = p.bottomRight[0] - x;
                            const h = p.bottomRight[1] - y;
                            
                            // Capture face image for comparison
                            const faceImg = captureRegion(x, y, w, h);
                            const conf = p.probability ? p.probability[0] : 0.5;
                            
                            // Skip person identification if faceImg is invalid
                            const personName = (faceImg && state.registeredPersons) ? identifyPerson(faceImg) : null;
                            
                            // Draw detection box
                            if (personName) {
                                drawTechBox(x, y, w, h, '#00ff9d', `ID ${personName} ${Math.round(conf * 100)}%`);
                                
                                trackEntityMovement('face', personName, [x, y, w, h], conf, `rostro ${personName}`);
                                addLog('person', `Persona reconocida: ${personName}`, conf);
                                playDetectionSound('person');
                            } else {
                                drawTechBox(x, y, w, h, '#ffb800', `ROSTRO ${Math.round(conf * 100)}%`);
                                trackEntityMovement('face', `${Math.round(x)}-${Math.round(y)}-${Math.round(w)}`, [x, y, w, h], conf, 'rostro');
                            }
                            
                            // Save capture
                            if (faceImg) {
                                addCapture('face', faceImg, conf, formatTime(video.currentTime));
                                state.lastDetections.faceImage = faceImg;
                            }
                            
                            // Prompt to register if in registration mode
                            if (state.registeringPerson && faceImg) {
                                registerCurrentPerson(faceImg);
                            }
                        });

                        const firstPrediction = predictions[0];
                        if (firstPrediction && firstPrediction.probability) {
                            const knownCount = countKnownFaces(predictions);
                            if (knownCount > 0) {
                                addLog('person', `${knownCount} persona(s) conocida(s)`, firstPrediction.probability[0]);
                            } else {
                                addLog('face', `${faceCount} rostro(s) desconocido(s)`, firstPrediction.probability[0]);
                            }
                        }
                    }
                } catch(e) { console.error(e); }
            }

            // Vehicle Detection with capture
            if (state.vehicleDetection && state.models.cocossd !== null) {
                try {
                    const vehicles = objectPredictions.filter(p => p && p.class && ['car','truck','bus','motorcycle','bicycle'].includes(p.class));
                    vehicleCount = vehicles.length;
                    
                    vehicles.forEach(p => {
                        if (!p || !p.bbox) return;
                        const [x, y, w, h] = p.bbox;
                        drawTechBox(x, y, w, h, '#00f0ff', `${p.class.toUpperCase()} ${Math.round((p.score || 0) * 100)}%`);
                    });

                    if (vehicleCount > 0 && vehicles[0] && vehicles[0].score !== undefined) {
                        addLog('vehicle', `${vehicleCount} vehículo(s)`, vehicles[0].score);
                        playDetectionSound('vehicle');
                    }
                } catch(e) { console.error(e); }
            }

            // Plate Detection (OCR)
            if (state.plateDetection && state.models.cocossd !== null) {
                try {
                    const vehicles = objectPredictions.filter(p => p && p.class && ['car','truck','bus'].includes(p.class));
                    const canRunPlateOcr = Date.now() - state.lastPlateOcrAt >= state.plateOcrIntervalMs;
                    if (canRunPlateOcr && vehicles.length > 0) {
                        state.lastPlateOcrAt = Date.now();
                    }
                    
                    for (const v of vehicles) {
                        if (!canRunPlateOcr) break;
                        if (!v || !v.bbox) continue;
                        const [x, y, w, h] = v.bbox;
                        
                        // Capturar región de placa (parte inferior del vehículo)
                        const plateY = y + h * 0.5;
                        const plateH = h * 0.25;
                        
                        // Dibujar región de placa
                        drawTechBox(x, plateY, w, plateH, '#ffb800', 'SCAN PLACA');
                        
                        try {
                            const plateCanvas = document.createElement('canvas');
                            plateCanvas.width = w;
                            plateCanvas.height = plateH;
                            const pctx = plateCanvas.getContext('2d');
                            pctx.drawImage(video, x, plateY, w, plateH, 0, 0, w, plateH);
                            
                            const plateDataUrl = plateCanvas.toDataURL('image/png');
                            
                            if (!window.Tesseract || typeof window.Tesseract.recognize !== 'function') continue;

                            const result = await window.Tesseract.recognize(plateDataUrl, 'eng', {
                                logger: () => {}
                            });
                            
                            const text = sanitizePlate(result.data.text).substring(0, 10);
                            if (text.length >= 4) {
                                plateCount++;
                                state.lastDetections.plate = text;
                                state.lastDetections.plateImage = plateDataUrl;
                                const registeredPlate = state.registeredPlates[text];
                                trackPlateMovement(text, v.bbox, registeredPlate ? 0.95 : 0.85);
                                drawTechBox(x, plateY, w, plateH, registeredPlate ? '#00ff9d' : '#ffb800', `PLACA ${text}`);
                                
                                // Capture plate image
                                addCapture('plate', plateDataUrl, 0.85, formatTime(video.currentTime));
                                
                                if (registeredPlate) {
                                    addLog('plate', `Placa registrada: ${text}${registeredPlate.ownerName ? ' - ' + registeredPlate.ownerName : ''}`, 0.95);
                                } else {
                                    addLog('plate', `Placa: ${text}`, 0.85);
                                }
                                playDetectionSound('plate');
                            }
                            break;
                        } catch(ocrError) {
                            // OCR failed, continue
                        }
                    }
                } catch(e) { console.error('Plate error:', e); }
            }

            // Person Detection using COCO-SSD (person class)
            if (state.personDetection && state.models.cocossd !== null) {
                try {
                    const persons = objectPredictions.filter(p => p && p.class === 'person');
                    personCount = persons.length;
                    
                    persons.forEach(p => {
                        if (!p || !p.bbox) return;
                        const [x, y, w, h] = p.bbox;
                        
                        // Capture person image
                        const personImg = captureRegion(x, y, w, h);
                        const personName = identifyPerson(personImg);
                        
                        if (personName) {
                            // Known person - green
                            drawTechBox(x, y, w, h, '#00ff9d', `PERSONA ${personName} ${Math.round((p.score || 0.5) * 100)}%`);
                            
                            if (personImg) {
                                addCapture('person', personImg, p.score || 0.5, formatTime(video.currentTime));
                            }
                            
                            addLog('person', `Persona: ${personName}`, p.score || 0.5);
                            playDetectionSound('person');
                        } else {
                            // Unknown person - orange
                            drawTechBox(x, y, w, h, '#ff9500', `PERSONA ${Math.round((p.score || 0.5) * 100)}%`);
                        }
                    });
                    
                    if (personCount > 0) {
                        state.lastDetections.lastPersonCount = personCount;
                    }
                } catch(e) { console.error('Person detection error:', e); }
            }

            const motionBoxes = detectMotionRegions();
            if (motionBoxes.length > 0 && faceCount === 0 && vehicleCount === 0 && plateCount === 0 && personCount === 0) {
                motionBoxes.forEach((box) => {
                    drawTechBox(box.x, box.y, box.w, box.h, '#7af7ff', 'MOVIMIENTO');
                });

                const motionNow = Date.now();
                if (motionNow - state.lastMotionLogAt > 1500) {
                    addLog('vehicle', `${motionBoxes.length} zona(s) con movimiento`, 0.6);
                    state.lastMotionLogAt = motionNow;
                }
            }

            // Track unique faces for person identification
            if (state.faceDetection && faceCount > 0) {
                state.lastDetections.lastFaceCount = faceCount;
                state.lastDetections.lastFaceTime = Date.now();
            }

            document.getElementById('faceCount').textContent = faceCount;
            document.getElementById('vehicleCount').textContent = vehicleCount;
            document.getElementById('plateCount').textContent = plateCount;
            document.getElementById('personCount').textContent = personCount;
            
            // Calculate percentages
            const total = faceCount + vehicleCount + plateCount + personCount;
            document.getElementById('totalCount').textContent = total;
            
            const facePercent = total > 0 ? Math.round((faceCount / total) * 100) : 0;
            const vehiclePercent = total > 0 ? Math.round((vehicleCount / total) * 100) : 0;
            const platePercent = total > 0 ? Math.round((plateCount / total) * 100) : 0;
            const personPercent = total > 0 ? Math.round((personCount / total) * 100) : 0;
            
            document.getElementById('facePercent').textContent = facePercent + '%';
            document.getElementById('vehiclePercent').textContent = vehiclePercent + '%';
            document.getElementById('platePercent').textContent = platePercent + '%';
            document.getElementById('personPercent').textContent = personPercent + '%';
            document.getElementById('totalPercent').textContent = total > 0 ? '100%' : '0%';

                updateMonitoringHud({
                    quality: state.autoEnhance
                        ? `Auto profesional | FPS ${state.fps}`
                        : `Manual profesional | FPS ${state.fps}`,
                    motion: `Rostros ${faceCount} | Personas ${personCount} | Vehiculos ${vehicleCount} | Placas ${plateCount}`,
                    scene: state.currentVideoName || 'Video local'
                });
            } finally {
                state.detectionBusy = false;
            }

            if (state.isPlaying && !video.paused) requestAnimationFrame(detectFrame);
        }

        function addLog(type, details, confidence) {
            if (!state.currentVideoName) return;
            const dedupeKey = `${type}|${details}`;
            const now = Date.now();
            state.lastLogTimes = state.lastLogTimes || {};
            if (state.lastLogTimes[dedupeKey] && now - state.lastLogTimes[dedupeKey] < 1500) {
                return;
            }
            state.lastLogTimes[dedupeKey] = now;
            
            const log = {
                id: state.logId++,
                timestamp: new Date().toLocaleTimeString(),
                exactTimestamp: new Date().toISOString(),
                videoTime: formatTime(video.currentTime),
                videoName: state.currentVideoName,
                type: type,
                details: details,
                confidence: Math.round(confidence * 100) + '%'
            };

            recordTimelineEvent(log.videoName, log.videoTime, log.type);
            
            if (!state.logs[state.currentVideoName]) state.logs[state.currentVideoName] = [];
            state.logs[state.currentVideoName].unshift(log);
            if (state.logs[state.currentVideoName].length > 100) state.logs[state.currentVideoName].pop();
            
            saveLogsToStorage();
            if (state.db || state.dbInitPromise) {
                saveLogToDB(log).catch((e) => console.error('Save log to DB error:', e));
            }
            renderLogs();
        }

        function renderLogs() {
            const tbody = document.getElementById('logTableBody');
            const filter = document.getElementById('logFilter').value;
            const search = document.getElementById('logSearch').value.toLowerCase();
            
            let logs = state.currentVideoName && state.logs[state.currentVideoName] ? state.logs[state.currentVideoName] : [];
            
            if (filter !== 'all') logs = logs.filter(l => l.type === filter);
            if (search) logs = logs.filter(l => l.details.toLowerCase().includes(search) || l.type.toLowerCase().includes(search));
            
            if (logs.length === 0) {
                tbody.innerHTML = `<tr><td colspan="4" class="log-empty">${state.currentVideoName ? 'Sin detecciones' : 'Carga un video'}</td></tr>`;
                return;
            }
            
            tbody.innerHTML = logs.map(log => `
                <tr>
                    <td>${log.videoTime}</td>
                    <td><span class="log-type ${log.type}">${log.type}</span></td>
                    <td>${log.details}</td>
                    <td>${log.confidence}</td>
                </tr>
            `).join('');
        }

        function clearLogs() {
            if (state.currentVideoName && state.logs[state.currentVideoName]) {
                state.logs[state.currentVideoName] = [];
                saveLogsToStorage();
                renderLogs();
                showNotification('Registros eliminados', 'success');
            }
        }

        function saveLogsToStorage() {
            localStorage.setItem('provielogs', JSON.stringify(state.logs));
        }

        function loadLogsFromStorage() {
            const saved = localStorage.getItem('provielogs');
            if (saved) {
                state.logs = JSON.parse(saved);
                rebuildTimelineFromLogs();
                let maxId = 1;
                Object.values(state.logs).forEach(vl => {
                    if (Array.isArray(vl)) vl.forEach(l => { if (l.id > maxId) maxId = l.id; });
                });
                state.logId = maxId + 1;
            }
        }

        function generatePDFReport() {
            if (!state.currentVideoName || !state.logs[state.currentVideoName] || state.logs[state.currentVideoName].length === 0) {
                showNotification('No hay datos para reporte', 'error');
                return;
            }

            const { jsPDF } = window.jspdf;
            const doc = new jsPDF();
            
            const videoName = state.currentVideoName.replace('.mp4', '');
            const reportLogs = state.logs[state.currentVideoName];
            
            // Header
            doc.setFillColor(0, 240, 255);
            doc.rect(0, 0, 210, 35, 'F');
            doc.setTextColor(10, 15, 26);
            doc.setFontSize(24);
            doc.text('PROVIEW MAX', 15, 22);
            doc.setFontSize(10);
            doc.text('REPORTE DE DETECCIÓN', 15, 30);
            
            // Video info
            doc.setTextColor(80, 80, 80);
            doc.setFontSize(10);
            doc.text(`Video: ${videoName}`, 15, 45);
            doc.text(`Fecha: ${new Date().toLocaleString()}`, 15, 52);
            
            // Stats
            const pdfFaceCount = reportLogs ? reportLogs.filter(l => l.type === 'face').length : 0;
            const pdfPlateCount = reportLogs ? reportLogs.filter(l => l.type === 'plate').length : 0;
            const pdfVehicleCount = reportLogs ? reportLogs.filter(l => l.type === 'vehicle').length : 0;
            
            doc.setFillColor(0, 255, 157);
            doc.rect(15, 60, 50, 25, 'F');
            doc.setTextColor(10, 15, 26);
            doc.setFontSize(18);
            doc.text(pdfFaceCount.toString(), 25, 77);
            doc.setFontSize(8);
            doc.text('ROSTROS', 25, 85);
            
            doc.setFillColor(255, 184, 0);
            doc.rect(75, 60, 50, 25, 'F');
            doc.setTextColor(10, 15, 26);
            doc.setFontSize(18);
            doc.text(pdfPlateCount.toString(), 85, 77);
            doc.setFontSize(8);
            doc.text('PLACAS', 85, 85);
            
            doc.setFillColor(0, 240, 255);
            doc.rect(135, 60, 50, 25, 'F');
            doc.setTextColor(10, 15, 26);
            doc.setFontSize(18);
            doc.text(pdfVehicleCount.toString(), 145, 77);
            doc.setFontSize(8);
            doc.text('VEHÍCULOS', 140, 85);
            
            // Table header
            let y = 100;
            doc.setFillColor(240, 240, 240);
            doc.rect(15, y, 180, 10, 'F');
            doc.setTextColor(100, 100, 100);
            doc.setFontSize(9);
            doc.text('TIEMPO', 18, y + 7);
            doc.text('TIPO', 60, y + 7);
            doc.text('DETALLES', 90, y + 7);
            doc.text('CONFIANZA', 165, y + 7);
            
            // Table rows
            y += 15;
            doc.setTextColor(60, 60, 60);
            const logsToExport = reportLogs ? reportLogs.slice(0, 50) : [];
            logsToExport.forEach((logItem, i) => {
                if (y > 270) { doc.addPage(); y = 20; }
                if (i % 2 === 0) {
                    doc.setFillColor(248, 248, 248);
                    doc.rect(15, y - 5, 180, 10, 'F');
                }
                if (logItem && logItem.videoTime) {
                    doc.text(logItem.videoTime, 18, y);
                }
                if (logItem && logItem.type) {
                    doc.text(logItem.type.toUpperCase(), 60, y);
                }
                if (logItem && logItem.details) {
                    doc.text(logItem.details.substring(0, 30), 90, y);
                }
                if (logItem && logItem.confidence) {
                    doc.text(logItem.confidence, 165, y);
                }
                y += 10;
            });
            
            // Footer
            doc.setFontSize(8);
            doc.setTextColor(150, 150, 150);
            doc.text('Generado por ProView MAX - Sistema de Monitoreo Profesional', 15, 290);
            
            doc.save(`reporte_${videoName}_${new Date().toISOString().split('T')[0]}.pdf`);
            showNotification('Reporte PDF generado', 'success');
        }

        function exportCSV() {
            const logs = state.currentVideoName && state.logs[state.currentVideoName] ? state.logs[state.currentVideoName] : [];
            
            if (logs.length === 0) {
                showNotification('No hay registros', 'error');
                return;
            }

            const videoName = state.currentVideoName.replace('.mp4', '').replace(/[^a-zA-Z0-9]/g, '_');
            const headers = ['Tiempo', 'Tipo', 'Detalles', 'Confianza'];
            const rows = logs.map(l => [l.videoTime, l.type, l.details, l.confidence]);
            const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
            
            const blob = new Blob([csv], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `registros_${videoName}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            
            showNotification('CSV exportado', 'success');
        }

        function showNotification(message, type = 'success') {
            const n = document.getElementById('notification');
            n.textContent = message;
            n.className = `notification ${type} show`;
            setTimeout(() => n.classList.remove('show'), 3000);
        }

        function closeAllModals() {
            document.querySelectorAll('[data-modal="true"]').forEach(m => m.remove());
        }

        // Sound alert function for known person detection
        function playDetectionSound(type) {
            if (!state.soundEnabled) return;
            try {
                const audioContext = new (window.AudioContext || window.webkitAudioContext)();
                const oscillator = audioContext.createOscillator();
                const gainNode = audioContext.createGain();
                
                oscillator.connect(gainNode);
                gainNode.connect(audioContext.destination);
                
                if (type === 'person') {
                    // Person detected - longer beep
                    oscillator.frequency.value = 800;
                    oscillator.type = 'sine';
                    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
                    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
                    oscillator.start(audioContext.currentTime);
                    oscillator.stop(audioContext.currentTime + 0.5);
                } else if (type === 'vehicle') {
                    // Vehicle detected - double beep
                    oscillator.frequency.value = 600;
                    oscillator.type = 'square';
                    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
                    gainNode.gain.setValueAtTime(0, audioContext.currentTime + 0.1);
                    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime + 0.2);
                    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.4);
                    oscillator.start(audioContext.currentTime);
                    oscillator.stop(audioContext.currentTime + 0.4);
                } else if (type === 'plate') {
                    // Plate detected - high beep
                    oscillator.frequency.value = 1200;
                    oscillator.type = 'sine';
                    gainNode.gain.setValueAtTime(0.25, audioContext.currentTime);
                    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
                    oscillator.start(audioContext.currentTime);
                    oscillator.stop(audioContext.currentTime + 0.3);
                }
            } catch(e) {
                console.log('Audio not available');
            }
        }

        function captureRegion(x, y, w, h) {
            try {
                // Validate inputs
                if (!video || !video.videoWidth || !video.videoHeight) return null;
                if (w <= 0 || h <= 0 || x < 0 || y < 0) return null;
                
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = Math.min(w, 500);
                tempCanvas.height = Math.min(h, 500);
                const tempCtx = tempCanvas.getContext('2d');
                
                // Check video is ready
                if (video.readyState < 2) return null;
                
                tempCtx.drawImage(video, x, y, w, h, 0, 0, tempCanvas.width, tempCanvas.height);
                return tempCanvas.toDataURL('image/png');
            } catch(e) {
                return null;
            }
        }

        function normalizeCaptureType(type) {
            const normalized = String(type || '').toLowerCase();
            const aliases = {
                face: 'face',
                faces: 'face',
                plate: 'plate',
                plates: 'plate',
                vehicle: 'vehicle',
                vehicles: 'vehicle',
                person: 'person',
                persons: 'person'
            };
            return aliases[normalized] || normalized;
        }

        function getCaptureBucket(type) {
            const buckets = {
                face: 'faces',
                plate: 'plates',
                vehicle: 'vehicles',
                person: 'persons'
            };
            return buckets[normalizeCaptureType(type)] || type;
        }

        async function syncCapturesToDB() {
            if (!state.db && !state.dbInitPromise) return;
            try {
                await ensureDatabase();
                await dbClear('captures');
                const captureTypes = ['faces', 'plates', 'vehicles', 'persons'];
                for (const bucket of captureTypes) {
                    const items = state.captures[bucket] || [];
                    for (const cap of items) {
                        await dbAdd('captures', {
                            type: normalizeCaptureType(cap.type || bucket),
                            image: cap.image,
                            confidence: cap.confidence,
                            videoTime: cap.videoTime,
                            timestamp: cap.timestamp,
                            videoName: cap.videoName
                        });
                    }
                }
            } catch (e) {
                console.error('Sync captures error:', e);
            }
        }

        async function syncPersonsToDB() {
            if (!state.db && !state.dbInitPromise) return;
            try {
                await ensureDatabase();
                await dbClear('persons');
                for (const [name, person] of Object.entries(state.registeredPersons)) {
                    await dbAdd('persons', {
                        name: name,
                        image: person.image,
                        registeredAt: person.registeredAt,
                        detectionCount: person.detectionCount || 0
                    });
                }
            } catch (e) {
                console.error('Sync persons error:', e);
            }
        }

        function addCapture(type, imageData, confidence, videoTime) {
            if (!imageData) return;
            const normalizedType = normalizeCaptureType(type);
            const bucket = getCaptureBucket(normalizedType);
            if (!state.captures[bucket]) return;
            const now = Date.now();
            state.lastCaptureTimes = state.lastCaptureTimes || {};
            if (state.lastCaptureTimes[normalizedType] && now - state.lastCaptureTimes[normalizedType] < 2000) {
                return;
            }
            state.lastCaptureTimes[normalizedType] = now;
            
            const capture = {
                id: state.captureId++,
                type: normalizedType,
                image: imageData,
                confidence: Math.round(confidence * 100) + '%',
                videoTime: videoTime,
                timestamp: new Date().toLocaleString(),
                videoName: state.currentVideoName
            };
            
            state.captures[bucket].unshift(capture);
            if (state.captures[bucket].length > 50) {
                state.captures[bucket].pop();
            }
            
            saveCapturesToStorage();
        }

        function saveCapturesToStorage() {
            try {
                localStorage.setItem('proview_captures', JSON.stringify(state.captures));
                clearTimeout(state.captureSyncTimer);
                state.captureSyncTimer = setTimeout(() => {
                    syncCapturesToDB();
                }, 800);
            } catch(e) { console.error('Save captures error:', e); }
        }

        function loadCapturesFromStorage() {
            try {
                if (state.db) {
                    loadCapturesFromDB().catch((e) => console.error('Load captures from DB error:', e));
                }
                const saved = localStorage.getItem('proview_captures');
                if (saved && Object.keys(state.captures).every(k => state.captures[k].length === 0)) {
                    const parsed = JSON.parse(saved);
                    state.captures = {
                        faces: parsed?.faces || [],
                        plates: parsed?.plates || [],
                        vehicles: parsed?.vehicles || [],
                        persons: parsed?.persons || []
                    };
                }
                if (!state.captures.faces) state.captures.faces = [];
                if (!state.captures.plates) state.captures.plates = [];
                if (!state.captures.vehicles) state.captures.vehicles = [];
                if (!state.captures.persons) state.captures.persons = [];
            } catch(e) { console.error('Load captures error:', e); }
        }

        function viewCaptures(type) {
            const normalizedType = normalizeCaptureType(type);
            const bucket = getCaptureBucket(normalizedType);
            const captures = state.captures[bucket];
            if (!captures || captures.length === 0) {
                showNotification(`No hay capturas de ${normalizedType}`, 'error');
                return;
            }
            
            let html = `<div data-modal="true" style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.95);z-index:9999;overflow-y:auto;padding:20px;">
                <h2 style="color:#00f0ff;text-align:center;margin-bottom:20px;">CAPTURAS - ${type.toUpperCase()}</h2>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:15px;">`;
            
            captures.forEach((cap, i) => {
                html += `<div style="background:#1a2332;border:1px solid #00f0ff;padding:10px;border-radius:8px;">
                    <img src="${cap.image}" style="width:100%;height:150px;object-fit:cover;border-radius:4px;">
                    <p style="color:#8892a0;font-size:12px;margin-top:8px;">
                        <strong>${cap.type.toUpperCase()}</strong> #${cap.id}<br>
                        Tiempo: ${cap.videoTime}<br>
                        Confianza: ${cap.confidence}<br>
                        ${cap.timestamp}
                    </p>
                </div>`;
            });
            
            html += `</div>
                <button onclick="closeAllModals()" style="position:fixed;top:20px;right:20px;padding:10px 20px;background:#ff3366;color:white;border:none;border-radius:5px;cursor:pointer;">CERRAR</button>
                <button onclick="downloadAllCaptures('${type}')" style="position:fixed;top:20px;right:120px;padding:10px 20px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:5px;cursor:pointer;">DESCARGAR TODO</button>
            </div>`;
            
            document.body.insertAdjacentHTML('beforeend', html);
        }

        function downloadCapture(capture) {
            const link = document.createElement('a');
            link.download = `capture_${capture.type}_${capture.id}_${capture.videoTime.replace(/:/g, '-')}.png`;
            link.href = capture.image;
            link.click();
        }

        function downloadAllCaptures(type) {
            const captures = state.captures[getCaptureBucket(type)];
            if (!captures || captures.length === 0) return;
            
            captures.forEach((cap, i) => {
                setTimeout(() => {
                    downloadCapture(cap);
                }, i * 500);
            });
            
            showNotification(`${captures.length} capturas descargadas`, 'success');
        }

        function clearCaptures(type) {
            const normalizedType = normalizeCaptureType(type);
            const bucket = getCaptureBucket(normalizedType);
            if (confirm(`¿Eliminar todas las capturas de ${normalizedType}?`)) {
                state.captures[bucket] = [];
                saveCapturesToStorage();
                showNotification(`Capturas de ${normalizedType} eliminadas`, 'success');
            }
        }

        loadCapturesFromStorage();

        function sanitizePlate(value) {
            return (value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
        }

        function resetPlateMotionTracking() {
            state.plateMotionTracks = {};
        }

        function trackPlateMovement(plateNumber, bbox, confidence = 0.85) {
            const normalizedPlate = sanitizePlate(plateNumber);
            if (!normalizedPlate || !Array.isArray(bbox) || bbox.length < 4) return;

            const [x, y, w, h] = bbox;
            const centerX = x + (w / 2);
            const centerY = y + (h / 2);
            const threshold = Math.max(state.plateMotionMinDistance, Math.min(w, h) * 0.08);
            const now = Date.now();
            const previousTrack = state.plateMotionTracks[normalizedPlate];

            if (previousTrack) {
                const deltaX = centerX - previousTrack.centerX;
                const deltaY = centerY - previousTrack.centerY;
                const distance = Math.hypot(deltaX, deltaY);

                if (distance >= threshold && now - previousTrack.lastLoggedAt >= state.plateMotionLogCooldownMs) {
                    const directionX = deltaX > 6 ? 'derecha' : deltaX < -6 ? 'izquierda' : '';
                    const directionY = deltaY > 6 ? 'abajo' : deltaY < -6 ? 'arriba' : '';
                    const direction = [directionY, directionX].filter(Boolean).join('-') || 'en escena';
                    const registeredPlate = state.registeredPlates[normalizedPlate];
                    const ownerSuffix = registeredPlate && registeredPlate.ownerName ? ` (${registeredPlate.ownerName})` : '';

                    addLog('plate', `Movimiento detectado: ${normalizedPlate}${ownerSuffix} hacia ${direction}`, confidence);
                    previousTrack.lastLoggedAt = now;
                }
            }

            state.plateMotionTracks[normalizedPlate] = {
                centerX,
                centerY,
                width: w,
                height: h,
                lastSeenAt: now,
                lastLoggedAt: previousTrack ? previousTrack.lastLoggedAt : 0
            };
        }

        function registerDetectedPlate(plateNumber, metadata = {}) {
            const normalizedPlate = sanitizePlate(plateNumber);
            if (!normalizedPlate) {
                showNotification('No hay una placa valida para registrar', 'error');
                return false;
            }

            state.registeredPlates[normalizedPlate] = {
                ownerName: metadata.ownerName || '',
                vehicleType: metadata.vehicleType || '',
                notes: metadata.notes || '',
                image: metadata.image || state.lastDetections.plateImage || '',
                registeredAt: metadata.registeredAt || new Date().toISOString()
            };

            saveRegisteredPlatesToStorage();
            showNotification(`Placa registrada: ${normalizedPlate}`, 'success');
            return true;
        }

        function saveRegisteredPlatesToStorage() {
            try {
                localStorage.setItem('proview_registered_plates', JSON.stringify(state.registeredPlates));
                clearTimeout(state.plateRegistrySyncTimer);
                state.plateRegistrySyncTimer = setTimeout(async () => {
                    try {
                        await dbClear('platesRegistry');
                        for (const [plateNumber, plateInfo] of Object.entries(state.registeredPlates)) {
                            await savePlateToDB({ plateNumber, ...plateInfo });
                        }
                    } catch (e) {
                        console.error('Save registered plates error:', e);
                    }
                }, 250);
            } catch (e) {
                console.error('saveRegisteredPlatesToStorage error:', e);
            }
        }

        function loadRegisteredPlatesFromStorage() {
            try {
                const saved = localStorage.getItem('proview_registered_plates');
                if (saved && Object.keys(state.registeredPlates).length === 0) {
                    state.registeredPlates = JSON.parse(saved) || {};
                }
            } catch (e) {
                console.error('loadRegisteredPlatesFromStorage error:', e);
            }
        }

        // Person Identification Functions
        function identifyPerson(faceImage) {
            if (!faceImage || !state.registeredPersons) return null;
            
            // Compare with registered persons using simple image comparison
            const registeredNames = Object.keys(state.registeredPersons);
            for (const name of registeredNames) {
                const registered = state.registeredPersons[name];
                if (registered && registered.image) {
                    // Simple similarity check based on image size comparison
                    if (compareImages(faceImage, registered.image)) {
                        return name;
                    }
                }
            }
            return null;
        }

        function compareImages(img1, img2) {
            if (!img1 || !img2) return false;
            // Simple hash comparison - compare first 100 chars
            return img1.substring(0, 100) === img2.substring(0, 100);
        }

        function countKnownFaces(predictions) {
            let known = 0;
            if (!predictions || predictions.length === 0) return 0;
            
            for (const p of predictions) {
                if (!p || !p.topLeft || !p.bottomRight) continue;
                const [x, y] = p.topLeft;
                const w = p.bottomRight[0] - x;
                const h = p.bottomRight[1] - y;
                const faceImg = captureRegion(x, y, w, h);
                if (identifyPerson(faceImg)) {
                    known++;
                }
            }
            return known;
        }

        function registerCurrentPerson(faceImage) {
            if (!state.registeringPerson || !faceImage) {
                if (!state.lastDetections.faceImage) {
                    showNotification('No hay rostro detectado', 'error');
                    return;
                }
                faceImage = state.lastDetections.faceImage;
            }
            
            state.registeredPersons[state.registeringPerson] = {
                image: faceImage,
                registeredAt: new Date().toISOString(),
                detectionCount: 0
            };
            
            savePersonsToStorage();
            showNotification(`Persona registrada: ${state.registeringPerson}`, 'success');
            state.registeringPerson = null;
        }

        function savePersonsToStorage() {
            try {
                localStorage.setItem('proview_persons', JSON.stringify(state.registeredPersons));
                clearTimeout(state.personSyncTimer);
                state.personSyncTimer = setTimeout(() => {
                    syncPersonsToDB();
                }, 200);
            } catch(e) { console.error('Save persons error:', e); }
        }

        function loadPersonsFromStorage() {
            try {
                if (state.db) {
                    loadPersonsFromDB().catch((e) => console.error('Load persons from DB error:', e));
                }
                const saved = localStorage.getItem('proview_persons');
                if (saved && Object.keys(state.registeredPersons).length === 0) {
                    state.registeredPersons = JSON.parse(saved);
                }
            } catch(e) { console.error('Load persons error:', e); }
        }

        function viewRegisteredPersons() {
            const persons = Object.keys(state.registeredPersons);
            if (persons.length === 0) {
                showNotification('No hay personas registradas. Usa "Registrar Persona" para agregar.', 'error');
                return;
            }
            
            const itemsPerPage = 9;
            const totalPages = Math.ceil(persons.length / itemsPerPage);
            let currentPage = 1;

            function renderPersonsPage(pageNum) {
                const start = (pageNum - 1) * itemsPerPage;
                const end = start + itemsPerPage;
                const pagePersons = persons.slice(start, end);
                
                let html = `<div data-modal="true" style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.95);z-index:9999;overflow-y:auto;padding:20px;font-family:'Share Tech Mono',monospace;">
                    <h2 style="color:#00f0ff;text-align:center;margin-bottom:10px;margin-top:0;">PERSONAS REGISTRADAS</h2>
                    <p style="color:#8892a0;text-align:center;font-size:11px;margin-bottom:20px;">Total: ${persons.length} | Página ${pageNum}/${totalPages}</p>
                    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:15px;margin-bottom:30px;">`;
                
                pagePersons.forEach((p) => {
                    const person = state.registeredPersons[p];
                    if (!person) return;
                    
                    const safeId = p.replace(/\s/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
                    const displayName = p.replace(/</g, '&lt;').replace(/>/g, '&gt;').substring(0, 30);
                    let regDate = 'N/D';
                    try {
                        if (person.registeredAt) {
                            regDate = new Date(person.registeredAt).toLocaleDateString();
                        }
                    } catch(e) { regDate = 'N/D'; }
                    
                    const encodedName = btoa(encodeURIComponent(p));
                    
                    html += `<div style="background:#1a2332;border:2px solid #00ff9d;padding:15px;border-radius:10px;text-align:center;">
                        <img src="${person.image}" style="width:120px;height:120px;object-fit:cover;border-radius:50%;border:3px solid #00ff9d;" alt="${displayName}">
                        <h3 style="color:#00ff9d;margin:12px 0 5px;font-size:14px;word-break:break-word;overflow:hidden;text-overflow:ellipsis;">${displayName}</h3>
                        <p style="color:#8892a0;font-size:11px;">Registrado: ${regDate}</p>
                        <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap;">
                            <button onclick="editPersonFast('${encodedName}')" style="flex:1;min-width:60px;padding:8px 10px;background:#ffb800;color:#0a0f1a;border:none;border-radius:5px;cursor:pointer;font-size:11px;font-weight:bold;">EDITAR</button>
                            <button onclick="deletePersonFast('${encodedName}')" style="flex:1;min-width:60px;padding:8px 10px;background:#ff3366;color:white;border:none;border-radius:5px;cursor:pointer;font-size:11px;font-weight:bold;">ELIMINAR</button>
                        </div>
                    </div>`;
                });
                
                html += `</div>
                    <div style="display:flex;gap:10px;justify-content:center;align-items:center;margin-bottom:10px;flex-wrap:wrap;">
                        ${pageNum > 1 ? `<button onclick="window.renderPersonsPageNav(${pageNum - 1})" style="padding:8px 14px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:6px;cursor:pointer;font-size:11px;font-weight:bold;">← ANTERIOR</button>` : ''}
                        <span style="color:#8892a0;font-size:12px;">Página ${pageNum} de ${totalPages}</span>
                        ${pageNum < totalPages ? `<button onclick="window.renderPersonsPageNav(${pageNum + 1})" style="padding:8px 14px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:6px;cursor:pointer;font-size:11px;font-weight:bold;">SIGUIENTE →</button>` : ''}
                    </div>
                    <button onclick="closeAllModals()" style="position:fixed;top:20px;right:20px;padding:10px 20px;background:#ff3366;color:white;border:none;border-radius:5px;cursor:pointer;">CERRAR</button>
                    <button onclick="addNewPerson()" style="position:fixed;top:20px;left:20px;padding:10px 14px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:5px;cursor:pointer;font-weight:bold;font-size:12px;">+ NUEVA</button>
                </div>`;
                
                document.body.insertAdjacentHTML('beforeend', html);
            }

            window.renderPersonsPageNav = function(pageNum) {
                closeAllModals();
                if (pageNum >= 1 && pageNum <= totalPages) {
                    renderPersonsPage(pageNum);
                }
            };

            renderPersonsPage(currentPage);
        }

        function addNewPerson() {
            closeAllModals();
            openRegisterDialog();
        }

        function editPerson(oldName) {
            const nameId = 'input_' + oldName.replace(/\s/g, '_');
            const nameDisplayId = 'name_' + oldName.replace(/\s/g, '_');
            const input = document.getElementById(nameId);
            const display = document.getElementById(nameDisplayId);
            
            if (input.style.display === 'none') {
                input.style.display = 'block';
                display.style.display = 'none';
                input.focus();
            } else {
                const newName = input.value.trim();
                if (newName && newName !== oldName) {
                    // Update person with new name
                    state.registeredPersons[newName] = state.registeredPersons[oldName];
                    delete state.registeredPersons[oldName];
                    savePersonsToStorage();
                    showNotification(`Persona actualizada: ${newName}`, 'success');
                }
                closeAllModals();
                setTimeout(() => viewRegisteredPersons(), 50);
            }
        }

        function deletePerson(encodedName) {
            const name = decodeURIComponent(atob(encodedName));
            if (confirm(`¿Eliminar a ${name}?`)) {
                delete state.registeredPersons[name];
                savePersonsToStorage();
                closeAllModals();
                setTimeout(() => viewRegisteredPersons(), 50);
            }
        }

        function deletePersonFast(encodedName) {
            const name = decodeURIComponent(atob(encodedName));
            if (confirm(`¿Eliminar a ${name}?`)) {
                delete state.registeredPersons[name];
                savePersonsToStorage();
                closeAllModals();
                setTimeout(() => viewRegisteredPersons(), 100);
            }
        }

        function editPersonFast(encodedName) {
            const name = decodeURIComponent(atob(encodedName));
            const newName = prompt(`Nuevo nombre para ${name}:`, name);
            
            if (newName && newName.trim() && newName !== name) {
                state.registeredPersons[newName] = state.registeredPersons[name];
                delete state.registeredPersons[name];
                savePersonsToStorage();
                showNotification(`Persona actualizada: ${newName}`, 'success');
                closeAllModals();
                setTimeout(() => viewRegisteredPersons(), 100);
            }
        }

        function openPlateRegisterDialog() {
            const suggestedPlate = sanitizePlate(state.lastDetections.plate || '');
            const existing = suggestedPlate ? state.registeredPlates[suggestedPlate] : null;
            const modal = document.createElement('div');
            modal.setAttribute('data-modal', 'true');
            modal.style.cssText = `
                position:fixed;top:0;left:0;right:0;bottom:0;
                background:rgba(5,8,16,0.98);z-index:10000;
                display:flex;align-items:center;justify-content:center;
                font-family:'Share Tech Mono',monospace;
            `;

            modal.innerHTML = `
                <div style="background:#141E2B;border:2px solid #ffb800;border-radius:16px;padding:28px;max-width:480px;width:92%;">
                    <h2 style="color:#ffb800;text-align:center;margin-bottom:20px;">REGISTRAR PLACA</h2>
                    <div style="display:grid;gap:14px;">
                        <div>
                            <label style="color:#8892a0;font-size:12px;display:block;margin-bottom:8px;">PLACA</label>
                            <input type="text" id="plateNumberInput" value="${suggestedPlate || ''}" placeholder="ABC123"
                                style="width:100%;padding:12px;background:#0a0f1a;border:1px solid #ffb800;color:#fff;border-radius:8px;font-size:14px;">
                        </div>
                        <div>
                            <label style="color:#8892a0;font-size:12px;display:block;margin-bottom:8px;">PROPIETARIO / REFERENCIA</label>
                            <input type="text" id="plateOwnerInput" value="${existing?.ownerName || ''}" placeholder="Nombre o referencia"
                                style="width:100%;padding:12px;background:#0a0f1a;border:1px solid rgba(255,184,0,0.45);color:#fff;border-radius:8px;font-size:14px;">
                        </div>
                        <div>
                            <label style="color:#8892a0;font-size:12px;display:block;margin-bottom:8px;">TIPO DE VEHICULO</label>
                            <input type="text" id="plateVehicleTypeInput" value="${existing?.vehicleType || ''}" placeholder="Carro, moto, camion..."
                                style="width:100%;padding:12px;background:#0a0f1a;border:1px solid rgba(255,184,0,0.45);color:#fff;border-radius:8px;font-size:14px;">
                        </div>
                        <div>
                            <label style="color:#8892a0;font-size:12px;display:block;margin-bottom:8px;">OBSERVACIONES</label>
                            <textarea id="plateNotesInput" rows="3" placeholder="Notas internas"
                                style="width:100%;padding:12px;background:#0a0f1a;border:1px solid rgba(255,184,0,0.45);color:#fff;border-radius:8px;font-size:14px;resize:vertical;">${existing?.notes || ''}</textarea>
                        </div>
                    </div>
                    <p style="color:#8892a0;font-size:12px;margin:16px 0 20px;text-align:center;">Se usa la ultima placa detectada automaticamente cuando este disponible.</p>
                    <div style="display:flex;gap:10px;">
                        <button onclick="savePlateFromDialog()" style="flex:1;padding:12px;background:#ffb800;color:#0a0f1a;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold;">GUARDAR</button>
                        <button onclick="closeAllModals()" style="flex:1;padding:12px;background:transparent;color:#ff3366;border:1px solid #ff3366;border-radius:8px;cursor:pointer;font-size:14px;">CANCELAR</button>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            window.savePlateFromDialog = function() {
                const plateNumber = sanitizePlate(document.getElementById('plateNumberInput').value);
                const ownerName = document.getElementById('plateOwnerInput').value.trim();
                const vehicleType = document.getElementById('plateVehicleTypeInput').value.trim();
                const notes = document.getElementById('plateNotesInput').value.trim();

                if (!plateNumber || plateNumber.length < 4) {
                    showNotification('Ingrese una placa valida', 'error');
                    return;
                }

                registerDetectedPlate(plateNumber, {
                    ownerName,
                    vehicleType,
                    notes,
                    image: state.lastDetections.plateImage || existing?.image || ''
                });
                modal.remove();
            };
        }

        function viewRegisteredPlates() {
            closeAllModals();
            
            const plates = Object.keys(state.registeredPlates);
            if (plates.length === 0) {
                showNotification('No hay placas registradas todavia', 'error');
                return;
            }

            let html = `<div data-modal="true" style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.95);z-index:9999;overflow-y:auto;padding:20px;">
                <h2 style="color:#ffb800;text-align:center;margin-bottom:20px;">PLACAS REGISTRADAS</h2>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:15px;">`;

            plates.sort().forEach((plateNumber) => {
                const plate = state.registeredPlates[plateNumber];
                const ownerName = (plate.ownerName || 'Sin propietario registrado').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const vehicleType = (plate.vehicleType || 'Sin definir').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const notes = (plate.notes || 'Sin observaciones.').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const regDate = new Date(plate.registeredAt).toLocaleDateString();
                const imgHtml = plate.image ? `<img src="${plate.image}" style="width:90px;height:68px;object-fit:cover;border-radius:8px;border:1px solid rgba(255,184,0,0.4);" alt="${plateNumber}">` : '';
                const encodedPlate = btoa(encodeURIComponent(plateNumber));
                
                html += `<div style="background:#1a2332;border:2px solid #ffb800;padding:16px;border-radius:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                        <div style="flex:1;">
                            <h3 style="color:#ffb800;font-size:20px;letter-spacing:2px;margin-bottom:8px;word-break:break-word;">${plateNumber}</h3>
                            <p style="color:#e8f4f8;font-size:13px;margin-bottom:6px;word-break:break-word;">${ownerName}</p>
                            <p style="color:#8892a0;font-size:12px;margin-bottom:4px;">Vehículo: ${vehicleType}</p>
                            <p style="color:#8892a0;font-size:12px;">Registro: ${regDate}</p>
                        </div>
                        ${imgHtml}
                    </div>
                    <p style="color:#6b7c8a;font-size:12px;margin-top:12px;min-height:32px;word-break:break-word;">${notes}</p>
                    <div style="display:flex;gap:8px;margin-top:14px;">
                        <button onclick="openPlateRegisterDialogWithValue('${encodedPlate}')" style="flex:1;padding:9px 12px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:6px;cursor:pointer;font-size:12px;font-weight:bold;">EDITAR</button>
                        <button onclick="deleteRegisteredPlate('${encodedPlate}')" style="flex:1;padding:9px 12px;background:#ff3366;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:12px;font-weight:bold;">ELIMINAR</button>
                    </div>
                </div>`;
            });

            html += `</div>
                <button onclick="closeAllModals()" style="position:fixed;top:20px;right:20px;padding:10px 20px;background:#ff3366;color:white;border:none;border-radius:5px;cursor:pointer;">CERRAR</button>
            </div>`;

            document.body.insertAdjacentHTML('beforeend', html);
        }

        function openPlateRegisterDialogWithValue(encodedPlate) {
            const plateNumber = decodeURIComponent(atob(encodedPlate));
            state.lastDetections.plate = plateNumber;
            closeAllModals();
            openPlateRegisterDialog();
        }

        function deleteRegisteredPlate(encodedPlate) {
            const plateNumber = decodeURIComponent(atob(encodedPlate));
            if (!confirm(`¿Eliminar la placa ${plateNumber}?`)) return;
            delete state.registeredPlates[plateNumber];
            saveRegisteredPlatesToStorage();
            
            const remainingPlates = Object.keys(state.registeredPlates).length;
            if (remainingPlates > 0) {
                closeAllModals();
                setTimeout(() => viewRegisteredPlates(), 50);
            } else {
                closeAllModals();
                showNotification('Placa eliminada. No hay más placas registradas.', 'success');
            }
        }

        function toggleDetection(type) {
            if (type === 'vehicle') {
                const newValue = !state.plateDetection;
                state.plateDetection = newValue;
                state.vehicleDetection = newValue;
                
                const btn = document.getElementById('plateToggle');
                if (btn) {
                    btn.classList.toggle('active', state.plateDetection);
                }
                
                showNotification(state.plateDetection ? 'Detección de placas/vehículos ACTIVADA' : 'Desactivada', 'success');
            }
        }

        ensureMonitoringHud();

        video.addEventListener('loadedmetadata', () => {
            syncEnhancementCanvasSize();
            ensureMonitoringHud();
            updateMonitoringHud({
                quality: 'Perfil listo para mejorar video',
                motion: 'Esperando reproduccion',
                scene: state.currentVideoName || 'Video local'
            });
        });

        video.addEventListener('play', () => {
            startEnhancementLoop();
        });

        video.addEventListener('pause', () => {
            state.enhancementLoopActive = false;
        });

        // Initialize
        loadPersonsFromStorage();
        loadRegisteredPlatesFromStorage();

        document.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT') return;
            switch(e.key) {
                case ' ': e.preventDefault(); togglePlay(); break;
                case 'f': case 'F': toggleFullscreen(); break;
                case 'm': case 'M': toggleMute(); break;
                case 'ArrowLeft': stepFrame(-1); break;
                case 'ArrowRight': stepFrame(1); break;
                case '+': case '=': adjustZoom(state.zoomStep); break;
                case '-': case '_': adjustZoom(-state.zoomStep); break;
                case '0': resetZoom(); break;
            }
        });

        function openRegisterDialog() {
            // Create a modal for registration with multiple options
            const modal = document.createElement('div');
            modal.setAttribute('data-modal', 'true');
            modal.style.cssText = `
                position:fixed;top:0;left:0;right:0;bottom:0;
                background:rgba(5,8,16,0.98);z-index:10000;
                display:flex;align-items:center;justify-content:center;
                font-family:'Share Tech Mono',monospace;
            `;
            
            modal.innerHTML = `
                <div style="background:#141E2B;border:2px solid #00f0ff;border-radius:16px;padding:30px;max-width:450px;width:90%;">
                    <h2 style="color:#00f0ff;text-align:center;margin-bottom:25px;">REGISTRAR PERSONA</h2>
                    
                    <div style="margin-bottom:20px;">
                        <label style="color:#8892a0;font-size:12px;display:block;margin-bottom:8px;">NOMBRE DE LA PERSONA</label>
                        <input type="text" id="personNameInput" 
                            style="width:100%;padding:12px;background:#0a0f1a;border:1px solid #00f0ff;
                                   color:#fff;border-radius:8px;font-size:14px;"
                            placeholder="Ingrese nombre completo">
                    </div>
                    
                    <div style="border:2px dashed #00f0ff;border-radius:12px;padding:25px;text-align:center;margin-bottom:20px;cursor:pointer;"
                         onclick="document.getElementById('photoUpload').click()">
                        <input type="file" id="photoUpload" accept="image/png,image/jpeg,image/jpg" style="display:none;"
                               onchange="handlePhotoUpload(this)">
                        <svg style="width:50px;height:50px;fill:#00f0ff;margin-bottom:10px;" viewBox="0 0 24 24">
                            <path d="M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z"/>
                        </svg>
                        <p style="color:#8892a0;font-size:14px;">Click para subir foto</p>
                        <p style="color:#6b7c8a;font-size:11px;">Formatos: PNG, JPG, JPEG</p>
                        <img id="previewImage" style="max-width:200px;max-height:150px;margin-top:15px;display:none;border-radius:8px;border:2px solid #00ff9d;">
                    </div>
                    
                    <p style="color:#ffb800;text-align:center;font-size:12px;margin-bottom:20px;">
                        O puede capturar del video actual
                    </p>
                    
                    <div style="display:flex;gap:10px;">
                        <button onclick="savePersonFromUpload()" 
                            style="flex:1;padding:12px;background:#00f0ff;color:#0a0f1a;border:none;
                                   border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold;">
                            REGISTRAR
                        </button>
                        <button onclick="closeAllModals()" 
                            style="flex:1;padding:12px;background:transparent;color:#ff3366;border:1px solid #ff3366;
                                   border-radius:8px;cursor:pointer;font-size:14px;">
                            CANCELAR
                        </button>
                    </div>
                </div>
            `;
            
            document.body.appendChild(modal);
            
            // Make handlePhotoUpload and savePersonFromUpload global
            window.handlePhotoUpload = function(input) {
                if (input.files && input.files[0]) {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        document.getElementById('previewImage').src = e.target.result;
                        document.getElementById('previewImage').style.display = 'block';
                        state.uploadedPhoto = e.target.result;
                    };
                    reader.readAsDataURL(input.files[0]);
                }
            };
            
            window.savePersonFromUpload = function() {
                const name = document.getElementById('personNameInput').value.trim();
                if (!name) {
                    showNotification('Ingrese un nombre', 'error');
                    return;
                }
                
                const photo = state.uploadedPhoto || state.lastDetections.faceImage;
                if (!photo) {
                    showNotification('Suba una foto o capture del video', 'error');
                    return;
                }
                
                state.registeredPersons[name] = {
                    image: photo,
                    registeredAt: new Date().toISOString(),
                    detectionCount: 0
                };
                
                savePersonsToStorage();
                showNotification(`Persona registrada: ${name}`, 'success');
                modal.remove();
            };
        }

        function showManual() {
            const manual = `
╔══════════════════════════════════════════════════════════════╗
║              PROVIEW MAX - MANUAL DE USUARIO                  ║
╠══════════════════════════════════════════════════════════════╣
║                                                               ║
║  1. CARGAR VIDEO                                              ║
║     • Arrastra un archivo MP4 al área de carga                ║
║     • O haz clic para seleccionar archivo                     ║
║     • Formatos soportados: MP4, WebM, Ogg                     ║
║                                                               ║
║  2. CONTROLES DE REPRODUCCIÓN                                 ║
║     • Espacio: Play/Pausa                                     ║
║     • F: Pantalla completa                                     ║
║     • M: Silenciar/Activar sonido                              ║
║     • ← → : Retroceder/Avanzar frame                          ║
║     • Velocidad: 0.5x, 1x, 1.5x, 2x                           ║
║                                                               ║
║  3. DETECCIÓN DE OBJETOS                                       ║
║     • ROSTROS: Detecta rostros (verde)                        ║
║     • PLACAS: Lee placas vehiculares (amarillo)               ║
║     • VEHÍCULOS: Detecta autos, motos (cyan)                 ║
║     • PERSONAS: Detecta personas completas (naranja)          ║
║                                                               ║
║  4. MEJORAR VIDEO                                              ║
║     • Brillo: Ajustar luminosidad                             ║
║     • Contraste: Mejorar definición                            ║
║     • Saturación: Colores más vivos                           ║
║     • Nitidez: Aumentar definición                             ║
║     • Presets: Día, Noche, Auto                               ║
║                                                               ║
║  5. REGISTRAR PERSONAS                                         ║
║     • Click en "Registrar Persona"                            ║
║     • Ingresa el nombre                                       ║
║     • Sube una foto (PNG/JPG) o captura del video             ║
║     • Click "REGISTRAR"                                       ║
║                                                               ║
║  6. VER PERSONAS REGISTRADAS                                    ║
║     • Click en "Personas Registradas"                         ║
║     • Editar: Modificar nombre                                 ║
║     • Eliminar: Borrar persona                                ║
║     • + NUEVA PERSONA: Agregar más                             ║
║                                                               ║
║  7. CAPTURAS                                                   ║
║     • Las detecciones se capturan automáticamente             ║
║     • Click en "CARAS" o "PLACAS" para ver                    ║
║     • "DESCARGAR TODO" para guardar imágenes                  ║
║                                                               ║
║  8. REGISTROS DE ACTIVIDAD                                     ║
║     • Muestra todas las detecciones con timestamp            ║
║     • Filtrar por tipo (rostros/placas/vehículos)             ║
║     • Buscar en registros                                     ║
║     • Exportar PDF o CSV                                      ║
║                                                               ║
║  9. REPORTES                                                   ║
║     • PDF: Genera reporte con estadísticas                     ║
║     • CSV: Exporta datos para Excel                            ║
║                                                               ║
║  10. ALERTAS SONORAS                                          ║
║     • Se activan al detectar objetos                          ║
║     • Diferentes sonidos por tipo de detección                ║
║                                                               ║
╚══════════════════════════════════════════════════════════════╝
            `;
            
            const modal = document.createElement('div');
            modal.setAttribute('data-modal', 'true');
            modal.style.cssText = `
                position:fixed;top:0;left:0;right:0;bottom:0;
                background:rgba(5,8,16,0.98);z-index:10000;
                display:flex;align-items:center;justify-content:center;
                font-family:'Share Tech Mono',monospace;
                padding:20px;
            `;
            
            modal.innerHTML = `
                <div style="background:#141E2B;border:2px solid #00f0ff;border-radius:16px;padding:25px;max-width:800px;width:100%;max-height:90vh;overflow-y:auto;">
                    <h2 style="color:#00f0ff;text-align:center;margin-bottom:20px;font-size:24px;">MANUAL DE USUARIO</h2>
                    <pre style="color:#8892a0;font-size:11px;line-height:1.6;white-space:pre-wrap;background:#0a0f1a;padding:20px;border-radius:8px;overflow-x:auto;">${manual}</pre>
                    <button onclick="closeAllModals()" 
                        style="display:block;margin:20px auto 0;padding:12px 30px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold;">
                        CERRAR
                    </button>
                </div>
            `;
            
            document.body.appendChild(modal);
        }

        function showAbout() {
            const modal = document.createElement('div');
            modal.setAttribute('data-modal', 'true');
            modal.style.cssText = `
                position:fixed;top:0;left:0;right:0;bottom:0;
                background:rgba(5,8,16,0.98);z-index:10000;
                display:flex;align-items:center;justify-content:center;
                font-family:'Share Tech Mono',monospace;
            `;
            
            modal.innerHTML = `
                <div style="background:#141E2B;border:2px solid #00f0ff;border-radius:16px;padding:40px;max-width:500px;width:90%;text-align:center;">
                    <div style="width:80px;height:80px;border:3px solid #00f0ff;border-radius:20px;display:flex;align-items:center;justify-content:center;margin:0 auto 20px;">
                        <svg viewBox="0 0 24 24" fill="#00f0ff" width="40" height="40">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                        </svg>
                    </div>
                    <h2 style="color:#00f0ff;font-size:28px;margin-bottom:10px;font-family:'Orbitron',sans-serif;">PROVIEW MAX</h2>
                    <p style="color:#00ff9d;font-size:14px;margin-bottom:20px;">SISTEMA DE MONITOREO PROFESIONAL</p>
                    <div style="background:#0a0f1a;padding:20px;border-radius:10px;margin:20px 0;">
                        <p style="color:#8892a0;font-size:14px;margin-bottom:10px;">VERSION 2.0</p>
                        <p style="color:#6b7c8a;font-size:12px;">Sistema de detección y reconocimiento basado en inteligencia artificial para monitoreo de video.</p>
                    </div>
                    <div style="text-align:left;margin:20px 0;">
                        <p style="color:#ffb800;font-size:12px;margin-bottom:8px;">CARACTERÍSTICAS:</p>
                        <p style="color:#8892a0;font-size:11px;margin-bottom:5px;">• Detección de rostros en tiempo real</p>
                        <p style="color:#8892a0;font-size:11px;margin-bottom:5px;">• Reconocimiento de placas vehiculares (OCR)</p>
                        <p style="color:#8892a0;font-size:11px;margin-bottom:5px;">• Detección de vehículos y personas</p>
                        <p style="color:#8892a0;font-size:11px;margin-bottom:5px;">• Registro y reconocimiento de personas</p>
                        <p style="color:#8892a0;font-size:11px;margin-bottom:5px;">• Capturas automáticas de detecciones</p>
                        <p style="color:#8892a0;font-size:11px;margin-bottom:5px;">• Generación de reportes PDF y CSV</p>
                        <p style="color:#8892a0;font-size:11px;margin-bottom:5px;">• Alertas sonores configurables</p>
                    </div>
                    <p style="color:#6b7c8a;font-size:11px;margin-top:20px;">Desarrollado con TensorFlow.js • Tesseract.js • jsPDF</p>
                    <button onclick="closeAllModals()" 
                        style="margin-top:25px;padding:12px 30px;background:#00f0ff;color:#0a0f1a;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold;">
                        CERRAR
                    </button>
                </div>
            `;
            
            document.body.appendChild(modal);
        }
init();
