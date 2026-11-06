const { useCallback, useEffect, useMemo, useRef, useState } = React;
const h = React.createElement;

/* ---------- Constants ---------- */

const WINDY_KMH = 28;
const HOUR_CELL_WIDTH = 76;
const CURVE_HEIGHT = 52;
const STORAGE_KEYS = { place: 'sky.place', unit: 'sky.unit', motion: 'sky.motion' };

const ICON_FILES = {
  sun: 'sunny.png',
  cloud: 'cloudy.png',
  wind: 'windy.png',
  rain: 'rainy.png',
  storm: 'rainy.png',
  snow: 'cloudy.png',
  fog: 'cloudy.png',
};

// Each preview button is a representative forecast fed through the same logic as live data.
const SKY_PRESETS = [
  { key: 'clear', label: 'Sunny', icon: 'sun', sky: { code: 0, wind: 8, isDay: true } },
  { key: 'cloudy', label: 'Cloudy', icon: 'cloud', sky: { code: 3, wind: 12, isDay: true } },
  { key: 'windy', label: 'Windy', icon: 'wind', sky: { code: 2, wind: 48, isDay: true } },
  { key: 'rain', label: 'Rain', icon: 'rain', sky: { code: 63, wind: 14, isDay: true } },
  { key: 'storm', label: 'Thunderstorm', icon: 'storm', sky: { code: 95, wind: 26, isDay: true } },
  { key: 'snow', label: 'Snow', icon: 'snow', sky: { code: 73, wind: 10, isDay: true } },
  { key: 'fog', label: 'Fog', icon: 'fog', sky: { code: 45, wind: 4, isDay: true } },
];

const CLOUD_SETTINGS = {
  clear: { count: 4, duration: [110, 170], opacity: [0.45, 0.7], size: [16, 28], top: [6, 52] },
  cloudy: { count: 9, duration: [80, 130], opacity: [0.5, 0.85], size: [26, 46], top: [-4, 58] },
  windy: { count: 9, duration: [24, 40], opacity: [0.55, 0.85], size: [20, 36], top: [0, 60] },
  rain: { count: 9, duration: [60, 90], opacity: [0.7, 0.95], size: [30, 50], top: [-8, 34] },
  storm: { count: 11, duration: [40, 60], opacity: [0.8, 1], size: [32, 54], top: [-10, 36] },
  snow: { count: 7, duration: [90, 130], opacity: [0.3, 0.55], size: [28, 46], top: [-6, 32] },
  fog: { count: 3, duration: [120, 170], opacity: [0.25, 0.4], size: [36, 54], top: [0, 40] },
};

/* ---------- Weather helpers ---------- */

function isRainCode(code) {
  return (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
}

function isSnowCode(code) {
  return (code >= 71 && code <= 77) || code === 85 || code === 86;
}

// Precipitation outranks wind, so a windy thunderstorm still shows as a thunderstorm.
function getScene(code, wind = 0) {
  if (code >= 95) return 'storm';
  if (isRainCode(code)) return 'rain';
  if (isSnowCode(code)) return 'snow';
  if (code === 45 || code === 48) return 'fog';
  if (wind >= WINDY_KMH) return 'windy';
  if (code <= 2) return 'clear';
  return 'cloudy';
}

function getPrecipIntensity(code) {
  if ([51, 53, 56, 71, 85].includes(code)) return 0.35;
  if ([55, 57, 61, 73, 80].includes(code)) return 0.55;
  if ([63, 66, 81].includes(code)) return 0.75;
  return 1;
}

function getWeatherLabel(code) {
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mostly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rainy';
  if (isSnowCode(code)) return 'Snowy';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Cloudy';
}

function getIconKind(code, wind = 0, isDay = true) {
  const scene = getScene(code, wind);
  if (scene === 'clear') return isDay ? 'sun' : 'moon';
  if (scene === 'cloudy') return 'cloud';
  if (scene === 'windy') return 'wind';
  return scene;
}

function getVerdict(scene, isDay) {
  const verdicts = {
    clear: isDay ? 'Yes, the sky is blue today' : 'Clear skies tonight',
    cloudy: 'Not quite, the clouds are in the way',
    windy: 'Hold on to your kite, it’s windy',
    rain: 'Nope, grab an umbrella',
    storm: 'Not today, thunderstorms around',
    snow: 'Nope, it’s white out there',
    fog: 'Hard to tell, it’s foggy',
  };
  return verdicts[scene];
}

function getCompassPoint(degrees) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(degrees / 45) % 8];
}

function describeWind(kmh) {
  if (kmh < 6) return 'Calm';
  if (kmh < 20) return 'Light breeze';
  if (kmh < WINDY_KMH) return 'Moderate breeze';
  if (kmh < 50) return 'Strong wind';
  return 'Very strong wind';
}

function describeHumidity(percent) {
  if (percent < 30) return 'Dry air';
  if (percent < 60) return 'Comfortable';
  if (percent < 80) return 'A bit humid';
  return 'Very humid';
}

function describeRain(percent) {
  if (percent < 20) return 'Unlikely today';
  if (percent < 50) return 'Possible today';
  if (percent < 80) return 'Pack an umbrella';
  return 'Expect rain';
}

function describeUv(index) {
  if (index < 3) return 'Low';
  if (index < 6) return 'Moderate, consider sunscreen';
  if (index < 8) return 'High, wear sunscreen';
  if (index < 11) return 'Very high, limit midday sun';
  return 'Extreme, avoid midday sun';
}

function describeCloudCover(percent) {
  if (percent < 20) return 'Mostly blue sky';
  if (percent < 50) return 'Some clouds';
  if (percent < 85) return 'Mostly cloudy';
  return 'Fully covered';
}

function minutesFromIso(time) {
  return Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16));
}

function describeFeelsLike(difference) {
  if (difference >= 2) return 'Warmer than actual';
  if (difference <= -2) return 'Cooler than actual';
  return 'Same as actual';
}

