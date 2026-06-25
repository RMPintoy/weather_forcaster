const { useEffect, useRef, useState } = React;
const h = React.createElement;

const WEATHER_COLOR_MAP = {
  clear: ['#89d4ff', '#2f80ed'],
  cloudy: ['#94a6b8', '#556476'],
  rain: ['#69a8ff', '#355c9a'],
  snow: ['#d9edff', '#7a92b8'],
  storm: ['#f7b267', '#5c4d7d'],
};

const WEATHER_ICONS = {
  sunny: 'sunny.png',
  rainy: 'rainy.png',
  windy: 'windy.png',
  cloudy: 'cloudy.png',
};

function formatPlaceLabel(place) {
  return [place.name, place.admin1, place.country].filter(Boolean).join(', ');
}

function normalizeSearchValue(value) {
  return value.trim().toLowerCase();
}

function hasCoordinates(place) {
  return Number.isFinite(place?.latitude) && Number.isFinite(place?.longitude);
}

function getWeatherTheme(code) {
  if (code >= 95) return WEATHER_COLOR_MAP.storm;
  if (code >= 71 && code <= 77) return WEATHER_COLOR_MAP.snow;
  if (code >= 51 && code <= 67) return WEATHER_COLOR_MAP.rain;
  if (code >= 80 && code <= 82) return WEATHER_COLOR_MAP.rain;
  if (code === 0 || code === 1 || code === 2 || code === 3) return WEATHER_COLOR_MAP.clear;
  if (code >= 45 && code <= 48) return WEATHER_COLOR_MAP.cloudy;
  return WEATHER_COLOR_MAP.cloudy;
}

function getWeatherLabel(code) {
  if (code === 0) return 'Clear sky';
  if (code === 1 || code === 2 || code === 3) return 'Mostly clear';
  if (code >= 45 && code <= 48) return 'Foggy';
  if (code >= 51 && code <= 67) return 'Rainy';
  if (code >= 71 && code <= 77) return 'Snowy';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Cloudy';
}

function getWeatherIcon(code, windSpeed = 0) {
  if (windSpeed >= 28) return WEATHER_ICONS.windy;
  if (code >= 51 && code <= 67) return WEATHER_ICONS.rainy;
  if (code >= 80 && code <= 82) return WEATHER_ICONS.rainy;
  if (code >= 95) return WEATHER_ICONS.rainy;
  if (code === 0 || code === 1) return WEATHER_ICONS.sunny;
  return WEATHER_ICONS.cloudy;
}

function formatTime(date, timeZone) {
  return new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(date);
}

function formatDate(date, timeZone) {
  return new Intl.DateTimeFormat('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(date);
}

function formatHour(time, timeZone) {
  return new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    timeZone,
  }).format(new Date(time));
}

function formatDay(time, timeZone) {
  return new Intl.DateTimeFormat('en', {
    weekday: 'short',
    timeZone,
  }).format(new Date(time));
}

