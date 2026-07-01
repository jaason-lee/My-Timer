// ==========================================
// 1. 초기 엘리먼트 세팅 및 iOS 화면 꺼짐 방지 Hack
// ==========================================
const canvas = document.getElementById('timer-canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('start-btn');
const resetBtn = document.getElementById('reset-btn');
const digitalDisplay = document.getElementById('digital-display');
const volumeSlider = document.getElementById('volume-slider');

// iOS PWA 환경에서 화면 꺼짐을 강제로 막기 위한 0.1초 투명 더미 비디오 동적 주입
const iosWakeVideo = document.createElement('video');
iosWakeVideo.setAttribute('loop', '');
iosWakeVideo.setAttribute('playsinline', '');
iosWakeVideo.style.display = 'none';
iosWakeVideo.src = 'data:video/mp4;base64,AAAAIGZ0eXBtcDQyAAAAAG1wNDJpc29tdm1wNDEAAAAIZm1oZAAAAAAAc21oZAAAAAAAAABkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAxtdXJsAAAAAAAAAAGAaHRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAABYW1kaWEAAAAgbWRoZAAAAAAAAAAAAAAAAAAB9AAAQAAAACHgAAAAAC1oZHxyAAAAAAAAAABzb3VuAAAAAAAAAAAAAAAAAAAAAABwYXBwbAAAAABtcDRhAAAAAAAYZXNkcwAAAAADgICAgCIAAAAEggICAg==';
document.body.appendChild(iosWakeVideo);

let audioCtx = null;
let maxDuration = 60 * 60; // 기본 60분 (초 단위)
let remainingTime = 60 * 60;
let isRunning = false;
let endTime = null;
let animationFrameId = null;
let wakeLock = null;
let currentVolume = 0.5; // 기본 볼륨 (50%)

// 볼륨 슬라이더 조작 이벤트 연결
volumeSlider.addEventListener('input', (e) => {
  currentVolume = parseFloat(e.target.value);
});

// Retina 디스플레이 대응 및 반응형 크기 보정 계산
function resizeCanvas() {
  const size = Math.min(window.innerWidth * 0.75, 300);
  canvas.style.width = size + 'px';
  canvas.style.height = size + 'px';
  canvas.width = size * window.devicePixelRatio;
  canvas.height = size * window.devicePixelRatio;
  ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  drawTimer();
}

window.addEventListener('resize', resizeCanvas);
setTimeout(resizeCanvas, 100); 
setupEvents();

// ==========================================
// 2. 시각적 디스크 렌더링 (Canvas 그래픽)
// ==========================================
function drawTimer() {
  const styleWidth = parseFloat(canvas.style.width) || 300;
  const styleHeight = parseFloat(canvas.style.height) || 300;
  const cx = styleWidth / 2;
  const cy = styleHeight / 2;
  const radius = styleWidth * 0.45;
  
  ctx.clearRect(0, 0, styleWidth, styleHeight);
  
  // 1) 바탕 원판 (흰색)
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  
  // 2) 시간에 따라 줄어드는 빨간색 부채꼴 디스크
  const portion = remainingTime / maxDuration;
  if (portion > 0) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + (2 * Math.PI * portion), false);
    ctx.lineTo(cx, cy);
    ctx.fillStyle = '#ff3b30';
    ctx.fill();
  }
  
  // 3) 외곽 테두리
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
  ctx.strokeStyle = '#2c2c2e';
  ctx.lineWidth = 5;
  ctx.stroke();
  
  // 4) 5분 단위 시각 눈금선 생성
  for (let i = 0; i < 12; i++) {
    const angle = (i * 30 * Math.PI) / 180 - Math.PI / 2;
    const startX = cx + (radius - 12) * Math.cos(angle);
    const startY = cy + (radius - 12) * Math.sin(angle);
    const endX = cx + radius * Math.cos(angle);
    const endY = cy + radius * Math.sin(angle);
    
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = '#2c2c2e';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  
  // 5) 디지털 텍스트 변환 출력
  const mins = Math.floor(remainingTime / 60);
  const secs = Math.floor(remainingTime % 60);
  digitalDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ==========================================
// 3. 정확한 타임스탬프 동기화 엔진 (iOS 슬립 방지용)
// ==========================================
function updateTimer() {
  if (!isRunning) return;
  
  const now = Date.now();
  const diff = Math.max(0, Math.ceil((endTime - now) / 1000));
  
  remainingTime = diff;
  drawTimer();
  
  if (remainingTime <= 0) {
    playAlarm();
    resetTimer();
  } else {
    animationFrameId = requestAnimationFrame(updateTimer);
  }
}

// ==========================================
// 4. iOS 화면 출렁임(Bounce) 차단 및 좌표 매핑 인터랙션
// ==========================================
function setupEvents() {
  startBtn.addEventListener('click', toggleTimer);
  resetBtn.addEventListener('click', resetTimer);
  
  function handleSetTime(e) {
    if (isRunning) return;
    
    if (e.cancelable) e.preventDefault();
    
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    
    const x = clientX - (rect.left + rect.width / 2);
    const y = clientY - (rect.top + rect.height / 2);
    
    let angle = Math.atan2(y, x) + Math.PI / 2;
    if (angle < 0) angle += 2 * Math.PI;
    
    const percent = angle / (2 * Math.PI);
    remainingTime = Math.round(percent * maxDuration);
    if (remainingTime < 15) remainingTime = 0; 
    
    drawTimer();
  }
  
  canvas.addEventListener('mousedown', (e) => {
    handleSetTime(e);
    window.addEventListener('mousemove', handleSetTime);
  });
  window.addEventListener('mouseup', () => window.removeEventListener('mousemove', handleSetTime));
  
  canvas.addEventListener('touchstart', (e) => {
    handleSetTime(e);
    canvas.addEventListener('touchmove', handleSetTime, { passive: false });
  }, { passive: false });
  
  window.addEventListener('touchend', () => {
    canvas.removeEventListener('touchmove', handleSetTime);
  });
}

// ==========================================
// 5. 타이머 제어 및 전원 잠금 시퀀스
// ==========================================
async function toggleTimer() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  
  if (!isRunning && remainingTime > 0) {
    isRunning = true;
    endTime = Date.now() + remainingTime * 1000;
    startBtn.textContent = '일시정지';
    startBtn.style.backgroundColor = '#ff9500';
    
    if ('wakeLock' in navigator) {
      try { 
        wakeLock = await navigator.wakeLock.request('screen'); 
      } catch(e) {
        iosWakeVideo.play().catch(()=>{});
      }
    } else {
      iosWakeVideo.play().catch(()=>{});
    }
    
    updateTimer();
  } else {
    isRunning = false;
    startBtn.textContent = '시작';
    startBtn.style.backgroundColor = '#34c759';
    cancelAnimationFrame(animationFrameId);
    
    if (wakeLock) {
      wakeLock.release();
      wakeLock = null;
    }
    iosWakeVideo.pause();
  }
}