/* ---------- Formatting ---------- */

function formatTemp(celsius, unit) {
  if (celsius === null || celsius === undefined) return '--';
  return `${Math.round(unit === 'F' ? (celsius * 9) / 5 + 32 : celsius)}°`;
}

function formatWind(kmh, unit) {
  return unit === 'F' ? `${Math.round(kmh * 0.621371)} mph` : `${Math.round(kmh)} km/h`;
}

function formatPlaceLabel(place) {
  return [place.name, place.admin1, place.country].filter(Boolean).join(', ');
}

// Open-Meteo returns times already in the location's zone, so read the digits rather than
// parsing them with Date, which would apply the browser's zone.
function formatHourFromIso(time) {
  const hour = Number(time.slice(11, 13));
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
}

function formatClockFromIso(time) {
  const hour = Number(time.slice(11, 13));
  return `${hour % 12 || 12}:${time.slice(14, 16)} ${hour < 12 ? 'AM' : 'PM'}`;
}

function formatDateFromIso(dateKey, options) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)));
}

/* ---------- Storage (unavailable in some private windows) ---------- */

function readStored(key) {
  try {
    return JSON.parse(window.localStorage.getItem(key));
  } catch (error) {
    return null;
  }
}

function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Preferences simply won't persist.
  }
}

/* ---------- Data ---------- */

function buildForecast(data) {
  const nowHourKey = data.current.time.slice(0, 13);
  const hoursByDay = new Map();

  data.hourly.time.forEach((time, index) => {
    const temp = data.hourly.temperature_2m[index];
    if (temp === null) return;
    const dayKey = time.slice(0, 10);
    if (!hoursByDay.has(dayKey)) hoursByDay.set(dayKey, []);
    hoursByDay.get(dayKey).push({
      time,
      temp,
      code: data.hourly.weather_code[index],
      precip: data.hourly.precipitation_probability[index],
      wind: data.hourly.wind_speed_10m[index],
      isDay: data.hourly.is_day[index] === 1,
      isNow: time.slice(0, 13) === nowHourKey,
    });
  });

  const daily = data.daily.time.slice(0, 7).map((time, index) => ({
    time,
    code: data.daily.weather_code[index],
    max: data.daily.temperature_2m_max[index],
    min: data.daily.temperature_2m_min[index],
    precip: data.daily.precipitation_probability_max[index] ?? 0,
    uv: data.daily.uv_index_max[index],
    sunrise: data.daily.sunrise[index],
    sunset: data.daily.sunset[index],
    hours: hoursByDay.get(time) || [],
  }));

  return {
    current: {
      temp: data.current.temperature_2m,
      feelsLike: data.current.apparent_temperature,
      humidity: data.current.relative_humidity_2m,
      wind: data.current.wind_speed_10m,
      windDirection: data.current.wind_direction_10m,
      code: data.current.weather_code,
      isDay: data.current.is_day === 1,
      cloudCover: data.current.cloud_cover,
      time: data.current.time,
    },
    daily,
    weeklyAverage: daily.reduce((sum, day) => sum + day.max, 0) / daily.length,
    weeklyRain: Math.round(daily.reduce((sum, day) => sum + day.precip, 0) / daily.length),
    timeZone: data.timezone,
  };
}

async function requestForecast(latitude, longitude) {
  const params = [
    `latitude=${latitude}`,
    `longitude=${longitude}`,
    'current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m',
    'hourly=temperature_2m,weather_code,precipitation_probability,wind_speed_10m,is_day',
    'daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset',
    'timezone=auto',
    'forecast_days=7',
  ].join('&');
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!response.ok) throw new Error(`Weather request failed with ${response.status}`);
  return buildForecast(await response.json());
}

async function searchPlaces(query, signal) {
  const response = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`,
    { signal }
  );
  if (!response.ok) throw new Error(`Search request failed with ${response.status}`);
  const data = await response.json();
  return (data.results || []).map((item) => ({
    id: item.id,
    name: item.name,
    admin1: item.admin1,
    country: item.country,
    latitude: item.latitude,
    longitude: item.longitude,
  }));
}

async function resolvePlaceName(latitude, longitude) {
  const fallback = { name: 'Current location', country: 'Your area', latitude, longitude };
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=10&accept-language=en`
    );
    if (!response.ok) return fallback;
    const address = (await response.json()).address || {};
    return {
      ...fallback,
      name: address.city || address.town || address.village || address.municipality || address.county || fallback.name,
      admin1: address.state,
      country: address.country || fallback.country,
    };
  } catch (error) {
    console.warn('Location name lookup unavailable:', error);
    return fallback;
  }
}

/* ---------- Animated sky ---------- */

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function makeSkyLayer(id, scene, wind, isDay) {
  const settings = CLOUD_SETTINGS[scene];
  const windFactor = clamp(20 / Math.max(wind, 5), 0.7, 1.5);
  const clouds = Array.from({ length: settings.count }, (_, index) => {
    const duration = randomBetween(...settings.duration) * windFactor;
    return {
      id: index,
      flip: Math.random() > 0.5,
      style: {
        top: `${randomBetween(...settings.top)}%`,
        width: `clamp(170px, ${randomBetween(...settings.size)}vw, 760px)`,
        opacity: randomBetween(...settings.opacity),
        animationDuration: `${duration}s`,
        animationDelay: `${-Math.random() * duration}s`,
      },
    };
  });

  const streaks = scene !== 'windy' ? [] : Array.from({ length: 12 }, (_, index) => {
    const duration = randomBetween(2.4, 4.8);
    return {
      id: index,
      style: {
        top: `${randomBetween(6, 92)}%`,
        width: `${randomBetween(12, 28)}vw`,
        animationDuration: `${duration}s`,
        animationDelay: `${-Math.random() * duration}s`,
      },
    };
  });

  const stars = scene === 'clear' && !isDay ? Array.from({ length: 70 }, (_, index) => ({
    id: index,
    style: {
      top: `${randomBetween(0, 70)}%`,
      left: `${randomBetween(0, 100)}%`,
      animationDelay: `${-Math.random() * 5}s`,
      '--star-size': `${randomBetween(1, 2.6)}px`,
    },
  })) : [];

  return { id, scene, isDay, clouds, streaks, stars, leaving: false };
}