function App() {
  const [weather, setWeather] = useState(null);
  const [location, setLocation] = useState({ name: 'Your city', country: 'loading...' });
  const [search, setSearch] = useState('');
  const [citySuggestions, setCitySuggestions] = useState([]);
  const [status, setStatus] = useState('Finding your location...');
  const [clock, setClock] = useState(new Date());
  const requestIdRef = useRef(0);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function updateLocationFromPlace(place, fallbackName = 'Your city', fallbackCountry = 'Current location') {
    return {
      name: place?.name || fallbackName,
      country: place?.country || fallbackCountry,
    };
  }

  async function fetchIpLocation() {
    const response = await fetch('https://ipwho.is/');
    if (!response.ok) {
      throw new Error(`IP location request failed with ${response.status}`);
    }

    const data = await response.json();
    if (!data.success || typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
      throw new Error('IP location lookup returned invalid coordinates.');
    }

    return {
      latitude: data.latitude,
      longitude: data.longitude,
      name: data.city || 'Your city',
      country: data.country || 'Current location',
    };
  }

  async function fetchTimeZoneLocation() {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const guessedCity = timeZone.split('/').pop()?.replace(/_/g, ' ');
    if (!guessedCity) {
      throw new Error('No timezone city available for fallback lookup.');
    }

    const response = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(guessedCity)}&count=1&language=en&format=json`
    );
    if (!response.ok) {
      throw new Error(`Timezone lookup failed with ${response.status}`);
    }

    const data = await response.json();
    const place = data.results?.[0];
    if (!place) {
      throw new Error('Timezone lookup did not return a place.');
    }

    return {
      latitude: place.latitude,
      longitude: place.longitude,
      name: place.name || guessedCity,
      country: place.country || 'Current location',
    };
  }

  async function fetchFallbackLocation() {
    try {
      return await fetchIpLocation();
    } catch (ipError) {
      console.warn('IP location unavailable:', ipError);
      return fetchTimeZoneLocation();
    }
  }

  async function fetchWeather(lat, lon, fallbackName = 'Your city', fallbackCountry = 'Current location', preferredLocation = null) {
    const requestId = ++requestIdRef.current;
    setStatus('Loading weather data...');

    try {
      const weatherRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`
      );
      if (!weatherRes.ok) {
        throw new Error(`Weather request failed with ${weatherRes.status}`);
      }

      const forecast = await weatherRes.json();
      const current = forecast.current;
      const hourly = forecast.hourly.time.slice(0, 8).map((time, index) => ({
        time,
        temp: forecast.hourly.temperature_2m[index],
        weatherCode: forecast.hourly.weather_code[index],
        precip: forecast.hourly.precipitation_probability[index],
      }));

      const daily = forecast.daily.time.slice(0, 7).map((time, index) => ({
        time,
        weatherCode: forecast.daily.weather_code[index],
        max: forecast.daily.temperature_2m_max[index],
        min: forecast.daily.temperature_2m_min[index],
        precip: forecast.daily.precipitation_probability_max[index],
      }));

      const weeklyAverage = Math.round(daily.reduce((sum, item) => sum + item.max, 0) / daily.length);
      const weeklyRain = Math.round(daily.reduce((sum, item) => sum + item.precip, 0) / daily.length);

      let resolvedLocation = updateLocationFromPlace(preferredLocation, fallbackName, fallbackCountry);

      if (!preferredLocation) {
        try {
          const geocodeRes = await fetch(
            `https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}&language=en&count=1`
          );
          if (geocodeRes.ok) {
            const geocode = await geocodeRes.json();
            resolvedLocation = updateLocationFromPlace(geocode.results?.[0], fallbackName, fallbackCountry);
          }
        } catch (geocodeError) {
          console.warn('Location lookup unavailable:', geocodeError);
        }
      }

      if (requestIdRef.current !== requestId) return;

      setWeather({
        current: {
          temp: current.temperature_2m,
          feelsLike: current.apparent_temperature,
          humidity: current.relative_humidity_2m,
          wind: current.wind_speed_10m,
          weatherCode: current.weather_code,
        },
        hourly,
        daily,
        weeklyAverage,
        weeklyRain,
        timeZone: forecast.timezone,
      });
      setLocation(resolvedLocation);
      setStatus('Live weather is ready.');
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      console.error(error);
      setStatus('Unable to load weather right now.');
    }
  }

  useEffect(() => {
    async function loadCurrentWeather() {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => fetchWeather(position.coords.latitude, position.coords.longitude),
          async () => {
            try {
              const fallbackLocation = await fetchFallbackLocation();
              fetchWeather(
                fallbackLocation.latitude,
                fallbackLocation.longitude,
                fallbackLocation.name,
                fallbackLocation.country,
                fallbackLocation
              );
            } catch (error) {
              console.error(error);
              setStatus('Unable to detect your location. Search for a city to get started.');
            }
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
        );
        return;
      }

      try {
        const fallbackLocation = await fetchFallbackLocation();
        fetchWeather(
          fallbackLocation.latitude,
          fallbackLocation.longitude,
          fallbackLocation.name,
          fallbackLocation.country,
          fallbackLocation
        );
      } catch (error) {
        console.error(error);
        setStatus('Unable to detect your location. Search for a city to get started.');
      }
    }

    loadCurrentWeather();
  }, []);

  async function fetchSuggestions(query) {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setCitySuggestions([]);
      return;
    }

    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmedQuery)}&count=6&language=en&format=json`
      );
      if (!res.ok) {
        throw new Error(`Suggestions request failed with ${res.status}`);
      }

      const data = await res.json();
      const results = data.results || [];
      const options = results.map((item) => ({
        label: formatPlaceLabel(item),
        name: item.name,
        country: item.country,
        latitude: item.latitude,
        longitude: item.longitude,
      }));
      setCitySuggestions(options.length ? options : []);
    } catch (error) {
      console.error(error);
      setCitySuggestions([]);
    }
  }

  function findMatchingSuggestion(query) {
    const normalizedQuery = normalizeSearchValue(query);
    return citySuggestions.find((item) => normalizeSearchValue(item.label) === normalizedQuery);
  }

  async function searchPlace(query) {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`
    );
    if (!res.ok) {
      throw new Error(`Search request failed with ${res.status}`);
    }

    const data = await res.json();
    const results = data.results || [];
    const exactMatch = results.find((item) => normalizeSearchValue(formatPlaceLabel(item)) === normalizeSearchValue(query));
    return {
      place: exactMatch || results[0] || null,
      options: results.map((item) => ({
        label: formatPlaceLabel(item),
        name: item.name,
        country: item.country,
        latitude: item.latitude,
        longitude: item.longitude,
      })),
    };
  }

  async function performSearch(query) {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) return;
    setStatus('Searching for that place...');

    try {
      const matchedSuggestion = findMatchingSuggestion(trimmedQuery);
      const searchResult = matchedSuggestion && hasCoordinates(matchedSuggestion)
        ? { place: matchedSuggestion, options: citySuggestions }
        : await searchPlace(trimmedQuery);
      const place = searchResult.place;

      if (!place || !hasCoordinates(place)) {
        setCitySuggestions([]);
        setStatus('No matching location found in the weather API.');
        return;
      }

      const nextLocation = updateLocationFromPlace(place, trimmedQuery, 'Unknown');
      const nextLabel = formatPlaceLabel(place) || trimmedQuery;

      setSearch(nextLabel);
      setLocation(nextLocation);
      setCitySuggestions(searchResult.options.length ? searchResult.options : [
        {
          label: nextLabel,
          name: nextLocation.name,
          country: nextLocation.country,
          latitude: place.latitude,
          longitude: place.longitude,
        },
      ]);
      fetchWeather(place.latitude, place.longitude, nextLocation.name, nextLocation.country, nextLocation);
    } catch (error) {
      console.error(error);
      setStatus('Search failed.');
    }
  }

  function handleSearch(event) {
    if (event) event.preventDefault();
    const currentSearch = search.trim();
    if (!currentSearch) return;
    performSearch(currentSearch);
  }

  function handleCityChange(event) {
    const value = event.target.value;
    setSearch(value);
    fetchSuggestions(value);
  }

  if (!weather) {
    return h(
      'div',
      { className: 'app-shell' },
      h('div', { className: 'topbar' },
        h('div', { className: 'brand' },
          h('span', { className: 'brand__mark' }, 'S'),
          h('div', null,
            h('p', { className: 'brand__name' }, 'SkyCast'),
            h('p', { className: 'brand__tag' }, 'Modern local weather')
          )
        )
      ),
      h('section', { className: 'hero hero--loading' },
        h('div', { className: 'hero__content' },
          h('p', { className: 'eyebrow' }, 'Live Forecast'),
          h('h1', null, 'Weather that feels clear, calm, and useful'),
          h('p', { className: 'hero__description' }, status)
        ),
        h('div', { className: 'hero__aside hero__aside--loading' },
          h('div', { className: 'pulse-dot' }),
          h('span', null, 'Preparing your forecast')
        )
      )
    );
  }

  const theme = getWeatherTheme(weather.current.weatherCode);
  const weatherLabel = getWeatherLabel(weather.current.weatherCode);
  const primaryDay = weather.daily[0];
  const hourlyPreview = weather.hourly.slice(0, 6);
  const todayNarrative = `Feels like ${Math.round(weather.current.feelsLike)}°C with ${weather.current.humidity}% humidity and ${Math.round(weather.current.wind)} km/h winds.`;
  const canSearch = !!search.trim();

  return h(
    'div',
    {
      className: 'app-shell',
      style: {
        '--theme-start': theme[0],
        '--theme-end': theme[1],
      },
    },
    h('div', { className: 'topbar' },
      h('div', { className: 'brand' },
        h('span', { className: 'brand__mark' }, 'S'),
        h('div', null,
          h('p', { className: 'brand__name' }, 'SkyCast'),
          h('p', { className: 'brand__tag' }, 'Designed for everyday checking')
        )
      ),
      h('div', { className: 'topbar__status' },
        h('span', { className: 'live-pill' }, 'Live'),
        h('span', null, status)
      )
    ),
    h('section', { className: 'hero' },
      h('div', { className: 'hero__content' },
        h('p', { className: 'eyebrow' }, 'Current Location'),
        h('h1', null, `${location.name}, ${location.country}`),
        h('p', { className: 'hero__description' }, `Right now it is ${weatherLabel.toLowerCase()} and ${Math.round(weather.current.temp)}°C. ${todayNarrative}`),
        h('div', { className: 'hero__chips' },
          h('span', { className: 'info-chip' }, formatDate(clock, weather.timeZone)),
          h('span', { className: 'info-chip' }, `Rain chance today ${primaryDay?.precip ?? 0}%`),
          h('span', { className: 'info-chip' }, '7-day outlook ready')
        )
      ),
      h('div', { className: 'search-panel' },
        h('div', { className: 'search-panel__header' },
          h('span', { className: 'search-panel__title' }, 'Find a place'),
          h('span', { className: 'search-panel__hint' }, 'Search cities')
        ),
        h('form', { className: 'search-controls', onSubmit: handleSearch },
          h('div', { className: 'search-field' },
            h('label', { htmlFor: 'city-search' }, 'Location'),
            h('input', {
              id: 'city-search',
              className: 'search-input',
              value: search,
              onChange: handleCityChange,
              placeholder: 'Search city, region, or province',
            })
          ),
          h('button', { className: 'search-button', type: 'button', onClick: handleSearch, disabled: !canSearch }, 'View Weather')
        ),
        h('p', { className: 'search-panel__help' }, 'Type a city name and search to load weather from the API.')
      )
    ),
    h('section', { className: 'overview-grid' },
      h('article', { className: 'spotlight-card' },
        h('div', { className: 'spotlight-card__main' },
          h('div', { className: 'spotlight-card__label' }, 'Now'),
          h('div', { className: 'spotlight-card__temp' }, `${Math.round(weather.current.temp)}°C`),
          h('div', { className: 'spotlight-card__condition' }, weatherLabel),
          h('p', { className: 'spotlight-card__summary' }, todayNarrative)
        ),
        h('img', {
          className: 'spotlight-card__icon',
          src: getWeatherIcon(weather.current.weatherCode, weather.current.wind),
          alt: weatherLabel,
        })
      ),
      h('aside', { className: 'side-panel' },
        h('article', { className: 'status-card status-card--time' },
          h('p', { className: 'eyebrow' }, 'Local Time'),
          h('h2', null, formatTime(clock, weather.timeZone)),
          h('p', null, formatDate(clock, weather.timeZone))
        ),
        h('article', { className: 'metric-card' },
          h('span', { className: 'metric-card__label' }, 'Feels like'),
          h('strong', null, `${Math.round(weather.current.feelsLike)}°C`)
        ),
        h('article', { className: 'metric-card' },
          h('span', { className: 'metric-card__label' }, 'Humidity'),
          h('strong', null, `${weather.current.humidity}%`)
        ),
        h('article', { className: 'metric-card' },
          h('span', { className: 'metric-card__label' }, 'Wind'),
          h('strong', null, `${Math.round(weather.current.wind)} km/h`)
        )
      )
    ),
    h('section', { className: 'forecast-section forecast-section--hourly' },
      h('div', { className: 'section-title' },
        h('h3', null, 'Hourly forecast'),
        h('p', null, 'Your next 6 hours at a glance')
      ),
      h('div', { className: 'hourly-strip' },
        hourlyPreview.map((item) =>
          h('article', { key: item.time, className: 'forecast-card' },
            h('p', { className: 'forecast-card__time' }, formatHour(item.time, weather.timeZone)),
            h('img', { src: getWeatherIcon(item.weatherCode), alt: getWeatherLabel(item.weatherCode) }),
            h('strong', null, `${Math.round(item.temp)}°C`),
            h('span', null, `${item.precip}% rain chance`)
          )
        )
      )
    ),
    h('section', { className: 'forecast-section' },
      h('div', { className: 'section-title' },
        h('h3', null, 'Daily forecast'),
        h('p', null, 'Easy week planning')
      ),
      h('div', { className: 'cards-grid' },
        weather.daily.map((item) =>
          h('article', { key: item.time, className: 'forecast-card' },
            h('p', { className: 'forecast-card__time' }, formatDay(item.time, weather.timeZone)),
            h('img', { src: getWeatherIcon(item.weatherCode), alt: getWeatherLabel(item.weatherCode) }),
            h('strong', null, `${Math.round(item.max)}° / ${Math.round(item.min)}°`),
            h('span', null, `${item.precip}% rain chance`)
          )
        )
      )
    ),
    h('section', { className: 'forecast-section' },
      h('div', { className: 'section-title' },
        h('h3', null, 'Weekly outlook'),
        h('p', null, 'A quick summary before you head out')
      ),
      h('div', { className: 'weekly-card' },
        h('div', { className: 'weekly-card__copy' },
          h('p', { className: 'eyebrow' }, 'Trend'),
          h('h3', null, 'A polished view of the week ahead'),
          h('p', null, `Average high of ${weather.weeklyAverage}°C with around ${weather.weeklyRain}% rain chance for the next ${weather.daily.length} days.`)
        ),
        h('div', { className: 'weekly-card__stats' },
          h('div', null, h('strong', null, `${weather.weeklyAverage}°C`), h('p', null, 'Average high')),
          h('div', null, h('strong', null, `${weather.weeklyRain}%`), h('p', null, 'Rain chance')),
          h('div', null, h('strong', null, `${weather.daily.length} days`), h('p', null, 'Forecast range'))
        )
      )
    )
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App));