function resetTimer() {
  isRunning = false;
  remainingTime = maxDuration;
  startBtn.textContent = '시작';
  startBtn.style.backgroundColor = '#34c759';
  cancelAnimationFrame(animationFrameId);
  
  if (wakeLock) { wakeLock.release(); wakeLock = null; }
  iosWakeVideo.pause();
  
  drawTimer();
}

// ==========================================
// 6. 내장 주파수 합성형 '딩동' 차임벨 알람 엔진
// ==========================================
function playAlarm() {
  if (!audioCtx) return;
  
  const now = audioCtx.currentTime;
  
  // 1) 맑은 소리를 내기 위한 사인파(Sine) 오실레이터와 볼륨 노드 생성
  const osc = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  
  osc.type = 'sine';
  
  // 2) '딩동' 음계 주파수 타임라인 매핑
  // 0초에 '딩'(A5 음, 880Hz)으로 시작해서 0.3초 뒤에 '동'(C6 음, 1046.5Hz)으로 부드럽게 주파수 변경
  osc.frequency.setValueAtTime(880, now);
  osc.frequency.setValueAtTime(1046.5, now + 0.3); 
  
  // 3) 볼륨(Gain) 페이드 아웃 설정 (음량이 탁 끊기지 않고 잔향처럼 사라지도록 보정)
  gainNode.gain.setValueAtTime(currentVolume, now);
  gainNode.gain.exponentialRampToValueAtTime(0.001, now + 1.5); // 1.5초 동안 서서히 작아짐
  
  // 4) 노드 회로 연결 및 재생 시작
  osc.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  
  osc.start(now);
  osc.stop(now + 1.5); // 1.5초 뒤 자동 완전 정지
  
  // 5) 하드웨어 메모리 해제 (누수 차단)
  setTimeout(() => {
    osc.disconnect();
    gainNode.disconnect();
  }, 1800);
}