function SkyLayer({ layer }) {
  const { scene, isDay } = layer;
  return h('div', { className: `sky__layer${layer.leaving ? ' sky__layer--leaving' : ''}` },
    layer.stars.map((star) => h('span', { key: star.id, className: 'star', style: star.style })),
    scene === 'clear' && !isDay && h('div', { className: 'moon' }),
    scene === 'clear' && isDay && h('div', { className: 'sun' },
      h('div', { className: 'sun__rays' }),
      h('div', { className: 'sun__rays sun__rays--inner' })
    ),
    layer.clouds.map((cloud) => h('div', { key: cloud.id, className: 'cloud', style: cloud.style },
      h('svg', { viewBox: '0 0 240 104', className: cloud.flip ? 'cloud__shape cloud__shape--flip' : 'cloud__shape' },
        h('path', {
          fill: 'url(#cloud-gradient)',
          d: 'M50 100C22 100 8 84 8 68C8 50 24 38 42 40C48 20 70 8 92 12C108-2 146 0 158 24C178 16 204 28 206 50C224 52 236 64 234 78C232 92 220 100 204 100Z',
        })
      )
    )),
    scene === 'fog' && [0, 1, 2].map((band) => h('div', { key: band, className: `fog-band fog-band--${band}` })),
    layer.streaks.map((streak) => h('span', { key: streak.id, className: 'wind-streak', style: streak.style }))
  );
}

function runPrecipitation(canvas, mode, intensity, wind, animate) {
  const context = canvas.getContext('2d');
  const slant = clamp(wind / 70, 0.04, 0.4);
  let width = 0;
  let height = 0;
  let particles = [];
  let splashes = [];
  let frame = 0;
  let lastTime = 0;

  function spawn() {
    const depth = Math.ceil(Math.random() * 3) / 3;
    return { x: randomBetween(-height * slant, width), y: randomBetween(-height, height), depth, phase: Math.random() * 6.28 };
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const target = mode === 'rain'
      ? Math.min(600, (width * height / 2600) * intensity)
      : Math.min(260, (width * height / 9000) * (intensity + 0.2));
    particles = Array.from({ length: Math.round(target) }, spawn);
  }

  function drawRain(seconds) {
    [1 / 3, 2 / 3, 1].forEach((depth) => {
      const speed = 620 + 560 * depth;
      const length = 10 + 18 * depth;
      context.beginPath();
      particles.forEach((drop) => {
        if (drop.depth !== depth) return;
        drop.y += speed * seconds;
        drop.x += speed * slant * seconds;
        if (drop.y > height) {
          if (depth === 1 && splashes.length < 50) splashes.push({ x: drop.x, age: 0 });
          drop.y = -length;
          drop.x = randomBetween(-height * slant, width);
        }
        context.moveTo(drop.x, drop.y);
        context.lineTo(drop.x + length * slant, drop.y + length);
      });
      context.strokeStyle = `rgba(190, 217, 245, ${0.12 + 0.3 * depth})`;
      context.lineWidth = 0.7 + 0.7 * depth;
      context.stroke();
    });

    splashes = splashes.filter((splash) => splash.age < 0.3);
    context.lineWidth = 1;
    splashes.forEach((splash) => {
      splash.age += seconds;
      context.beginPath();
      context.ellipse(splash.x, height - 3, 3 + splash.age * 34, 1 + splash.age * 7, 0, Math.PI, 0);
      context.strokeStyle = `rgba(200, 225, 250, ${Math.max(0, 0.42 - splash.age * 1.4)})`;
      context.stroke();
    });
  }

  function drawSnow(seconds, time) {
    const drift = (wind / 60) * 40;
    [1 / 3, 2 / 3, 1].forEach((depth) => {
      context.beginPath();
      particles.forEach((flake) => {
        if (flake.depth !== depth) return;
        flake.y += (24 + 62 * depth) * seconds;
        flake.x += (drift + Math.sin(time / 1100 + flake.phase) * 18) * seconds;
        if (flake.y > height + 6) {
          flake.y = -6;
          flake.x = randomBetween(0, width);
        }
        if (flake.x > width + 6) flake.x = -6;
        const radius = 0.8 + 2.4 * depth;
        context.moveTo(flake.x + radius, flake.y);
        context.arc(flake.x, flake.y, radius, 0, Math.PI * 2);
      });
      context.fillStyle = `rgba(255, 255, 255, ${0.35 + 0.5 * depth})`;
      context.fill();
    });
  }

  function draw(time) {
    const seconds = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
    lastTime = time;
    context.clearRect(0, 0, width, height);
    if (mode === 'rain') drawRain(seconds);
    else drawSnow(seconds, time);
    if (animate) frame = requestAnimationFrame(draw);
  }

  function handleResize() {
    resize();
    if (!animate) draw(0);
  }

  resize();
  window.addEventListener('resize', handleResize);
  if (animate) frame = requestAnimationFrame(draw);
  else draw(0);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', handleResize);
    context.clearRect(0, 0, width, height);
  };
}

function buildBoltPath(startX, startY, endY, roughness) {
  const points = [[startX, startY]];
  let x = startX;
  let y = startY;
  while (y < endY) {
    y += randomBetween(18, 52);
    x += randomBetween(-roughness, roughness);
    points.push([x, y]);
  }
  return points;
}

function strokeBolt(context, points, lineWidth) {
  context.beginPath();
  points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.lineWidth = lineWidth;
  context.stroke();
}

function drawBolt(canvas) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.strokeStyle = '#e6ecff';
  context.shadowColor = '#a9bcff';
  context.shadowBlur = 18;
  context.lineJoin = 'round';

  const trunk = buildBoltPath(randomBetween(width * 0.12, width * 0.88), 0, height * randomBetween(0.45, 0.8), 34);
  strokeBolt(context, trunk, 2.6);
  trunk.forEach(([x, y], index) => {
    if (index > 1 && Math.random() < 0.16) {
      strokeBolt(context, buildBoltPath(x, y, y + height * randomBetween(0.08, 0.2), 26), 1.1);
    }
  });
}

// Flashes stay dim and at least 4.5 seconds apart, well under the photosensitivity limit
// of three flashes per second.
function runLightning(boltCanvas, flash) {
  let timer = 0;

  function strike() {
    drawBolt(boltCanvas);
    boltCanvas.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 0.25, offset: 0.24 }, { opacity: 0.9, offset: 0.34 }, { opacity: 0 }],
      { duration: 700, easing: 'ease-out' }
    );
    flash.animate(
      [{ opacity: 0 }, { opacity: 0.34, offset: 0.06 }, { opacity: 0.08, offset: 0.24 }, { opacity: 0.24, offset: 0.34 }, { opacity: 0 }],
      { duration: 800, easing: 'ease-out' }
    );
    timer = window.setTimeout(strike, randomBetween(4500, 12000));
  }

  timer = window.setTimeout(strike, randomBetween(800, 2500));
  return () => window.clearTimeout(timer);
}

function Sky({ code, wind, isDay, animate }) {
  const scene = getScene(code, wind);
  const layerId = `${scene}|${code}|${isDay}|${Math.round(wind)}`;
  const [layers, setLayers] = useState(() => [makeSkyLayer(layerId, scene, wind, isDay)]);
  const precipRef = useRef(null);
  const boltRef = useRef(null);
  const flashRef = useRef(null);

  useEffect(() => {
    setLayers((current) => {
      if (current.some((layer) => layer.id === layerId && !layer.leaving)) return current;
      return [...current.map((layer) => ({ ...layer, leaving: true })), makeSkyLayer(layerId, scene, wind, isDay)];
    });
    const timer = window.setTimeout(() => {
      setLayers((current) => current.filter((layer) => !layer.leaving));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [layerId]);

  const precipMode = scene === 'rain' || scene === 'storm' ? 'rain' : scene === 'snow' ? 'snow' : null;
  const intensity = getPrecipIntensity(code);

  useEffect(() => {
    if (!precipMode) return undefined;
    return runPrecipitation(precipRef.current, precipMode, intensity, wind, animate);
  }, [precipMode, intensity, wind, animate]);

  useEffect(() => {
    if (scene !== 'storm' || !animate) return undefined;
    return runLightning(boltRef.current, flashRef.current);
  }, [scene, animate]);

  return h('div', { className: `sky${animate ? '' : ' sky--still'}`, 'aria-hidden': 'true' },
    h('svg', { className: 'sky__defs', width: 0, height: 0 },
      h('defs', null,
        h('linearGradient', { id: 'cloud-gradient', x1: 0, y1: 0, x2: 0, y2: 1 },
          h('stop', { offset: '0%', style: { stopColor: 'var(--cloud-top)' } }),
          h('stop', { offset: '100%', style: { stopColor: 'var(--cloud-bottom)' } })
        )
      )
    ),
    h('div', { className: 'sky__flash', ref: flashRef }),
    layers.map((layer) => h(SkyLayer, { key: layer.id, layer })),
    h('canvas', { className: 'sky__canvas', ref: boltRef, style: { opacity: 0 } }),
    h('canvas', { className: 'sky__canvas', ref: precipRef })
  );
}

/* ---------- Small components ---------- */

function WeatherIcon({ kind, label, className = '' }) {
  const classes = `weather-icon ${className}`.trim();
  if (kind === 'moon') {
    return h('span', { className: classes, role: 'img', 'aria-label': label },
      h('svg', { viewBox: '0 0 48 48', className: 'weather-icon__moon' },
        h('path', { d: 'M34 33.5A16 16 0 0 1 19.5 9.6a16 16 0 1 0 18.9 22.1 16 16 0 0 1-4.4 1.8Z', fill: '#f3e7b8' })
      )
    );
  }
  return h('span', { className: classes, role: 'img', 'aria-label': label },
    h('img', { src: ICON_FILES[kind], alt: '', draggable: false }),
    kind === 'storm' && h('svg', { viewBox: '0 0 48 48', className: 'weather-icon__overlay' },
      h('path', { d: 'M27 22 18 34h6l-3 10 11-14h-6l3-8Z', fill: '#ffd34d', stroke: '#8a5b00', strokeWidth: 0.8 })
    ),
    kind === 'snow' && h('svg', { viewBox: '0 0 48 48', className: 'weather-icon__overlay' },
      [[15, 35], [24, 40], [33, 35]].map(([x, y]) => h('circle', { key: x, cx: x, cy: y, r: 2.6, fill: '#fff', stroke: '#7d9cc0', strokeWidth: 0.6 }))
    ),
    kind === 'fog' && h('svg', { viewBox: '0 0 48 48', className: 'weather-icon__overlay' },
      [33, 38].map((y) => h('line', { key: y, x1: 11, x2: 37, y1: y, y2: y, stroke: '#e5ebf1', strokeWidth: 2.4, strokeLinecap: 'round' }))
    )
  );
}

function LocalClock({ timeZone }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(now);
}

function SearchBox({ inputId, onPick, large }) {
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [state, setState] = useState('idle');
  const trimmed = query.trim();
  const listId = `${inputId}-list`;

  useEffect(() => {
    if (trimmed.length < 2) {
      setOptions([]);
      setState('idle');
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setState('loading');
      try {
        const results = await searchPlaces(trimmed, controller.signal);
        setOptions(results);
        setActiveIndex(-1);
        setState(results.length ? 'idle' : 'empty');
      } catch (error) {
        if (error.name !== 'AbortError') setState('error');
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  function pick(place) {
    setQuery('');
    setOptions([]);
    setOpen(false);
    onPick(place);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (activeIndex >= 0 && options[activeIndex]) {
      pick(options[activeIndex]);
      return;
    }
    if (!trimmed) return;
    setState('loading');
    setOpen(true);
    try {
      const results = await searchPlaces(trimmed);
      if (results.length) {
        pick(results[0]);
      } else {
        setOptions([]);
        setState('empty');
      }
    } catch (error) {
      setState('error');
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((current) => (current + step + options.length + (current < 0 && step < 0 ? 1 : 0)) % options.length);
    }
  }

  const message = {
    loading: options.length ? null : 'Searching…',
    empty: `No places found for “${trimmed}”`,
    error: 'Search is unavailable right now',
    idle: null,
  }[state];
  const showPanel = open && trimmed.length >= 2 && (options.length > 0 || message);

  return h('form', { className: `search${large ? ' search--large' : ''}`, role: 'search', onSubmit: handleSubmit },
    h('svg', { className: 'search__icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      h('circle', { cx: 11, cy: 11, r: 7 }),
      h('path', { d: 'm20 20-3.8-3.8' })
    ),
    h('input', {
      id: inputId,
      className: 'search__input',
      type: 'search',
      value: query,
      autoComplete: 'off',
      placeholder: 'Search for a city',
      'aria-label': 'Search for a city',
      role: 'combobox',
      'aria-expanded': !!showPanel,
      'aria-controls': listId,
      'aria-autocomplete': 'list',
      'aria-activedescendant': activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined,
      onChange: (event) => {
        setQuery(event.target.value);
        setOpen(true);
      },
      onFocus: () => setOpen(true),
      onBlur: () => setOpen(false),
      onKeyDown: handleKeyDown,
    }),
    showPanel && h('div', { className: 'search__panel' },
      message && !options.length && h('p', { className: 'search__message' }, message),
      h('ul', { id: listId, role: 'listbox', className: 'search__list' },
        options.map((place, index) => h('li', {
          key: place.id ?? formatPlaceLabel(place),
          id: `${listId}-${index}`,
          role: 'option',
          'aria-selected': index === activeIndex,
          className: `search__option${index === activeIndex ? ' search__option--active' : ''}`,
          // Runs before the input's blur, which would otherwise close the list first.
          onMouseDown: (event) => event.preventDefault(),
          onClick: () => pick(place),
          onMouseEnter: () => setActiveIndex(index),
        },
          h('strong', null, place.name),
          h('span', null, [place.admin1, place.country].filter(Boolean).join(', '))
        ))
      )
    )
  );
}

function LocateButton({ onClick, withLabel }) {
  return h('button', {
    className: `locate-button${withLabel ? ' locate-button--labelled' : ''}`,
    type: 'button',
    onClick,
    'aria-label': 'Use my location',
    title: 'Use my location',
  },
    h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      h('circle', { cx: 12, cy: 12, r: 3.5 }),
      h('path', { d: 'M12 2v4M12 18v4M2 12h4M18 12h4' }),
      h('circle', { cx: 12, cy: 12, r: 7.5 })
    ),
    withLabel && h('span', null, 'Use my location')
  );
}

function UnitToggle({ unit, onChange }) {
  return h('div', { className: 'unit-toggle', role: 'group', 'aria-label': 'Temperature unit' },
    ['C', 'F'].map((option) => h('button', {
      key: option,
      type: 'button',
      className: option === unit ? 'is-active' : '',
      'aria-pressed': option === unit,
      'aria-label': option === 'C' ? 'Celsius' : 'Fahrenheit',
      onClick: () => onChange(option),
    }, `°${option}`))
  );
}

function StatTile({ label, value, hint, children }) {
  return h('article', { className: 'stat card' },
    h('p', { className: 'stat__label' }, label),
    h('p', { className: 'stat__value' }, value, children),
    h('p', { className: 'stat__hint' }, hint)
  );
}

function HourlyStrip({ day, unit, isToday }) {
  const scrollerRef = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const [hovered, setHovered] = useState(null);
  const { hours } = day;
  const nowIndex = isToday ? hours.findIndex((hour) => hour.isNow) : -1;

  const updateEdges = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    setEdges({
      start: scroller.scrollLeft <= 2,
      end: scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 2,
    });
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    scroller.scrollLeft = Math.max(nowIndex, 0) * HOUR_CELL_WIDTH;
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [day.time, nowIndex, updateEdges]);

  function scrollByCells(direction) {
    scrollerRef.current.scrollBy({ left: direction * HOUR_CELL_WIDTH * 4, behavior: 'smooth' });
  }

  if (!hours.length) {
    return h('p', { className: 'empty-note' }, 'No hourly data for this day.');
  }

  const temps = hours.map((hour) => hour.temp);
  const low = Math.min(...temps);
  const span = Math.max(Math.max(...temps) - low, 1);
  const points = hours.map((hour, index) => ({
    x: index * HOUR_CELL_WIDTH + HOUR_CELL_WIDTH / 2,
    y: CURVE_HEIGHT - 9 - ((hour.temp - low) / span) * (CURVE_HEIGHT - 18),
  }));
  const line = points.reduce((path, point, index) => {
    if (!index) return `M${point.x} ${point.y}`;
    const previous = points[index - 1];
    const middle = (previous.x + point.x) / 2;
    return `${path} C${middle} ${previous.y} ${middle} ${point.y} ${point.x} ${point.y}`;
  }, '');
  const area = `${line} L${points[points.length - 1].x} ${CURVE_HEIGHT} L${points[0].x} ${CURVE_HEIGHT} Z`;
  const markerIndex = hovered ?? (nowIndex >= 0 ? nowIndex : null);

  return h('div', { className: 'hourly' },
    h('button', {
      className: 'hourly__arrow hourly__arrow--left',
      type: 'button',
      disabled: edges.start,
      onClick: () => scrollByCells(-1),
      'aria-label': 'Earlier hours',
    }, '‹'),
    h('div', { className: 'hourly__scroller', ref: scrollerRef, onScroll: updateEdges, tabIndex: 0, 'aria-label': 'Hourly forecast' },
      h('div', { className: 'hourly__track', style: { width: hours.length * HOUR_CELL_WIDTH } },
        hours.map((hour, index) => h('div', {
          key: hour.time,
          className: `hour${hour.isNow && isToday ? ' hour--now' : ''}${nowIndex > index ? ' hour--past' : ''}${hovered === index ? ' hour--hovered' : ''}`,
          style: { width: HOUR_CELL_WIDTH },
          onMouseEnter: () => setHovered(index),
          onMouseLeave: () => setHovered(null),
        },
          h('span', { className: 'hour__time' }, hour.isNow && isToday ? 'Now' : formatHourFromIso(hour.time)),
          h(WeatherIcon, {
            kind: getIconKind(hour.code, hour.wind, hour.isDay),
            label: getWeatherLabel(hour.code),
            className: 'hour__icon',
          }),
          h('strong', { className: 'hour__temp' }, formatTemp(hour.temp, unit)),
          h('span', { className: 'hour__curve-space' }),
          h('span', { className: `hour__rain${hour.precip >= 40 ? ' hour__rain--likely' : ''}` },
            hour.precip === null ? '--' : `${hour.precip}%`)
        )),
        h('svg', {
          className: 'hourly__curve',
          width: hours.length * HOUR_CELL_WIDTH,
          height: CURVE_HEIGHT,
          'aria-hidden': 'true',
        },
          h('path', { d: area, className: 'hourly__area' }),
          h('path', { d: line, className: 'hourly__line' }),
          markerIndex !== null && h('circle', { cx: points[markerIndex].x, cy: points[markerIndex].y, r: 5, className: 'hourly__marker' })
        )
      )
    ),
    h('button', {
      className: 'hourly__arrow hourly__arrow--right',
      type: 'button',
      disabled: edges.end,
      onClick: () => scrollByCells(1),
      'aria-label': 'Later hours',
    }, '›')
  );
}

function DailyList({ days, selectedIndex, onSelect, unit }) {
  const weekLow = Math.min(...days.map((day) => day.min));
  const weekHigh = Math.max(...days.map((day) => day.max));
  const weekSpan = Math.max(weekHigh - weekLow, 1);

  return h('div', { className: 'daily' },
    days.map((day, index) => h('button', {
      key: day.time,
      type: 'button',
      className: `day${index === selectedIndex ? ' day--selected' : ''}`,
      'aria-pressed': index === selectedIndex,
      onClick: () => onSelect(index),
    },
      h('span', { className: 'day__name' }, index === 0 ? 'Today' : formatDateFromIso(day.time, { weekday: 'short' })),
      h(WeatherIcon, { kind: getIconKind(day.code), label: getWeatherLabel(day.code), className: 'day__icon' }),
      h('span', { className: `day__rain${day.precip >= 40 ? ' day__rain--likely' : ''}` }, `${day.precip}%`),
      h('span', { className: 'day__low' }, formatTemp(day.min, unit)),
      h('span', { className: 'day__range' },
        h('span', {
          className: 'day__range-fill',
          style: {
            left: `${((day.min - weekLow) / weekSpan) * 100}%`,
            width: `${Math.max(((day.max - day.min) / weekSpan) * 100, 6)}%`,
          },
        })
      ),
      h('span', { className: 'day__high' }, formatTemp(day.max, unit))
    ))
  );
}

function DaylightCard({ day, nowIso }) {
  const sunrise = minutesFromIso(day.sunrise);
  const sunset = minutesFromIso(day.sunset);
  const now = minutesFromIso(nowIso);
  const daylight = sunset - sunrise;
  const isUp = now >= sunrise && now <= sunset;
  const progress = clamp((now - sunrise) / daylight, 0, 1);
  const angle = Math.PI * progress;
  const marker = { x: 120 - 100 * Math.cos(angle), y: 112 - 100 * Math.sin(angle) };
  const arc = 'M20 112A100 100 0 0 1 220 112';
  let status = `${Math.floor((sunset - now) / 60)}h ${(sunset - now) % 60}m of daylight left`;
  if (now < sunrise) status = `Sunrise in ${Math.floor((sunrise - now) / 60)}h ${(sunrise - now) % 60}m`;
  if (now > sunset) status = 'The sun has set for today';

  return h('section', { className: 'card panel daylight' },
    h('div', { className: 'panel__head' },
      h('h2', null, 'Daylight'),
      h('p', null, status)
    ),
    h('svg', { className: 'daylight__arc', viewBox: '0 0 240 122', role: 'img', 'aria-label': `${Math.round(progress * 100)}% of today’s daylight has passed` },
      h('line', { x1: 8, x2: 232, y1: 112, y2: 112, className: 'daylight__horizon' }),
      h('path', { d: arc, pathLength: 1, className: 'daylight__track' }),
      h('path', { d: arc, pathLength: 1, className: 'daylight__progress', style: { strokeDasharray: `${progress} 1` } }),
      isUp && h('circle', { cx: marker.x, cy: marker.y, r: 7, className: 'daylight__marker' })
    ),
    h('div', { className: 'daylight__times' },
      h('div', null, h('span', null, 'Sunrise'), h('strong', null, formatClockFromIso(day.sunrise))),
      h('div', null, h('span', null, 'Day length'), h('strong', null, `${Math.floor(daylight / 60)}h ${daylight % 60}m`)),
      h('div', null, h('span', null, 'Sunset'), h('strong', null, formatClockFromIso(day.sunset)))
    )
  );
}

function WeekCard({ days, weeklyAverage, unit }) {
  const dayName = (index) => (index === 0 ? 'Today' : formatDateFromIso(days[index].time, { weekday: 'long' }));
  const driestIndex = days.reduce((best, day, index) => (day.precip < days[best].precip ? index : best), 0);
  const warmestIndex = days.reduce((best, day, index) => (day.max > days[best].max ? index : best), 0);
  const rainyDays = days.filter((day) => day.precip >= 50).length;
  const items = [
    { label: 'Driest day', value: dayName(driestIndex), hint: `${days[driestIndex].precip}% chance of rain` },
    { label: 'Warmest day', value: dayName(warmestIndex), hint: `High of ${formatTemp(days[warmestIndex].max, unit)}` },
    { label: 'Rainy days', value: `${rainyDays} of ${days.length}`, hint: '50% or higher chance' },
    { label: 'Average high', value: formatTemp(weeklyAverage, unit), hint: `Over the next ${days.length} days` },
  ];

  return h('section', { className: 'card panel week' },
    h('div', { className: 'panel__head' },
      h('h2', null, 'Week at a glance'),
      h('p', null, 'Plan ahead with the highlights')
    ),
    h('div', { className: 'week__grid' },
      items.map((item) => h('div', { key: item.label, className: 'week__item' },
        h('span', null, item.label),
        h('strong', null, item.value),
        h('small', null, item.hint)
      ))
    )
  );
}

function SkyDock({ activeKey, onPreview, animate, onToggleMotion }) {
  return h('nav', { className: 'dock', 'aria-label': 'Preview sky animations' },
    h('button', {
      type: 'button',
      className: `dock__button dock__button--live${activeKey === null ? ' is-active' : ''}`,
      'aria-pressed': activeKey === null,
      'aria-label': 'Live weather',
      title: 'Live weather',
      onClick: () => onPreview(null),
    }, h('span', { className: 'dock__live-dot' }), h('span', { className: 'dock__live-text' }, 'Live')),
    h('span', { className: 'dock__divider' }),
    SKY_PRESETS.map((preset) => h('button', {
      key: preset.key,
      type: 'button',
      className: `dock__button${activeKey === preset.key ? ' is-active' : ''}`,
      'aria-pressed': activeKey === preset.key,
      'aria-label': `Preview ${preset.label}`,
      title: preset.label,
      onClick: () => onPreview(preset),
    }, h(WeatherIcon, { kind: preset.icon, label: '' }))),
    h('span', { className: 'dock__divider' }),
    h('button', {
      type: 'button',
      className: 'dock__button dock__button--motion',
      'aria-pressed': !animate,
      'aria-label': animate ? 'Pause animations' : 'Play animations',
      title: animate ? 'Pause animations' : 'Play animations',
      onClick: onToggleMotion,
    }, h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      h('path', { d: animate ? 'M8 5h3v14H8zM13 5h3v14h-3z' : 'M8 5v14l11-7z' })
    ))
  );
}

/* ---------- App ---------- */

function App() {
  const savedPlace = useMemo(() => readStored(STORAGE_KEYS.place), []);
  const [weather, setWeather] = useState(null);
  const [place, setPlace] = useState(savedPlace);
  const [status, setStatus] = useState(savedPlace
    ? { type: 'loading', message: 'Loading weather…' }
    : { type: 'idle', message: '' });
  const [unit, setUnit] = useState(() => (readStored(STORAGE_KEYS.unit) === 'F' ? 'F' : 'C'));
  const [animate, setAnimate] = useState(() => {
    const saved = readStored(STORAGE_KEYS.motion);
    if (typeof saved === 'boolean') return saved;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [preview, setPreview] = useState(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const requestIdRef = useRef(0);

  async function loadPlace(nextPlace) {
    const requestId = ++requestIdRef.current;
    setStatus({ type: 'loading', message: `Loading weather for ${nextPlace.name}…` });
    try {
      const forecast = await requestForecast(nextPlace.latitude, nextPlace.longitude);
      if (requestIdRef.current !== requestId) return;
      setWeather(forecast);
      setPlace(nextPlace);
      setPreview(null);
      setSelectedDayIndex(0);
      setStatus({ type: 'ready', message: '' });
      writeStored(STORAGE_KEYS.place, nextPlace);
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      console.error(error);
      setStatus({ type: 'error', message: 'We couldn’t load the weather. Check your connection and try again.', retry: nextPlace });
    }
  }

  function handleUseLocation() {
    if (!navigator.geolocation) {
      setStatus({ type: 'error', message: 'Your browser can’t share your location. Search for a city instead.' });
      return;
    }
    setStatus({ type: 'loading', message: 'Finding your location…' });
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        loadPlace(await resolvePlaceName(latitude, longitude));
      },
      () => setStatus({ type: 'error', message: 'We couldn’t get your location. Search for a city instead.' }),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  function handleUnitChange(nextUnit) {
    setUnit(nextUnit);
    writeStored(STORAGE_KEYS.unit, nextUnit);
  }

  function handleToggleMotion() {
    setAnimate((current) => {
      writeStored(STORAGE_KEYS.motion, !current);
      return !current;
    });
  }

  function handleSelectDay(index) {
    setSelectedDayIndex(index);
    setPreview(index === 0 ? null : {
      message: `Showing ${formatDateFromIso(weather.daily[index].time, { weekday: 'long' })}’s sky`,
      sky: { code: weather.daily[index].code, wind: 12, isDay: true },
    });
  }

  useEffect(() => {
    if (savedPlace) loadPlace(savedPlace);
  }, []);

  const liveSky = weather
    ? { code: weather.current.code, wind: weather.current.wind, isDay: weather.current.isDay }
    : { code: 1, wind: 10, isDay: true };
  const sky = preview ? preview.sky : liveSky;
  const scene = getScene(sky.code, sky.wind);
  const dockKey = preview ? scene : null;

  const toast = status.type === 'loading' || status.type === 'error'
    ? h('div', { className: `toast toast--${status.type}`, role: 'status' },
        status.type === 'loading' && h('span', { className: 'spinner', 'aria-hidden': 'true' }),
        h('span', null, status.message),
        status.retry && h('button', { type: 'button', className: 'toast__action', onClick: () => loadPlace(status.retry) }, 'Try again')
      )
    : null;

  const chrome = (children) => h('div', {
    className: `app${animate ? '' : ' app--still'}`,
    'data-scene': scene,
    'data-night': !sky.isDay,
  },
    h(Sky, { ...sky, animate }),
    h('div', { className: 'shell' }, children),
    toast,
    h(SkyDock, {
      activeKey: dockKey,
      onPreview: (preset) => {
        setPreview(preset && { sky: preset.sky, message: `Previewing ${preset.label.toLowerCase()}` });
        setSelectedDayIndex(0);
      },
      animate,
      onToggleMotion: handleToggleMotion,
    })
  );

  const brand = h('div', { className: 'brand' },
    h('img', { className: 'brand__logo', src: 'istheskybluetoday_logo.png', alt: '' }),
    h('span', { className: 'brand__name' }, 'isthe', h('b', null, 'SKYBLUE'), 'today')
  );

  if (!weather) {
    return chrome([
      h('header', { key: 'top', className: 'topbar' }, brand, h(UnitToggle, { unit, onChange: handleUnitChange })),
      h('main', { key: 'main', className: 'landing' },
        h('h1', null, 'Is the sky blue today?'),
        h('p', null, 'Find out anywhere in the world. Your location is only used if you ask for it.'),
        h('div', { className: 'landing__actions' },
          h(SearchBox, { inputId: 'landing-search', onPick: loadPlace, large: true }),
          h(LocateButton, { onClick: handleUseLocation, withLabel: true })
        )
      ),
    ]);
  }

  const { current, daily } = weather;
  const today = daily[0];
  const selectedDay = daily[selectedDayIndex];
  const liveScene = getScene(current.code, current.wind);
  const feelsDifference = current.feelsLike - current.temp;

  return chrome([
    h('header', { key: 'top', className: 'topbar' },
      brand,
      h('div', { className: 'topbar__controls' },
        h(SearchBox, { inputId: 'top-search', onPick: loadPlace }),
        h(LocateButton, { onClick: handleUseLocation }),
        h(UnitToggle, { unit, onChange: handleUnitChange })
      )
    ),
    h('main', { key: 'main', className: 'dashboard' },
      h('div', { className: 'dashboard__row dashboard__row--top' },
      h('section', { className: 'hero card' },
        // Describes the live weather, so it's hidden (keeping its space) while another sky is shown.
        h('p', { className: 'hero__verdict', style: preview ? { visibility: 'hidden' } : undefined }, getVerdict(liveScene, current.isDay)),
        h('h1', { className: 'hero__place' }, place.name),
        h('p', { className: 'hero__meta' },
          [place.admin1, place.country].filter(Boolean).join(', '),
          ' · ',
          h(LocalClock, { timeZone: weather.timeZone })
        ),
        h('div', { className: 'hero__now' },
          h('span', { className: 'hero__temp' }, formatTemp(current.temp, unit)),
          h(WeatherIcon, {
            kind: getIconKind(current.code, current.wind, current.isDay),
            label: getWeatherLabel(current.code),
            className: 'hero__icon',
          })
        ),
        h('p', { className: 'hero__condition' },
          h('strong', null, getWeatherLabel(current.code)),
          ` · H ${formatTemp(today.max, unit)}  L ${formatTemp(today.min, unit)}`
        ),
        preview && h('button', { type: 'button', className: 'preview-pill', onClick: () => handleSelectDay(0) },
          preview.message, h('span', null, 'Back to live'))
      ),
          h('section', { className: 'stats', 'aria-label': 'Current conditions' },
            h(StatTile, { label: 'Feels like', value: formatTemp(current.feelsLike, unit), hint: describeFeelsLike(feelsDifference) }),
            h(StatTile, { label: 'Humidity', value: `${current.humidity}%`, hint: describeHumidity(current.humidity) }),
            h(StatTile, {
              label: 'Wind',
              value: formatWind(current.wind, unit),
              hint: `${describeWind(current.wind)} from ${getCompassPoint(current.windDirection)}`,
            },
              h('svg', {
                className: 'stat__wind-arrow',
                viewBox: '0 0 24 24',
                style: { transform: `rotate(${current.windDirection + 180}deg)` },
                'aria-hidden': 'true',
              }, h('path', { d: 'M12 3 5 20l7-4 7 4Z' }))
            ),
            h(StatTile, { label: 'Chance of rain', value: `${today.precip}%`, hint: describeRain(today.precip) }),
            h(StatTile, { label: 'UV index', value: today.uv === null ? '--' : Math.round(today.uv), hint: today.uv === null ? 'Not available' : describeUv(today.uv) }),
            h(StatTile, { label: 'Cloud cover', value: `${current.cloudCover}%`, hint: describeCloudCover(current.cloudCover) })
          )
      ),
      h('section', { className: 'card panel' },
        h('div', { className: 'panel__head' },
          h('h2', null, selectedDayIndex === 0 ? 'Today, hour by hour' : formatDateFromIso(selectedDay.time, { weekday: 'long', month: 'short', day: 'numeric' })),
          h('p', null, 'Temperature and chance of rain')
        ),
        h(HourlyStrip, { day: selectedDay, unit, isToday: selectedDayIndex === 0 })
      ),
      h('div', { className: 'dashboard__row dashboard__row--bottom' },
        h('section', { className: 'card panel' },
          h('div', { className: 'panel__head' },
            h('h2', null, '7-day forecast'),
            h('p', null, 'Pick a day to see its hours and sky')
          ),
          h(DailyList, { days: daily, selectedIndex: selectedDayIndex, onSelect: handleSelectDay, unit })
        ),
        h('div', { className: 'side-stack' },
          h(DaylightCard, { day: today, nowIso: current.time }),
          h(WeekCard, { days: daily, weeklyAverage: weather.weeklyAverage, unit })
        )
      )
    ),
  ]);
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App));
